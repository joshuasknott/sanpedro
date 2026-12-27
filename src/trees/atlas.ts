import { clamp, ease, random, TAU } from '../math.ts'
import type { Textures } from '../world/assets.ts'
import { canvasTexture } from '../world/batch.ts'
import { crowns, palms } from './crowns.ts'
import type { Palm } from './crowns.ts'

type Rect = readonly [x: number, y: number, w: number, h: number]
export const SIZE = 2048
export const tiles = {
  carob: [6, 6, 500, 500],
  pine: [518, 6, 500, 500],
  oleander: [6, 518, 500, 500],
  bougainvillea: [518, 518, 500, 500],
  dateBark: [1030, 6, 244, 1012],
  palm: [1286, 6, 244, 1012],
  bark: [1542, 6, 500, 500],
  fan: [1542, 518, 500, 500],
  date: [6, 1030, 500, 1012],
  dateSide: [518, 1030, 500, 500],
  dateTop: [518, 1542, 500, 500],
  fanSide: [1030, 1030, 500, 500],
  fanTop: [1030, 1542, 500, 500],
  orange: [1542, 1030, 500, 500],
  blossom: [1542, 1542, 500, 392],
  plain: [1680, 1970, 224, 48],
} as const satisfies Record<string, Rect>
export type Tile = keyof typeof tiles

type XY = readonly [number, number]
type Plot = (t: number, s: number) => XY
type Brush = CanvasRenderingContext2D

function polygon(ctx: Brush, color: string, points: XY[]) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(...points[0])
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i])
  ctx.closePath()
  ctx.fill()
}

function plot([x, y, w, h]: Rect): Plot {
  return (t, s) => [x + w * (0.5 + 0.5 * s), y + h * (1 - t)]
}

// Two ranks of lanceolate pinnae, each with a paler fold. The shadow pass
// samples these very same cut-outs rather than the bounding planes.
function feather(ctx: Brush, project: Plot, far: boolean) {
  const rand = random(819)
  const colors = ['#607438', '#667d40', '#65793c', '#526835', '#778743', '#516732', '#708647']
  const n = far ? 34 : 78
  for (const side of [-1, 1]) {
    let bend = 0.03
    for (let i = 0; i < n; i++) {
      const t = 0.09 + (0.883 * (i + rand() * 0.39)) / n
      const plume = Math.sin(Math.PI * Math.pow(t, 0.83)) ** 0.57
      const w = side * plume * (0.78 + 0.214 * rand()) * Math.min(1, (t - 0.055) * 10)
      bend = bend * 0.76 + (0.018 + 0.089 * rand()) * 0.24
      const tilt = Math.min(0.997 - t, (bend + (rand() - 0.5) * 0.036) * plume)
      const thick = (far ? 1.2 : 0.65 + rand() * 0.4) / n
      const root = project(t, 0)
      const tip = project(t + tilt, w)
      const mid = t + tilt * 0.34
      const elbow = project(mid + thick * 0.86, w * 0.59)
      const ridge = project(mid + thick * 0.25, w * 0.59)
      const ochre = rand() < 0.043
      polygon(ctx, ochre ? '#908848' : colors[Math.floor(rand() * colors.length)], [
        root,
        project(mid - thick * 0.04, w * 0.59),
        tip,
        elbow,
        project(t + thick * 0.9, 0),
      ])
      if (!far) {
        polygon(ctx, ochre ? '#c8ae61' : '#84984e', [root, elbow, tip, ridge])
        if (i % 5 === 0) polygon(ctx, '#96a360', [ridge, tip, project(mid + thick * 0.4, w * 0.59)])
      }
    }
  }
  polygon(ctx, '#928641', [
    project(0, -0.072),
    project(0.58, -0.029),
    project(1, 0),
    project(0.58, 0.029),
    project(0, 0.072),
  ])
  if (!far) polygon(ctx, '#c1b66c', [project(0, -0.054), project(0.78, 0), project(0, 0.01)])
}

