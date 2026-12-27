import { bar, frame, tri, type Frame, type Site, type P } from '../heritage/site.ts'
import { random, TAU } from '../math.ts'
import { Batch, type V } from '../world/batch.ts'
import type { GardenVisit, Gate } from './visit.ts'
import { sconce } from './house.ts'

const white = 0xf3eee5,
  iron = 0x302f2a
function pier(site: Site, x: number, z: number, base: number, h: number, w = 0.385) {
  const top = base + h
  const foot = Math.min(base - 0.16, site.ground(x, z) - 0.15)
  site.lime.box(x, (foot + top) / 2, z, w, top - foot, w, white)
  site.main.box(x, top - 0.114, z, w + 0.034, 0.048, w + 0.034, 0xdbd3c2)
  site.main.box(x, top - 0.021, z, w + 0.094, 0.074, w + 0.094, 0xf8f4e8)
  const r = w * 0.617
  const corners: V[] = [
    [x - r, top, z - r],
    [x + r, top, z - r],
    [x + r, top, z + r],
    [x - r, top, z + r],
  ]
  for (let i = 0; i < 4; i++) tri(site.main, corners[i], corners[(i + 1) % 4], [x, top + w * 0.47, z], 0xe7e2d4)
  site.solid(x, z, w * 0.55)
}

function fanIron(site: Site, p: Frame, lo: number, hi: number, y: number) {
  const n = Math.round((hi - lo) / 0.143)
  for (const h of [0.105, 0.485]) bar(site.main, p(lo, y + h, 0), p(hi, y + h, 0), 0.031, iron)
  for (let i = 0; i < n; i++) {
    const u = lo + ((i + 0.5) * (hi - lo)) / n
    bar(site.fine, p(u, y, 0), p(u, y + 0.566, 0), 0.018, iron)
    const b = p(u, y + 0.545, 0),
      t = p(u, y + 0.667, 0)
    for (const side of [-1, 1]) {
      const a = p(u + side * 0.035, y + 0.58, 0)
      tri(site.fine, b, a, t, 0x383734)
    }
    if (i % 3 === 1) bar(site.fine, p(u - 0.033, y + 0.53, 0), p(u + 0.033, y + 0.53, 0), 0.034, 0x4f4b40)
  }
}

// Approach wall and the slotted white returns facing the second street.
// Keep each cap level. Small changes in height are hidden inside the piers.
function wall(site: Site, start: P, end: P, kind: 'east' | 'west' | 'side') {
  const [x, z] = start,
    [a, b] = end
  const bearing = Math.atan2(b - z, a - x)
  const p = frame(x, z, bearing)
  const at = (u: number) => {
    const [x, , z] = p(u, 0, 0)
    return site.ground(x, z)
  }
  const len = Math.hypot(a - x, b - z)
  site.barrier(start, end, 0.136)
  const n = Math.max(1, Math.round(len / (kind === 'west' ? 5.6 : 4.06)))
  const width = len / n
  const m = site.lime
  for (let i = 0; i < n; i++) {
    const lo = i * width,
      hi = lo + width
    const foot = Math.min(at(lo), at(hi)) - 0.4
    const top = Math.max(at(lo), at(hi)) + (kind === 'east' ? 1.66 : kind === 'west' ? 2.24 : 2.06)
    const point = (u: number, h: number, d: number) => p(lo + u, h, d)
    const box = (u: number, w: number, h: number, upper: number, t: number, c: number) => {
      const [x, , z] = point(u, (h + upper) * 0.5, 0)
      m.box(x, (h + upper) * 0.5, z, w, upper - h, t, c, Math.cos(bearing), Math.sin(bearing))
    }
    if (kind === 'west' && width > 2.7) {
      const holes = 5,
        gap = 0.147
      const span = width * 0.59
      const post = (span - gap * holes) / (holes - 1)
      box(width / 2, width, foot, top - 1.06, 0.251, white)
      box(width / 2, width, top - 0.18, top, 0.251, white)
      for (const u of [(width - span) * 0.25, width - (width - span) * 0.25])
        box(u, (width - span) * 0.5, top - 1.06, top - 0.18, 0.251, white)
      for (let j = 0; j < holes - 1; j++)
        box((width - span) * 0.5 + gap + post / 2 + j * (gap + post), post, top - 1.06, top - 0.18, 0.251, white)
    } else box(width / 2, width, foot, top, 0.256, white)
    box(width / 2, width, top, top + 0.062, 0.302, 0xddd5c4)
    const [cx, , cz] = point(width, 0, 0)
    if (i < n - 1) pier(site, cx, cz, top, kind === 'east' ? 0.652 : 0.17)
    if (kind === 'east' && width > 0.8) fanIron(site, p, lo + 0.164, hi - 0.164, top + 0.061)
  }
}

