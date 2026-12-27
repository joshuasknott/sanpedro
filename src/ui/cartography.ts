import { clamp, distance, TAU } from '../math.ts'
import type { Point } from '../math.ts'
import { canWalkTo } from '../game/walk-route.ts'
import { spots } from '../game/events.ts'
import type { Session } from '../game/session.ts'
import type { Route } from '../game/route.ts'
import { StreetMap, streetBounds } from './streetMap.ts'

import { orthoBounds } from '../world/region.ts'
import { rounds } from '../game/courier.ts'
import { Viewport } from './viewport.ts'

type Photos = { town: HTMLImageElement; region: HTMLImageElement }
type Ctx = CanvasRenderingContext2D
const orange = '#ff592f',
  lime = '#ffdb55',
  tide = '#52ead8'
const names: [string, number, number][] = [
  ['SAN PEDRO', -153, -986],
  ['GUADALMINA ALTA', -1548, 136],
  ['GUADALMINA BAJA', -1329, 1272],
  ['NUEVA ALCÁNTARA', 297, 239],
  ['ATALAYA', -2565, 582],
  ['ISDABE', -2533, 1634],
  ['LINDA VISTA', -450, 883],
  ['LAS BÓVEDAS', -666, 1435],
  ['CORTIJO BLANCO', 856, -33],
]

// Fade only the map on screen. The radar crop is always opaque.
function feather(c: Ctx, { x, z, w, h }: typeof streetBounds, scale: number) {
  // Cover fractional edge pixels, but keep the blend narrow on zoomed-in streets.
  const pad = 1 / scale
  const limit = 32 / scale
  const edge = (x: number, y: number, dx: number, dy: number) => {
    dx = clamp(dx, -limit, limit)
    dy = clamp(dy, -limit, limit)
    const fade = c.createLinearGradient(x, y, x + dx, y + dy)
    fade.addColorStop(0, '#000')
    fade.addColorStop(0.25, 'rgba(0,0,0,.85)')
    fade.addColorStop(0.75, 'rgba(0,0,0,.15)')
    fade.addColorStop(1, 'transparent')
    c.fillStyle = fade
    c.fillRect(
      x + Math.min(dx, 0) - pad,
      y + Math.min(dy, 0) - pad,
      (Math.abs(dx) || w) + 2 * pad,
      (Math.abs(dy) || h) + 2 * pad,
    )
  }
  c.globalCompositeOperation = 'destination-out'
  edge(x, z, 150, 0)
  edge(x + w, z, -210, 0)
  edge(x, z, 0, 160)
  edge(x, z + h, 0, -320)
}

function dot(c: Ctx, x: number, z: number, radius: number, fill: string, stroke = '#fff', line = 2) {
  c.fillStyle = fill
  c.strokeStyle = stroke
  c.lineWidth = line
  c.beginPath()
  c.arc(x, z, radius, 0, TAU)
  c.fill()
  if (line) c.stroke()
}

function arrow(c: Ctx, x: number, y: number, yaw: number, size: number) {
  c.save()
  c.translate(x, y)
  c.rotate(-yaw)
  c.beginPath()
  c.moveTo(0, -size)
  c.lineTo(size * 0.72, size * 0.84)
  c.lineTo(0, size * 0.49)
  c.lineTo(-size * 0.72, size * 0.84)
  c.closePath()
  c.strokeStyle = '#18232b'
  c.lineWidth = 5
  c.stroke()
  c.fillStyle = '#fff'
  c.fill()
  c.restore()
}

// Keep the sign clear of the walker arrow, even just after getting out.
function parkingOffset(car: Point, walker: Point, scale: number, gap: number) {
  const dx = car.x - walker.x,
    dz = car.z - walker.z
  const d = Math.hypot(dx, dz)
  if (!d) return { x: gap, z: 0 }
  const s = Math.max(scale, gap / d)
  return { x: dx * s, z: dz * s }
}

