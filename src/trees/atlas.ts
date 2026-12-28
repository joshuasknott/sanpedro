import { clamp, ease, random, TAU } from '../math.ts'
import type { Textures } from '../world/assets.ts'
import { canvasTexture } from '../world/batch.ts'
import { crowns, palms } from './crowns.ts'
import type { Palm } from './crowns.ts'

export type Rect = readonly [x: number, y: number, w: number, h: number]
export const SIZE = 2048
export const tiles = {
  carob: [6, 6, 500, 500],
  pine: [518, 6, 500, 500],
  oleander: [6, 518, 500, 500],
  bougainvillea: [518, 518, 500, 500],
  dateBark: [1030, 6, 244, 1012],
  palm: [1286, 6, 244, 1012],
  bark: [1542, 6, 500, 500],
  // Edge-on fan tips sample coarse mip levels. Keep the blades a full
  // 64 texels from the opaque bark above and to the left.
  fan: [1600, 576, 384, 384],
  date: [6, 1030, 500, 1012],
  dateSide: [518, 1030, 500, 500],
  dateTop: [518, 1542, 328, 328],
  fanSide: [1030, 1030, 500, 500],
  fanTop: [858, 1542, 328, 328],
  gum: [1198, 1542, 332, 500],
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
  const colors = ['#627939', '#648345', '#6d8545', '#4f6c40', '#7f9449', '#55763e', '#779657']
  const n = far ? 30 : 60
  for (const side of [-1, 1]) {
    let bend = 0.03
    for (let i = 0; i < n; i++) {
      // Leave several leaflet widths of sky between groups. Sub-pixel
      // individual slots otherwise merge to one solid blade in the mipmaps.
      const part = i % (far ? 3 : 4)
      const t = 0.075 + (0.9 * (i + rand() * 0.19)) / n
      const plume = Math.sin(Math.PI * Math.pow(t, 0.83)) ** 0.57
      const torn = !part || (part === 1 && i % 3 !== 0 && !far)
      const w = side * plume * (torn ? 0.24 + 0.31 * rand() : 0.76 + 0.235 * rand()) * Math.min(1, (t - 0.055) * 9)
      if (part === 0) bend = 0.061 + 0.049 * rand()
      const tilt = Math.min(0.997 - t, (bend - (part * 0.25) / n + (rand() - 0.5) * 0.015) * plume)
      const thick = (far ? 1.01 : 0.53 + rand() * 0.29) / n
      const root = project(t, 0)
      const tip = project(t + tilt, w)
      const mid = t + tilt * 0.41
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

// The fan opens out from a single pin to its first fold. Neighbouring
// pleats stay together in small bundles before their free ends turn down.
// Vary the depth of the clefts so a shrinking fan keeps both blades and sky.
function fan(ctx: Brush, project: Plot) {
  const rand = random(462)
  const light = ['#7d9546', '#8a9d4d', '#809944', '#728d47']
  const shade = ['#516b3a', '#486432', '#5b713a', '#62763d']
  const hub = project(0, 0)
  const open = 0.41 // first ring of the close mesh
  const n = 36
  for (let start = 0; start < n;) {
    const count = Math.min(n - start, 2 + Math.floor(rand() * 3))
    const centre = (2 * start + count) / n - 1
    const length = 0.71 + 0.29 * Math.sqrt(rand()) - 0.04 * centre * centre
    const curl = (rand() - 0.5) * 1.8 * (1 - centre * centre) - 0.77 * centre
    const turn = rand() < 0.27 ? -1 : 1
    for (let j = 0; j < count; j++) {
      const s = (2 * (start + j) + 1) / n - 1
      const rib = (t: number, offset: number) => project(t, s + (2 * offset) / n)
      const torn = rand() < 0.2
      const end = torn ? 0.54 + rand() * 0.17 : length - rand() * 0.086
      const split = 0.42 + rand() * 0.09
      const shoulder = split + (end - split) * 0.46
      const neck = split + (end - split) * 0.81
      const sweep = curl + ((count - 1) / 2 - j) * 0.34 + 0.25 * (rand() - 0.5)
      const bow = 0.31 * sweep
      const hook = 0.7 * sweep
      const tip = rib(end, sweep)
      const fold = rib(shoulder, bow)
      const hinge = rib(neck, hook)
      for (const side of [-1, 1]) {
        const outer = side < 0 ? j === 0 : j === count - 1
        const palette = side === turn ? light : shade
        polygon(ctx, palette[Math.floor(rand() * palette.length)], [
          hub,
          rib(open, side * 0.5),
          rib(outer ? 0.42 : split, side * 0.5),
          rib(shoulder, bow + side * (outer ? 0.17 : 0.35)),
          rib(neck, hook + side * (outer ? 0.16 : 0.23)),
          tip,
          hinge,
          fold,
          rib(open, 0),
        ])
      }
      polygon(ctx, torn ? '#bcab62' : '#adb867', [
        hub,
        rib(open, -0.062),
        rib(shoulder, bow - 0.076),
        rib(neck, hook - 0.042),
        tip,
        rib(neck, hook + 0.064),
        rib(shoulder, bow + 0.053),
        rib(open, 0.06),
      ])
    }
    start += count
  }
}

function distantFan(ctx: Brush, project: Plot) {
  const rand = random(462)
  const n = 21
  for (let i = 0; i < n; i++) {
    const a = (2 * i) / n - 1,
      b = a + 2 / n,
      m = (a + b) / 2
    const h = rand() < 0.14 ? 0.54 + 0.21 * rand() : 0.85 + 0.148 * rand()
    const split = Math.min(h - 0.16, 0.28 + 0.18 * rand())
    const tip = project(h, m + ((rand() - 0.5) * 0.95) / n)
    const root = project(0, m)
    polygon(ctx, rand() > 0.36 ? '#789437' : '#95a63c', [root, project(0, a), project(split, a), tip])
    polygon(ctx, rand() > 0.36 ? '#506425' : '#72772e', [root, project(0, b), project(split, b), tip])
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
      distantFan(ctx, project)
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

// Each existing atlas cell holds a whole tree for the distant impostor
// and three different branch silhouettes. Leave room for the mip footprint
// on all four sides, particularly on cards seen edge-on from the street.
export function sprayTile(kind: Tile, index: number): Rect {
  const [x, y, w, h] = tiles[kind]
  return [x + (index % 2) * (w / 2) + 3, y + (index >> 1) * (h / 2) + 3, w / 2 - 6, h / 2 - 6]
}

function sprays(ctx: Brush, image: HTMLImageElement, kind: 'pine' | 'carob' | 'gum' | 'orange') {
  const pine = kind === 'pine',
    gum = kind === 'gum'
  const rand = random(pine ? 139 : gum ? 738 : kind === 'orange' ? 822 : 324)
  const patch = document.createElement('canvas')
  patch.width = patch.height = 250
  const brush = patch.getContext('2d')!
  const w = image.width / 2,
    h = image.height / 2

  // Keep the full photographed branching pattern for distant trees only.
  ctx.drawImage(image, pine ? w + 1 : 1, 1, w - 2, h - 2, ...sprayTile(kind, 0))
  for (let variant = 1; variant <= 3; variant++) {
    brush.globalCompositeOperation = 'source-over'
    brush.clearRect(0, 0, 250, 250)
    const arms = gum ? 11 : 13
    // Follow bent twigs outwards, alternating sides. The fine, broken
    // silhouette comes from individual leaves around each denser node.
    for (let i = 0; i < arms; i++) {
      brush.beginPath()
      const a = (TAU * (i + rand() * 0.8)) / arms
      const reach = 66 + 33 * rand()
      const dx = Math.cos(a),
        dy = Math.sin(a)
      const bend = 48 * (rand() - 0.5)
      for (let j = 0; j < 5; j++) {
        const t = (j + 1) / 5
        const side = bend * t * t + (j % 2 ? -1 : 1) * rand() * 16
        const x = 125 + dx * t * reach - dy * side
        const y = 125 + (dy * t * reach + dx * side) * (pine ? 0.91 : 0.96) + (gum ? 15 * t * t - 9 : 0)
        const r = (pine || gum ? 18 : 17) - 1.5 * j + 5 * rand()
        const skew = gum ? 1.24 : pine ? 0.69 : 0.92
        brush.moveTo(x + r * 0.74, y)
        brush.ellipse(x, y, r * 0.74, r * skew * 0.74, 0, 0, TAU)
        for (let k = 0; k < 15; k++) {
          const angle = k * 2.4
          const radius = r * (0.61 + 0.76 * rand())
          const u = x + Math.cos(angle) * radius
          const v = y + Math.sin(angle) * radius * skew
          const size = 3 + 3.2 * rand()
          brush.moveTo(u, v)
          brush.ellipse(u, v, size, size * (gum ? 0.23 : 0.5), gum ? 1.6 + rand() * 0.9 : angle + rand(), 0, TAU)
        }
      }
      brush.fill()
    }
    // Crops of the leafy parts keep the scale of individual leaves
    // consistent without stamping a miniature trunk on each bough.
    brush.globalCompositeOperation = 'source-in'
    const sx = pine ? [0, 1.07, 1.11, 1.16][variant] : [0, 0.03, 0.26, 0.13][variant]
    const sy = pine ? 0.385 : variant === 2 ? 0.24 : 0.04
    brush.drawImage(image, sx * w, sy * h, (pine ? 0.41 : 0.69) * w, (pine ? 0.17 : 0.7) * h, 0, 0, 250, 250)
    if (kind === 'orange') {
      brush.globalCompositeOperation = 'source-atop'
      flowers(brush, [0, 0, 250, 250], variant)
    }
    // At alphaTest 0.29 this keeps tiny gaps in the mips. Otherwise
    // a spray seen at a grazing angle becomes an opaque streak.
    ctx.globalAlpha = 0.445
    ctx.drawImage(patch, ...sprayTile(kind, variant))
    ctx.globalAlpha = 1
  }
}

function flowers(ctx: Brush, [x, y, w, h]: Rect, fruit = 0) {
  const rand = random(fruit ? 402 + fruit : 879)
  for (let i = 0; i < (fruit ? 8 : 14); i++) {
    const a = rand() * TAU,
      r = 0.37 * Math.sqrt(rand())
    const cx = x + w * (0.5 + Math.sin(a) * r),
      cy = y + h * (0.5 + Math.cos(a) * r)
    const size = fruit ? 1.85 + rand() * 1.64 : 3 + 3.3 * rand()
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

// The tall trunks are about five circumferences high. A softer, offset
// layer at a different scale breaks up the repeated knots and moss stripes.
function bark(ctx: Brush, image: HTMLImageElement) {
  const [x, y, w, h] = tiles.bark
  ctx.save()
  ctx.translate(x, y)
  ctx.beginPath()
  ctx.rect(-6, -6, w + 12, h + 12)
  ctx.clip()
  // Keep the horizontal wrap continuous through the six-pixel gutter.
  function courses(height: number) {
    for (let row = -1; row * height <= h; row++)
      for (let col = -1; col <= 1; col++) ctx.drawImage(image, col * w, row * height, w, height)
  }
  courses(h / 5)
  ctx.translate(285, -28)
  ctx.scale(-1, 1)
  ctx.globalAlpha = 0.3
  courses(166)
  ctx.restore()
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
  for (const kind of ['carob', 'pine', 'gum', 'orange'] as const) sprays(ctx, foliage, kind)
  ctx.drawImage(foliage, 1, h + 1, w - 2, h - 2, ...tiles.oleander)
  ctx.drawImage(foliage, w + 1, h + 1, w - 2, h - 2, ...tiles.bougainvillea)
  ctx.drawImage(foliage, 1, h + 1, w - 2, h - 2, ...tiles.blossom)
  flowers(ctx, tiles.blossom)
  trunk(ctx, textures.palm.image as HTMLImageElement)
  bark(ctx, textures.bark.image as HTMLImageElement)
  ctx.fillStyle = '#fff'
  ctx.fillRect(1632, 1952, 320, 84)
  feather(ctx, plot(tiles.date), false)
  // Give clear texels a leaf colour below the alpha cutoff. Otherwise
  // filtering the fine tips against transparent black leaves a dark fringe.
  ctx.fillStyle = 'rgba(104, 128, 58, 0.043)'
  ctx.fillRect(...tiles.fan)
  fan(ctx, plot(tiles.fan))
  for (const kind of ['date', 'fan'] as const) {
    silhouette(ctx, kind, false)
    silhouette(ctx, kind, true)
  }
  atlases.set(textures, texture)
  return texture
}
