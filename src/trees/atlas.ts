import { clamp, ease, random, TAU } from '../math.ts'
import type { Textures } from '../world/assets.ts'
import { canvasTexture } from '../world/batch.ts'
import { crowns, leaders, limbs, palms } from './crowns.ts'
import type { Broadleaf, Palm } from './crowns.ts'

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
  const colors = ['#5c7045', '#617850', '#6b8052', '#496348', '#78894e', '#526d4e', '#718c5e']
  const n = far ? 30 : 60
  for (const side of [-1, 1]) {
    let bend = 0.03,
      part = 0,
      group = 0
    for (let i = 0; i < n; i++) {
      // Leave several leaflet widths of sky between groups. Sub-pixel
      // individual slots otherwise merge to one solid blade in the mipmaps.
      if (part === group) {
        part = 0
        group = (far ? 2 : 3) + Math.floor(rand() * 3)
        bend = 0.047 + 0.07 * rand()
      }
      const t = 0.075 + (0.9 * (i + rand() * 0.19)) / n
      const plume = Math.sin(Math.PI * Math.pow(t, 0.83)) ** 0.57
      const torn = !part || (part === 1 && group === 5)
      const w = side * plume * (torn ? 0.29 + 0.4 * rand() : 0.76 + 0.235 * rand()) * Math.min(1, (t - 0.055) * 9)
      const tilt = Math.min(0.997 - t, (bend - (part * 0.21) / n + (rand() - 0.5) * 0.018) * plume)
      part++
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
        polygon(ctx, ochre ? '#c8ae61' : '#80905d', [root, elbow, tip, ridge])
        if (i % 5 === 0) polygon(ctx, '#929f6b', [ridge, tip, project(mid + thick * 0.4, w * 0.59)])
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
  const light = ['#8c9c60', '#9ba65c', '#7c9251', '#718655']
  const shade = ['#445f46', '#415639', '#496442', '#627247']
  const hub = project(0, 0)
  const open = 0.41 // first ring of the close mesh
  const n = 36
  for (let start = 0; start < n;) {
    const count = Math.min(n - start, 2 + Math.floor(rand() * 3))
    const centre = (2 * start + count) / n - 1
    const length = 0.71 + 0.29 * Math.sqrt(rand()) - 0.04 * centre * centre
    const curl = (rand() - 0.5) * 1.8 * (1 - centre * centre) - 0.77 * centre
    const turn = rand() < 0.27 ? -1 : 1
    // A few deep rips survive filtering. The unsplit part of each pleat
    // closes towards the central pin, just as its triangle does in UV space.
    const cleft = 0.17 + 0.22 * rand()
    for (let j = 0; j < count; j++) {
      const s = (2 * (start + j) + 1) / n - 1
      const rib = (t: number, offset: number) => project(t, (s + (2 * offset) / n) * Math.min(1, t / open))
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
          ...(outer ? [rib(cleft, side * 0.5)] : []),
          rib(open, side * (outer ? 0.24 : 0.5)),
          rib(split, side * (outer ? 0.17 : 0.5)),
          rib(shoulder, bow + side * (outer ? 0.16 : 0.37)),
          rib(neck, hook + side * (outer ? 0.16 : 0.23)),
          tip,
          hinge,
          fold,
          rib(open, 0),
        ])
      }
      polygon(ctx, torn ? '#c6a952' : '#adba72', [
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
  polygon(ctx, '#c5ba68', [hub, project(0.21, -0.022), project(0.49, 0), project(0.18, 0.02)])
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
    polygon(ctx, rand() > 0.36 ? '#6c8150' : '#84935b', [root, project(0, a), project(split, a), tip])
    polygon(ctx, rand() > 0.36 ? '#485f3f' : '#616f42', [root, project(0, b), project(split, b), tip])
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

// Project the same leader and four forks as the street mesh. Each pass
// stamps one fresh spray from the small working canvas, so the far tier
// needs neither a readback nor a second texture.
function distantBoughs(ctx: Brush, kind: Broadleaf, patch: HTMLCanvasElement, variant: number) {
  const [x, y, w, h] = sprayTile(kind, 0)
  const [width, height, top] = leaders[kind]
  const groups = limbs[kind].map(([a, reach, rise, r, depth]) => [reach * Math.cos(a - 0.55), rise, r, depth])
  groups.push([0, top - height, width, height])
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.translate(x + w / 2, y + h / 2)
  ctx.scale(w / 2, h / 2)
  const wing = variant - 2
  for (const [i, [cx, cy, r, depth]] of groups.entries()) {
    if (variant === 1) {
      ctx.strokeStyle = kind === 'gum' ? '#81765e' : '#534836'
      ctx.lineWidth = 0.036
      ctx.beginPath()
      ctx.moveTo(0, 0.73 - 0.1 * i)
      ctx.quadraticCurveTo(cx * 0.68, 0.51 - cy, cx, -cy)
      ctx.stroke()
    }
    const rx = r * (wing ? 0.73 : 1)
    const ry = depth * (wing ? 0.79 : 1)
    const u = cx + wing * r * 0.39
    const v = cy + wing * depth * (i % 2 ? -0.23 : 0.23)
    ctx.drawImage(patch, u - rx, -v - ry, rx * 2, ry * 2)
  }
  ctx.restore()
}

function sprays(ctx: Brush, image: HTMLImageElement, kind: Broadleaf) {
  const pine = kind === 'pine',
    gum = kind === 'gum'
  const rand = random(pine ? 139 : gum ? 738 : kind === 'orange' ? 822 : 324)
  const patch = document.createElement('canvas')
  patch.width = patch.height = 250
  const brush = patch.getContext('2d')!
  const w = image.width / 2,
    h = image.height / 2

  for (let variant = 1; variant <= 3; variant++) {
    brush.globalCompositeOperation = 'source-over'
    brush.clearRect(0, 0, 250, 250)
    const arms = gum ? 10 : 11
    const twigs = new Path2D()
    const tips = new Path2D()
    // Leave windows right through the middle of the tuft. Short sprays
    // fork away from each crooked stem in alternating pairs.
    for (let i = 0; i < arms; i++) {
      brush.beginPath()
      const a = (TAU * (i + rand() * 0.91)) / arms
      const reach = 69 + 30 * rand()
      const dx = Math.cos(a),
        dy = Math.sin(a)
      const bend = 41 * (rand() - 0.5)
      const point = (t: number, side: number): XY => {
        const s = bend * t * t + side
        return [
          125 + dx * t * reach - dy * s,
          125 + (dy * t * reach + dx * s) * (pine ? 0.9 : 0.95) + (gum ? 14 * t * t - 8 : 0),
        ]
      }
      twigs.moveTo(...point(0, 0))
      twigs.quadraticCurveTo(...point(0.5, -bend * 0.25), ...point(0.87, 0))
      brush.fillStyle = `rgba(0,0,0,${0.75 + 0.25 * rand()})`
      for (let j = 0; j < 5; j++) {
        const t = (j + 1.53 + 0.25 * rand()) / 5.8
        const [x, y] = point(t, (j % 2 ? -1 : 1) * (7 + 9 * rand()))
        twigs.moveTo(...point(t - 0.15, 0))
        twigs.lineTo(x, y)
        const r = 13 + 5 * rand() - (j === 0 ? 3 : 0)
        const skew = gum ? 1.21 : pine ? 0.75 : 0.94
        brush.moveTo(x + r * 0.62, y)
        brush.ellipse(x, y, r * 0.62, r * skew * 0.62, 0, 0, TAU)
        for (let k = 0; k < 15; k++) {
          const angle = k * 2.4 + a
          const radius = r * (0.52 + 0.65 * rand())
          const u = x + Math.cos(angle) * radius
          const v = y + Math.sin(angle) * radius * skew
          const size = (pine ? 3.4 : 3.1) + 3 * rand()
          const tilt = gum ? 1.52 + rand() * 0.76 : angle + rand()
          const width = size * (gum ? 0.23 : pine ? 0.37 : 0.51)
          brush.moveTo(u, v)
          brush.ellipse(u, v, size, width, tilt, 0, TAU)
          if (v < y && k % 3 === 0) {
            tips.moveTo(u, v)
            tips.ellipse(u, v, size, width * 0.62, tilt, 0, TAU)
          }
        }
      }
      brush.fill()
    }
    // Crops of the leafy parts keep the scale of individual leaves
    // consistent without stamping a miniature trunk on each bough.
    brush.globalCompositeOperation = 'source-in'
    const sx = pine ? [0, 1.16, 1.27, 1.04][variant] : [0, 0.03, 0.26, 0.13][variant]
    const sy = pine ? [0, 0.16, 0.4, 0.34][variant] : variant === 2 ? 0.24 : 0.04
    brush.drawImage(image, sx * w, sy * h, (pine ? 0.55 : 0.69) * w, (pine ? 0.31 : 0.7) * h, 0, 0, 250, 250)
    brush.globalCompositeOperation = 'source-atop'
    brush.fillStyle = gum ? 'rgba(191,205,177,0.29)' : 'rgba(207,205,139,0.23)'
    brush.fill(tips)
    if (kind === 'orange') flowers(brush, [0, 0, 250, 250], variant)
    brush.globalCompositeOperation = 'destination-over'
    brush.strokeStyle = gum ? '#7e755d' : '#52472e'
    brush.lineWidth = 1.5
    brush.stroke(twigs)
    distantBoughs(ctx, kind, patch, variant)
    // Give transparent texels a leaf colour to keep dark fringes out of
    // filtered edges. The varying density lets grazing sprays thin gradually.
    brush.fillStyle = 'rgba(86,105,65,0.06)'
    brush.fillRect(0, 0, 250, 250)
    ctx.globalAlpha = 0.49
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