function parking(c: Ctx, x: number, y: number, size: number) {
  c.save()
  c.translate(x, y)
  c.scale(size / 18, size / 18)
  c.beginPath()
  c.roundRect(-9, -9, 18, 18, 4)
  c.fillStyle = '#1354ad'
  c.fill()
  c.strokeStyle = '#fff'
  c.lineWidth = 1.75
  c.stroke()
  c.fillStyle = '#fff'
  c.font = '800 15px Manrope, sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText('P', 0, 0.6)
  c.restore()
}

// Beyond radar range, point along the rim bearing. Leave room for north.
function radarParking(c: Ctx, x: number, y: number, northX: number, northY: number) {
  const r = Math.hypot(x, y)
  const limit = x * northX + y * northY > 0.94 * r ? 46 : 70
  if (r <= limit) return parking(c, 96 + x, 96 + y, 22)
  c.save()
  c.translate(96, 96)
  c.rotate(Math.atan2(y, x))
  c.beginPath()
  c.moveTo(limit + 13, -6)
  c.lineTo(limit + 21, 0)
  c.lineTo(limit + 13, 6)
  c.fillStyle = '#fff'
  c.fill()
  c.restore()
  parking(c, 96 + (x * limit) / r, 96 + (y * limit) / r, 22)
}

function plot(c: Ctx, route: Route, scale: number, from = 0, to = route.length, tint = tide, line = 4) {
  c.beginPath()
  const first = route.at(from)
  c.moveTo(first.x, first.z)
  for (const p of route.points) if (p.s >= from && p.s <= to) c.lineTo(p.x, p.z)
  const end = route.at(to)
  c.lineTo(end.x, end.z)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.strokeStyle = '#13242d'
  c.lineWidth = (line + 3) / scale
  c.stroke()
  c.strokeStyle = tint
  c.lineWidth = line / scale
  c.stroke()
}

export class Cartography {
  readonly viewport = new Viewport()
  private photos: Photos
  private readonly base: StreetMap
  private game: Session
  private parkedAt?: [number, number]
  private mode = { cx: 0, cz: 0, s: 1, w: 1, h: 1 }
  constructor(game: Session, photos: Photos) {
    this.photos = photos
    this.base = new StreetMap(game.streets.data)
    this.game = game
  }
  close() {
    this.base.close()
  }
  mini(canvas: HTMLCanvasElement) {
    const c = canvas.getContext('2d')!,
      g = this.game,
      p = g.focus
    const scale = g.walking ? 1.24 : 0.83 - clamp(Math.abs(g.car.speed) * 0.008, 0, 0.39)
    c.save()
    c.scale(canvas.width / 192, canvas.width / 192)
    c.fillStyle = '#17272f'
    c.fillRect(0, 0, 192, 192)
    c.translate(96, 109)
    c.rotate(p.yaw)
    c.scale(scale, scale)
    c.translate(-p.x, -p.z)
    const span = 165 / scale
    this.base.mini(c, p, span)
    const route = g.guide,
      t = g.trial
    if (route)
      plot(
        c,
        route,
        scale,
        Math.max(0, g.progress - 6),
        Math.min(route.length, g.progress + 500),
        t ? lime : tide,
        4.2,
      )
    if (g.trail) {
      c.beginPath()
      // Avoid stroking several kilometres outside the small radar crop.
      // Leave enough distance for the visible bends just in front of us.
      const path = g.trail
      if (g.walking) c.moveTo(p.x, p.z)
      let ahead = 0
      for (let i = g.walking ? 1 : 0; i < path.length; i++) {
        const n = path[i]
        c.lineTo(n.x, n.z)
        if (i) ahead += distance(n, path[i - 1])
        if (ahead > span * 2) break
      }
      c.strokeStyle = tide
      c.lineWidth = 3.3 / scale
      c.setLineDash([4 / scale, 4 / scale])
      c.stroke()
      c.setLineDash([])
    }
    for (const v of g.physics.moving) {
      if (distance(v, p) < span) dot(c, v.x, v.z, 1.7 / scale, '#d0c8ab', '#222', 0)
    }
    const ghost = t?.duel?.rival ?? t?.ghost()
    if (ghost && distance(ghost, p) > 4 && distance(ghost, p) < span)
      dot(c, ghost.x, ghost.z, 5.5 / scale, '#418fff', '#eaf7ff', 1.4 / scale)
    if (!t && !g.job)
      for (let i = 0; i < spots.length; i++) {
        const v = spots[i]
        if (distance(v, p) < span && !g.save.found.has(i))
          dot(c, v.x, v.z, 4.4 / scale, orange, '#fff', 1.7 / scale)
      }
    const end = t?.route.at(t.next) ?? g.destination
    if (end) dot(c, end.x, end.z, 6 / scale, t ? lime : orange, '#fff', 1.7 / scale)
    c.restore()
    c.save()
    c.scale(canvas.width / 192, canvas.width / 192)
    const cos = Math.cos(p.yaw),
      sin = Math.sin(p.yaw)
    if (g.walking) {
      const { x, z } = parkingOffset(g.car, p, scale, 29)
      radarParking(c, x * cos - z * sin, 13 + x * sin + z * cos, sin, -cos)
    }
    arrow(c, 96, 109, 0, 12)
    const x = 96 + sin * 78,
      y = 96 - cos * 78
    dot(c, x, y, 9, '#111d25', '#fff', 0)
    c.font = '800 10px Manrope, sans-serif'
    c.fillStyle = '#fff'
    c.textAlign = 'center'
    c.fillText('N', x, y + 3.6)
    c.restore()
  }

