import { clamp } from '../math.ts'
import type { Point } from '../math.ts'
import type { Town } from '../world/town.ts'

type Ctx = CanvasRenderingContext2D
const origin = { x: -3120, z: -1550 }
const width = 4480,
  height = 4100
export const streetBounds = { ...origin, w: width, h: height }
const density = 0.6
const size = 640
// The widest, rotation-safe source rectangle has a radius of 165 / 0.44 metres.
// Keep a sampling gutter even at maximum speed. Turns and zoom never shift the cache.
const margin = Math.ceil((165 / 0.44) * density) + 2

type Rect = { left: number; top: number; right: number; bottom: number }

// Build bounds once, preserving source order and whole paths (including joins and caps).
function index<T>(rows: T[], points: (row: T) => number[], skip = 0) {
  const bounds = new Float32Array(rows.length * 4)
  for (let i = 0; i < rows.length; i++) {
    const p = points(rows[i])
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity
    for (let j = skip; j < p.length; j += 2) {
      left = Math.min(left, p[j])
      top = Math.min(top, p[j + 1])
      right = Math.max(right, p[j])
      bottom = Math.max(bottom, p[j + 1])
    }
    bounds[i * 4] = left
    bounds[i * 4 + 1] = top
    bounds[i * 4 + 2] = right
    bounds[i * 4 + 3] = bottom
  }
  return ({ left, top, right, bottom }: Rect) => {
    const visible: T[] = []
    for (let i = 0; i < rows.length; i++) {
      const j = i * 4
      if (bounds[j] <= right && bounds[j + 1] <= bottom && bounds[j + 2] >= left && bounds[j + 3] >= top)
        visible.push(rows[i])
    }
    return visible
  }
}

function regional(data: Town) {
  const coordinates = (row: number[]) => row
  const green = index(data.green, coordinates)
  const pitches = index(data.pitches, coordinates)
  const buildings = index(data.buildings, coordinates, 2)
  const pools = index(data.pools, coordinates)
  const parking = index(data.parking, coordinates)
  const paths = index(data.paths, coordinates, 1)
  const roads = index(data.roads, (r) => r.p)
  return (box: Rect) => ({
    green: green(box),
    pitches: pitches(box),
    buildings: buildings(box),
    pools: pools(box),
    parking: parking(box),
    paths: paths(box),
    roads: roads(box),
    coast: data.coast,
  })
}

function trace(c: Ctx, p: number[], start = 0) {
  c.moveTo(p[start], p[start + 1])
  for (let i = start + 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1])
}
function poly(c: Ctx, color: string, p: number[][], skip = 0) {
  c.fillStyle = color
  for (const row of p) {
    c.beginPath()
    trace(c, row, skip)
    c.closePath()
    c.fill()
  }
}

function paint(c: Ctx, data: Omit<Town, 'fountains'>) {
  c.scale(density, density)
  c.translate(-origin.x, -origin.z)
  c.fillStyle = '#222c34'
  c.fillRect(origin.x, origin.z, width, height)
  poly(c, '#304c46', data.green)
  poly(c, '#345951', data.pitches)
  poly(c, '#354049', data.buildings, 2)
  poly(c, '#286677', data.pools)
  poly(c, '#444f5c', data.parking)
  c.lineCap = c.lineJoin = 'round'
  c.lineWidth = 1.7
  c.strokeStyle = '#46575e'
  c.beginPath()
  for (const p of data.paths) trace(c, p, 1)
  c.stroke()
  c.beginPath()
  trace(c, data.coast)
  c.lineTo(2000, 3500)
  c.lineTo(-3600, 3500)
  c.fillStyle = '#14495a'
  c.fill()
  c.lineWidth = 39
  c.strokeStyle = '#285e69'
  c.stroke()
  c.lineWidth = 11
  c.strokeStyle = '#53949b'
  c.stroke()
  for (const rank of [0, 1, 2, 3]) {
    c.beginPath()
    for (const r of data.roads) if (r.rank === rank) trace(c, r.p)
    c.strokeStyle = ['#66727a', '#959da5', '#bdbfbe', '#e0dbc8'][rank]
    c.lineWidth = [4.8, 7.2, 9.6, 11.8][rank]
    c.stroke()
  }
}

// Recenter each axis independently, clamping to the original map edges so drawImage
// still clips out-of-town pixels to the HUD background.
function offset(center: number, start: number, extent: number) {
  if (center >= start + margin && center <= start + size - margin) return start
  return clamp(Math.round(center) - size / 2, 0, extent * density - size)
}

export class StreetMap {
  private sheet?: HTMLCanvasElement
  private atlas?: HTMLCanvasElement
  private crop?: ReturnType<typeof regional>
  private left = 0
  private top = 0
  private readonly data: Town

  constructor(data: Town) {
    this.data = data
  }

  private move(left: number, top: number) {
    const sheet = (this.sheet ??= document.createElement('canvas'))
    const dx = this.crop ? this.left - left : 0,
      dy = this.crop ? this.top - top : 0
    this.left = left
    this.top = top
    if (!this.crop) {
      sheet.width = sheet.height = size
      this.crop = regional(this.data)
    }
    const c = sheet.getContext('2d', { alpha: false })!
    const repaint = (x: number, y: number, w: number, h: number) => {
      // Widest road radius is 5.9 m, plus antialiasing. Coast is always traced in full.
      const data = this.crop!({
        left: origin.x + (left + x) / density - 8,
        top: origin.z + (top + y) / density - 8,
        right: origin.x + (left + x + w) / density + 8,
        bottom: origin.z + (top + y + h) / density + 8,
      })
      c.save()
      c.beginPath()
      c.rect(x, y, w, h)
      c.clip()
      c.translate(-left, -top)
      paint(c, data)
      c.restore()
    }
    if ((!dx && !dy) || Math.abs(dx) >= size || Math.abs(dy) >= size) {
      repaint(0, 0, size, size)
      return
    }
    // A same-canvas, integer copy keeps the overlap pixel-exact. Only rasterise
    // newly exposed strips, excluding the shared corner on diagonal moves.
    c.imageSmoothingEnabled = false
    c.drawImage(sheet, dx, dy)
    if (dx) repaint(dx > 0 ? 0 : size + dx, 0, Math.abs(dx), size)
    if (dy) repaint(Math.max(0, dx), dy > 0 ? 0 : size + dy, size - Math.abs(dx), Math.abs(dy))
  }

  mini(c: Ctx, p: Point, span: number) {
    const x = (p.x - origin.x) * density,
      y = (p.z - origin.z) * density
    const left = offset(x, this.left, width),
      top = offset(y, this.top, height)
    if (!this.sheet || left !== this.left || top !== this.top) this.move(left, top)
    const r = span * density
    c.drawImage(
      this.sheet!,
      x - this.left - r,
      y - this.top - r,
      2 * r,
      2 * r,
      p.x - span,
      p.z - span,
      2 * span,
      2 * span,
    )
  }

  draw(c: Ctx) {
    if (!this.atlas) {
      const sheet = (this.atlas = document.createElement('canvas'))
      sheet.width = width * density
      sheet.height = height * density
      paint(sheet.getContext('2d', { alpha: false })!, this.data)
    }
    c.drawImage(this.atlas, origin.x, origin.z, width, height)
  }

  close() {
    // Free the large backing store when we leave the map. The 640 px radar
    // keeps its exact crop, so returning to a moving car needs no new raster.
    if (this.atlas) this.atlas.width = 0
    this.atlas = undefined
  }
}