function fan(ctx: Brush, project: Plot, far: boolean) {
  const rand = random(462)
  const n = far ? 21 : 53
  for (let i = 0; i < n; i++) {
    const a = (2 * i) / n - 1,
      b = a + 2 / n,
      m = (a + b) / 2
    const h = 0.81 + 0.187 * rand()
    const split = 0.36 + 0.35 * rand()
    const tip = project(h, m + ((rand() - 0.5) * 0.95) / n)
    const root = project(0, m)
    polygon(ctx, i % 3 ? '#698349' : '#87924a', [root, project(0, a), project(split, a), tip])
    polygon(ctx, i % 3 ? '#4e6d3e' : '#5f743c', [root, project(0, b), project(split, b), tip])
    if (!far) {
      polygon(ctx, '#a6ac6b', [root, project(0.48, m - 0.004), tip])
      if (i % 3 === 0) {
        ctx.strokeStyle = '#c7b879'
        ctx.lineWidth = 0.92
        ctx.beginPath()
        ctx.moveTo(...project(split, a))
        const [x, y] = project(h, m)
        ctx.quadraticCurveTo(x - 8, y + 19, x - 1, y)
        ctx.stroke()
      }
    }
  }
}

function silhouette(ctx: Brush, kind: Palm, top: boolean) {
  const { spread } = palms[kind]
  const [x, y, w, h] =
    tiles[top ? (kind === 'fan' ? 'fanTop' : 'dateTop') : kind === 'fan' ? 'fanSide' : 'dateSide']
  const scale = w / (spread * 2)
  const origin: XY = [x + w / 2, y + h / 2]
  const leaves = [...crowns[kind]].sort((a, b) => (top ? b.age - a.age : a.point(0.7, 0)[2] - b.point(0.7, 0)[2]))
  for (const leaf of leaves) {
    const project: Plot = (t, s) => {
      const [dx, dy, dz] = leaf.point(t, s)
      return [origin[0] + dx * scale, origin[1] + scale * (top ? dz : dz * 0.12 - dy)]
    }
    if (kind === 'fan') {
      ctx.strokeStyle = '#918544'
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.moveTo(...origin)
      ctx.lineTo(...project(0.05, 0))
      ctx.stroke()
      fan(ctx, project, true)
    } else feather(ctx, project, true)
  }
}

// One continuous strip per stem. Work on a small CPU canvas to keep pixel
// reads off the full foliage atlas. The six-pixel gutters wrap at the UV seam.
function trunk(ctx: Brush, image: HTMLImageElement) {
  const strip = document.createElement('canvas')
  const pad = tiles.dateBark[1]
  strip.width = tiles.dateBark[2]
  strip.height = tiles.dateBark[3] + 2 * pad
  const brush = strip.getContext('2d', { willReadFrequently: true })!
  for (const kind of ['date', 'fan'] as const) {
    const [x] = kind === 'date' ? tiles.dateBark : tiles.palm
    // Turn the grain end for end so the same fissure is at a different height.
    if (kind === 'fan') brush.setTransform(-1, 0, 0, -1, strip.width, strip.height)
    brush.drawImage(image, 0, 0, strip.width, strip.height)
    const skin = brush.getImageData(0, 0, strip.width, strip.height)
    weatherStem(skin, kind)
    ctx.putImageData(skin, x, 0)
    ctx.putImageData(skin, x - strip.width, 0, strip.width - pad, 0, pad, strip.height)
    ctx.putImageData(skin, x + strip.width, 0, 0, 0, pad, strip.height)
  }
}