  draw(canvas: HTMLCanvasElement, route?: Route, highlight?: number, pin?: Point, round?: number) {
    const w = Math.max(1, canvas.clientWidth),
      h = Math.max(1, canvas.clientHeight)
    const factor = Math.min(2, devicePixelRatio)
    if (canvas.width !== Math.floor(w * factor) || canvas.height !== Math.floor(h * factor)) {
      canvas.width = w * factor
      canvas.height = h * factor
    }
    const c = canvas.getContext('2d')!,
      g = this.game
    c.setTransform(factor, 0, 0, factor, 0, 0)
    let minX = -3050,
      maxX = 1200,
      minZ = -1370,
      maxZ = 2330
    if (route) {
      minX = minZ = Infinity
      maxX = maxZ = -Infinity
      for (const p of route.points) {
        minX = Math.min(minX, p.x)
        maxX = Math.max(maxX, p.x)
        minZ = Math.min(minZ, p.z)
        maxZ = Math.max(maxZ, p.z)
      }
    }
    const v = this.viewport,
      aerial = !route && v.aerial
    const cx = route ? (minX + maxX) / 2 : v.x,
      cz = route ? (minZ + maxZ) / 2 : v.z
    const margin = Math.min(48, w * 0.1, h * 0.125)
    const s =
      Math.min(
        Math.max(1, w - margin) / Math.max(maxX - minX, 380),
        Math.max(1, h - margin) / Math.max(maxZ - minZ, 380),
      ) * (route ? 1 : v.zoom)
    if (!route) v.scale = s
    this.mode = { cx, cz, s, w, h }
    c.clearRect(0, 0, w, h)
    c.save()
    c.translate(w / 2, h / 2)
    c.scale(s, s)
    c.translate(-cx, -cz)
    c.save()
    if (aerial) {
      const { x, z, w, h } = orthoBounds
      c.drawImage(this.photos.town, x, z, w, h)
      c.fillStyle = '#06142627'
      c.fillRect(x, z, w, h)
    } else this.base.draw(c)
    feather(c, aerial ? orthoBounds : streetBounds, s)
    c.globalCompositeOperation = 'destination-over'
    c.globalAlpha = aerial ? 0.66 : 0.27
    c.drawImage(this.photos.region, -7348.02, -8443.6, 14696.04, 13665.3)
    c.globalAlpha = 1
    c.fillStyle = '#15232c'
    c.setTransform(factor, 0, 0, factor, 0, 0)
    c.fillRect(0, 0, w, h)
    c.restore()
    if (route) plot(c, route, s, 0, route.length, lime, 4.5)
    else if (g.guide) plot(c, g.guide, s, g.progress, g.guide.length, tide, 3.5)
    else if (g.trail?.length) {
      c.beginPath()
      const path = g.trail
      if (g.walking) c.moveTo(g.walker.x, g.walker.z)
      for (let i = g.walking ? 1 : 0; i < path.length; i++) c.lineTo(path[i].x, path[i].z)
      c.strokeStyle = tide
      c.lineWidth = 3 / s
      c.setLineDash([6 / s, 5 / s])
      c.stroke()
    }
    c.restore()
    const xy = (x: number, z: number) => [(x - cx) * s + w / 2, (z - cz) * s + h / 2] as const
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const large = w > 500
    const radius = large ? 11 : 9
    const step = [10, 20, 50, 100, 200, 500, 1000].find((value) => value * s >= 42) ?? 1000
    // Screen-space half extents, including the text halo and active marker ring.
    const occupied: [number, number, number, number][] = []
    const reserve = (p: Point, r: number) => occupied.push([...xy(p.x, p.z), r, r])
    let parked: [number, number] | undefined
    if (route) {
      reserve(route.at(0), radius + 1)
      if (round !== undefined) rounds[round].stops.forEach((p) => reserve(p, radius + 1))
      else reserve(route.at(route.length), radius + 1)
      occupied.push([0, h, 220, 42]) // Region tag
    } else {
      spots.forEach((p, i) => reserve(p, radius + (highlight === i ? 9 : 1)))
      if (pin) reserve(pin, radius + 9)
      if (g.started) reserve(g.focus, 15)
      if (g.walking) {
        const [x, y] = xy(g.focus.x, g.focus.z)
        const offset = parkingOffset(g.car, g.focus, s, 25)
        parked = [x + offset.x, y + offset.z]
        occupied.push([...parked, 11, 11])
      }
      // Layer switch, north indicator, zoom controls and scale bar.
      occupied.push([0, 0, g.started ? 182 : 145, 45], [w, 0, 55, 39], [0, h, 83, 46], [w, h, 21 + step * s, 33])
    }
    const place = (x: number, y: number, rx: number, ry: number) => {
      if (x < rx + 3 || x > w - rx - 3 || y < ry + 3 || y > h - ry - 3) return false
      for (const [a, b, u, v] of occupied) if (Math.abs(x - a) < rx + u && Math.abs(y - b) < ry + v) return false
      occupied.push([x, y, rx, ry])
      return true
    }
    const fontSize = large && s >= 0.075 ? 10 : 9
    c.font = '800 ' + fontSize + 'px Manrope,sans-serif'
    c.lineWidth = 3
    c.strokeStyle = 'rgba(18,30,40,.85)'
    c.fillStyle = '#ecede7'
    const shift = Math.min(20, 300 * s)
    const offsets = [
      [0, 0],
      [0, -10],
      [0, 10],
      [-shift, 0],
      [shift, 0],
      [0, -shift],
      [0, shift],
    ]
    for (const [name, x, z] of names) {
      const [px, pz] = xy(x, z)
      if (px < 0 || px > w || pz < 0 || pz > h) continue
      const rx = c.measureText(name).width / 2 + 4
      for (const [dx, dy] of offsets) {
        if (!place(px + dx, pz + dy, rx, fontSize / 2 + 3)) continue
        c.strokeText(name, px + dx, pz + dy)
        c.fillText(name, px + dx, pz + dy)
        break
      }
    }
    if (!route && s > 0.3) {
      const drawn = new Set<string>()
      c.font = '700 11px Manrope, sans-serif'
      c.strokeStyle = '#0b1723e8'
      c.lineWidth = 3.75
      c.lineJoin = 'round'
      c.fillStyle = '#fff9eb'
      for (const road of g.streets.data.roads) {
        const name = road.name
        if (!name || drawn.has(name) || (road.rank === 0 && s < 0.6)) continue
        const pts = road.p
        let half = 0
        for (let i = 2; i < pts.length; i += 2) {
          const dx = pts[i] - pts[i - 2],
            dz = pts[i + 1] - pts[i - 1]
          const [x, y] = xy(pts[i] - 0.5 * dx, pts[i + 1] - 0.5 * dz)
          if (
            x < 40 ||
            x > w - 40 ||
            y < 25 ||
            y > h - 25 ||
            Math.hypot(dx, dz) * s < Math.max(20, name.length * 2)
          )
            continue
          half ||= c.measureText(name).width / 2 + 4
          const angle = Math.atan2(dz, dx) + (dx < 0 ? Math.PI : 0)
          const cos = Math.abs(Math.cos(angle)),
            sin = Math.abs(Math.sin(angle))
          if (!place(x, y, half * cos + 9 * sin, half * sin + 9 * cos)) continue
          drawn.add(name)
          c.save()
          c.translate(x, y)
          c.rotate(angle)
          c.strokeText(name, 0, 0)
          c.fillText(name, 0, 0)
          c.restore()
          break
        }
      }
    }
    this.parkedAt = parked
    const marker = (p: Point, label: string, active: boolean, fill = orange) => {
      const [x, y] = xy(p.x, p.z)
      const r = radius + (active ? 3 : 0)
      if (active) dot(c, x, y, r + 6, '#ff532c69', '#fff', 0)
      dot(c, x, y, r, fill, '#f6f4ec', active ? 2.2 : 1.2)
      c.fillStyle = fill === lime ? '#17212b' : 'white'
      c.font = '800 ' + (large ? 10 : 9) + 'px Manrope,sans-serif'
      c.fillText(label, x, y + 0.6)
    }
    if (route) {
      if (round !== undefined) {
        marker(route.at(0), '•', false, '#167769')
        rounds[round].stops.forEach((p, i) => marker(p, String(i + 1), false, lime))
      } else {
        marker(route.at(0), 'A', false, '#167769')
        marker(route.at(route.length), 'B', false, lime)
      }
    } else {
      for (let i = 0; i < spots.length; i++)
        if (i !== highlight) marker(spots[i], String(i + 1), false, g.save.found.has(i) ? '#187269' : '#3f505c')
      if (highlight !== undefined) marker(spots[highlight], String(highlight + 1), true)
      if (g.started) {
        const p = g.focus
        const pt = xy(p.x, p.z)
        arrow(c, pt[0], pt[1], p.yaw, 10)
      }
      if (pin) marker(pin, '◆', true)
      if (parked) parking(c, ...parked, 18)
      const x = w - 14,
        left = x - step * s
      c.fillStyle = '#0b1521c7'
      c.fillRect(left - 5, h - 31, step * s + 10, 25)
      c.fillStyle = '#fffcf1'
      c.fillRect(left, h - 12, step * s, 2)
      c.font = '700 10px Manrope,sans-serif'
      c.fillText(step === 1000 ? '1 km' : step + ' m', (x + left) * 0.5, h - 21)
    }
  }

  pick(canvas: HTMLCanvasElement, event: MouseEvent) {
    const { cx, cz, s, w, h } = this.mode,
      b = canvas.getBoundingClientRect()
    const x = (event.clientX - b.left - w / 2) / s + cx,
      z = (event.clientY - b.top - h / 2) / s + cz
    const p = { x, z }
    const g = this.game
    if (g.walking && this.parkedAt) {
      const [px, py] = this.parkedAt
      if (Math.hypot(event.clientX - b.left - px, event.clientY - b.top - py) <= 14) return { point: g.parkedPin }
    }
    let closest = -1,
      best = 18
    for (let i = 0; i < spots.length; i++) {
      const d = distance(p, spots[i]) * s
      if (d < best) {
        closest = i
        best = d
      }
    }
    if (closest >= 0) return { index: closest }
    if (
      g.walking &&
      (g.overpass.deck(p) !== undefined || g.crossing.deck(p) !== undefined || canWalkTo(g.physics, p))
    )
      return { point: p }
    const street = this.game.streets.nearest(x, z, false, true)
    if (street && distance(street, p) * s < 28) return { point: { x: street.x, z: street.z } }
  }
}