function trailing(site: Site, p: Frame, span: number, y: number, face: number) {
  const r = random(13379)
  const foliage = [0x3f622f, 0x78943c, 0x698232, 0x577232, 0x334b25]
  for (let i = 0; i < 9; i++) {
    const u = (span * (i + 0.36 + r() * 0.3)) / 9
    const height = 0.43 + r() * 0.46
    for (let j = 0; j < 5; j++) {
      let last = p(u, y + 0.071, face - 0.08)
      const length = height * (0.55 + r() * 0.53)
      const drift = 0.3 * r() - 0.15
      for (let k = 0; k <= 9; k++) {
        const t = k / 9,
          angle = r() * TAU
        const w = (0.045 + r() * 0.031) * (1.06 - 0.58 * t)
        const d = face + 0.066 * Math.sin(t * 3.14) + 0.06 * r()
        const lx = u + drift * t + 0.085 * (r() - 0.5),
          h = y + 0.065 - t * length
        const pt = p(lx, h, d)
        bar(site.fine, last, pt, 0.009, 0x51472b)
        const c = foliage[Math.floor(r() * foliage.length)]
        const leaf = p(lx + Math.cos(angle) * 1.27 * w, h - w * 1.44, d + 0.067)
        site.main.quad(pt, p(lx - w, h - 0.44 * w, d + 0.02), leaf, p(lx + w, h - 0.59 * w, d + 0.044), c)
        last = pt
      }
    }
  }
}

function portal(site: Site, g: Gate, east: boolean) {
  const { length: w, dx, dz } = g
  const sign = east ? 1 : -1
  const point: Frame = (u, y, d) => {
    const a = g.point(u, sign * d)
    return [a.x, y, a.z]
  }
  const ground = (u: number) => {
    const a = g.point(u)
    return site.ground(a.x, a.z)
  }
  const y = Math.max(ground(0), ground(w))
  const top = y + (east ? 2.52 : 2.23)
  const moving = new Batch()
  const body = (
    batch: Batch,
    u: number,
    h: number,
    d: number,
    width: number,
    height: number,
    thickness: number,
    c: number,
  ) => {
    const [x, , z] = point(u, h, d)
    batch.box(x, h, z, width, height, thickness, c, dx, dz, true)
  }
  const base = Math.min(ground(0), ground(w)) - 0.065
  const h = top - base
  const bronze = east ? 0x625044 : 0x706254
  body(moving, w / 2, base + h / 2, 0, w + 0.04, h, 0.085, 0x302c27)
  for (let i = 0; i < 5; i++) {
    const color = [bronze, east ? 0x665347 : 0x746758, bronze, east ? 0x69564a : 0x726659, bronze][i]
    body(moving, w / 2, base + ((i + 0.5) * h) / 5, 0.006, w + 0.016, h / 5 - 0.019, 0.107, color)
    body(moving, w / 2, base + ((i + 1) * h) / 5 - 0.013, 0.062, w, 0.009, 0.008, 0x8e7967)
  }
  body(moving, 0.434, y + 1.22, 0.066, 0.388, 0.112, 0.037, 0xb29768)
  body(moving, 0.434, y + 1.22, 0.087, 0.301, 0.021, 0.008, 0x4e4132)
  for (const u of [0.93, w - 1.32]) body(moving, u, base + h / 2, 0.059, 0.012, h, 0.009, 0x42382c)
  for (const u of [-0.2, w + 0.2]) {
    const a = g.point(u, sign * 0.345)
    site.lime.box(a.x, y + 1.034, a.z, 0.41, 3.07, 0.55, white, dx, dz)
    const b = g.point(u, -sign * 0.634)
    site.lime.box(b.x, y + 1.1, b.z, 0.41, 3.2, 0.95, white, dx, dz)
    site.barrier([a.x, a.z], [b.x, b.z], 0.217)
    if (east) sconce(site, (a, h, d) => point(a, h, 0.62 + d), u, y + 1.63, 0.208)
  }
  if (east) {
    body(site.lime, w / 2, top + 0.34, -0.245, w + 0.92, 0.716, 1.78, white)
    body(site.main, w / 2, top + 0.704, -0.245, w + 0.96, 0.059, 1.825, 0xc7bdaa)
    body(site.main, w / 2, top - 0.029, -0.255, w - 0.07, 0.052, 1.709, 0xdcd4c3)
    for (const side of [1, -1]) {
      const face = side === 1 ? 0.667 : 1.145
      const p: Frame = (u, h, d) => point(u, h, side * d)
      trailing(site, p, w, top + 0.686, face)
    }
    for (const u of [1.34, 3.34, 5.34]) body(site.fine, u, top - 0.064, 0.3, 0.189, 0.018, 0.099, 0xffe8ae)
  } else {
    body(site.lime, w / 2, top + 0.136, -0.24, w + 0.908, 0.365, 1.82, white)
    body(site.main, w / 2, top + 0.316, -0.24, w + 0.99, 0.068, 1.89, 0xdbd6c8)
  }
  return moving
}

export function frontage(site: Site, visit: GardenVisit) {
  const a = portal(site, visit.east, true),
    b = portal(site, visit.west, false)
  const first: P = [3.23, -10.08],
    last: P = [3.65, 31.15]
  const rearStart: P = [-39.39, -10.87],
    rearEnd: P = [-44.12, 31.45]
  wall(site, first, [3.24, -9.47], 'east')
  wall(site, [3.31, -2.18], last, 'east')
  wall(site, rearStart, [-39.52, -9.82], 'west')
  wall(site, [-40.16, -4.13], rearEnd, 'west')
  wall(site, [-21.96, -10.64], rearStart, 'side')
  wall(site, [-16.19, 31.42], rearEnd, 'side')
  for (const [x, z] of [
    [3.31, -1.92],
    [3.24, -9.76],
    [-40.18, -3.99],
  ])
    pier(site, x, z, site.ground(x, z), 2.35, 0.43)
  return [a, b]
}