function weatherStem({ width, height, data }: ImageData, kind: Palm) {
  const date = kind === 'date'
  const rand = random(date ? 7152 : 466)
  const pixelsPerMetre = tiles.dateBark[3] / (palms[kind].height + 0.6)
  const ground = height - tiles.dateBark[1] - 0.34 * pixelsPerMetre
  // Keep the photographed pores through the cut faces. Darker, streaked
  // root tissue replaces the clean scars on the swollen foot of the trunk.
  for (let x = 0; x < width; x++) {
    let fibre = 0
    for (let y = 0; y < height; y++) {
      const i = 4 * (y * width + x)
      fibre = fibre * 0.93 + (rand() - 0.5) * 9
      const root = ease(1 - (ground - y + fibre) / (pixelsPerMetre * 0.81))
      const grain = fibre * (0.55 + root) - 37 * root
      data[i] = data[i] * (date ? 0.89 : 0.87) + grain
      data[i + 1] = data[i + 1] * (date ? 0.83 : 0.89) + grain
      data[i + 2] = data[i + 2] * (date ? 0.79 : 0.93) + grain
    }
  }

  // Follow the spiral of Phoenix leaf bases. Each scar is a torn crescent
  // with a shaded fold below it. On Washingtonia only faint rings remain.
  let phase = 0
  const spacing = () => pixelsPerMetre * (date ? 0.009 + rand() * 0.006 : 0.065 + rand() * 0.08)
  for (let y = 0; y < ground; y += spacing()) {
    phase = (phase + 0.382 + (rand() - 0.5) * 0.012) % 1
    const center = Math.floor(phase * width)
    const span = date ? 14 + rand() * 9 : width / 2
    const bow = date ? 2 + rand() * 5 : 1
    const tilt = (rand() - 0.5) * (date ? 6 : 2)
    const depth = (date ? 0.36 + rand() * 0.46 : 0.1 + rand() * 0.22) * ease((ground - y) / pixelsPerMetre)
    const thickness = date ? 2.4 + rand() * 2.7 : 0.8 + rand()
    let tear = 0
    for (let j = -Math.floor(span); j < span; j++) {
      const x = (center + j + width) % width
      const u = j / span
      tear = tear * 0.78 + (rand() - 0.5) * (date ? 1.9 : 0.55)
      const fold = y - bow * u * u + tilt * u + tear
      const strength = depth * clamp((1 - Math.abs(u)) * (date ? 3 : 10)) * (0.72 + rand() * 0.44)
      for (let row = Math.floor(fold) - 9; row < fold + 6; row++) {
        if (row < 0 || row >= height) continue
        const i = 4 * (row * width + x)
        const d = row - fold + (rand() - 0.5) * 1.4
        const shade = strength * clamp(1 - Math.abs(d) / (d < 0 ? thickness * 0.74 : thickness * 1.25))
        const lip = strength * clamp(1 - Math.abs(d + thickness + 0.8) / 3.7) * 39
        data[i] = data[i] * (1 - shade * 0.84) + lip
        data[i + 1] = data[i + 1] * (1 - shade) + lip
        data[i + 2] = data[i + 2] * (1 - shade) + lip * 0.81
      }
    }
  }
}

function flowers(ctx: Brush, [x, y, w, h]: Rect, fruit: boolean) {
  const rand = random(fruit ? 402 : 879)
  for (let i = 0; i < (fruit ? 24 : 14); i++) {
    const a = rand() * TAU,
      r = 0.37 * Math.sqrt(rand())
    const cx = x + w * (0.5 + Math.sin(a) * r),
      cy = y + h * (0.5 + Math.cos(a) * r)
    const size = 3 + 3.3 * rand()
    if (fruit) {
      ctx.beginPath()
      ctx.arc(cx, cy, size, 0, TAU)
      ctx.fillStyle = '#b64b0d'
      ctx.fill()
      ctx.beginPath()
      ctx.arc(cx + 0.6, cy - 1.2, size * 0.83, 0, TAU)
      ctx.fillStyle = '#fca634'
      ctx.fill()
    } else {
      ctx.fillStyle = i % 3 ? '#ffd5ce' : '#ed817d'
      for (let j = 0; j < 5; j++) {
        ctx.beginPath()
        ctx.arc(cx + size * Math.cos((j * TAU) / 5), cy + size * Math.sin((j * TAU) / 5), size * 0.85, 0, TAU)
        ctx.fill()
      }
    }
  }
}

const atlases = new WeakMap<Textures, ReturnType<typeof canvasTexture>['texture']>()
export function treeAtlas(textures: Textures) {
  const existing = atlases.get(textures)
  if (existing) return existing
  const { ctx, texture } = canvasTexture(SIZE)
  texture.name = 'San Pedro · arbolado'
  const foliage = textures.foliage.image as HTMLImageElement
  const w = foliage.width / 2,
    h = foliage.height / 2
  for (const [i, key] of (['carob', 'pine', 'oleander', 'bougainvillea'] as const).entries()) {
    ctx.drawImage(foliage, (i % 2) * w + 1, Math.floor(i / 2) * h + 1, w - 2, h - 2, ...(tiles[key] as Rect))
  }
  ctx.drawImage(foliage, 1, 1, w - 2, h - 2, ...tiles.orange)
  ctx.drawImage(foliage, 1, h + 1, w - 2, h - 2, ...tiles.blossom)
  flowers(ctx, tiles.orange, true)
  flowers(ctx, tiles.blossom, false)
  trunk(ctx, textures.palm.image as HTMLImageElement)
  ctx.drawImage(textures.bark.image as HTMLImageElement, 1536, 0, 512, 512)
  ctx.fillStyle = '#fff'
  ctx.fillRect(1632, 1952, 320, 84)
  feather(ctx, plot(tiles.date), false)
  fan(ctx, plot(tiles.fan), false)
  for (const kind of ['date', 'fan'] as const) {
    silhouette(ctx, kind, false)
    silhouette(ctx, kind, true)
  }
  atlases.set(textures, texture)
  return texture
}
