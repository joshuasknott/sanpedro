import { distance, mix } from '../math.ts'
import { finish, type Work } from './finishes.ts'
import type { Gate, Palette } from './layout.ts'
import type { Section } from './hedge.ts'
import type { V } from '../world/batch.ts'

// Short street elevations on both arms of the Calle 9A golf crossing.
// Keep the existing drive widths, recesses, court depths and boundary lines.
export type Crossing = 'fairway' | 'court' | 'slats' | 'bend'

export function dressCrossing(key: number, style: Palette, g?: Gate) {
  switch (key) {
    case 61743:
      Object.assign(style, {
        crossing: 'fairway',
        height: 1.36,
        wall: 0xeee9db,
        plinth: 0xbea88c,
        cap: 0xe4d6be,
        leaf: 0x83634a,
        profile: finish.timber,
        drive: 0xc9b699,
      })
      if (g) g.height = 1.73
      break
    case 52741:
      Object.assign(style, {
        crossing: 'court',
        height: 0.64,
        wall: 0xfffbef,
        cap: 0xc08a58,
        leaf: 0x3c342d,
        profile: finish.iron,
        drive: 0xb59279,
      })
      if (g) g.height = 1.69
      break
    case 25868:
      Object.assign(style, {
        crossing: 'slats',
        height: 1.47,
        wall: 0xfffef9,
        cap: 0xf2f1e9,
        leaf: 0xfaf9f1,
        profile: finish.louvre,
        drive: 0xc4bdb0,
      })
      if (g) g.height = 1.54
      break
    case 12594:
      Object.assign(style, {
        crossing: 'bend',
        height: 1.56,
        wall: 0xfffbf1,
        cap: 0xf5efe1,
        leaf: 0x513929,
        profile: finish.timber,
      })
      break
    default:
      return
  }
  style.hedge = 0
  style.base = style.crossing === 'fairway' ? 'render' : 'flush'
  style.tiled = style.lamps = style.stone = false
  if (g) g.crown = 0
}

// Centreline half a metre inside the garden edge. The first surveyed
// point lies in the road, so stop at the existing pier behind the bins.
export const fairway = [
  { x: -1486.58, z: 1908.31 },
  { x: -1498.14, z: 1899.8 },
  { x: -1503.87, z: 1911.02 },
]

type Local = (u: number, h: number, d: number) => V
function block(m: Work, p: Local) {
  const [x, , z] = p(0, 0, 0),
    [xx, , zz] = p(1, 0, 0)
  return (u: number, h: number, d: number, w: number, high: number, depth: number, tint: number) =>
    m.box(...p(u, h, d), w, high, depth, tint, xx - x, zz - z, true)
}

// White sliding screen. Actual open slots show the garden in oblique
// views. Only the near layer needs returns on the edges of each blade.
function blades(m: Work, p: Local, half: number, h: number, fine: boolean) {
  const count = Math.round(half * 20),
    step = (2 * half) / count
  for (let i = 0; i < count; i++) {
    const a = i * step - half + 0.008,
      b = a + step - 0.016
    if (fine) {
      for (const u of [a, b])
        m.quad(p(u, 0.105, -0.015), p(u, 0.105, 0.032), p(u, h - 0.04, 0.032), p(u, h - 0.04, -0.015), 0xc4c3bb)
    } else {
      m.quad(p(a, 0.105, 0.032), p(b, 0.105, 0.032), p(b, h - 0.04, 0.032), p(a, h - 0.04, 0.032), 0xfaf9f1)
    }
  }
  if (!fine) {
    const box = block(m, p)
    for (const y of [0.088, h - 0.033]) box(0, y, 0, 2 * half, 0.077, 0.094, 0xf3f1e8)
  }
}

export function crossingGate(m: Work, g: Gate, style: Palette, p: Local, fine: boolean) {
  const box = block(m, p),
    h = g.height,
    half = g.half - g.post / 2
  const slats = style.crossing === 'slats',
    court = style.crossing === 'court'
  const iron = 0x383733
  for (const sign of [-1, 1]) {
    const u = g.half * sign
    if (!fine) {
      box(u, h / 2 - 0.03, 0, g.post, h + 0.28, g.post, style.wall)
      if (!slats) box(u, h + 0.13, 0, g.post + 0.058, 0.044, g.post + 0.058, style.cap)
    } else if (sign === -1) {
      const d = g.post / 2
      box(u, 1.32, d + 0.017, 0.105, 0.136, 0.049, iron)
      m.quad(
        p(u - 0.038, 1.27, d + 0.046),
        p(u + 0.038, 1.27, d + 0.046),
        p(u + 0.038, 1.37, d + 0.046),
        p(u - 0.038, 1.37, d + 0.046),
        0xbfb5a2,
      )
      box(u, 1.29, d + 0.055, 0.038, 0.024, 0.021, iron)
    }
  }
  if (slats) return blades(m, p, half, h, fine)
  const top = court ? h - 0.27 : h
  if (!fine) {
    m.face(
      p(-half, 0.055, 0),
      p(half, 0.055, 0),
      p(half, top, 0),
      p(-half, top, 0),
      style.leaf,
      finish.timber,
      1.75,
      0,
      0.63,
    )
    if (court)
      m.course(p(-half, top, 0), p(half, top, 0), p(half, h, 0), p(-half, h, 0), iron, finish.iron, 1.5, 0, 95, 30)
    return
  }
  box(0, top - 0.026, 0, half * 2, 0.072, 0.087, court ? iron : style.leaf)
  box(0, h / 2 + 0.027, 0, 0.089, h - 0.05, 0.079, iron)
  for (const sign of [-1, 1]) {
    box(sign * (half - 0.041), h / 2 + 0.024, 0, 0.081, h - 0.047, 0.085, iron)
    for (const y of [0.28, h - 0.47]) {
      box(sign * (half - 0.19), y, 0.018, 0.38, 0.046, 0.043, iron)
    }
    box(sign * 0.115, 1.04, 0.022, 0.076, 0.147, 0.055, iron)
    box(sign * 0.115, 1.06, 0.075, 0.057, 0.057, 0.064, 0xac926b)
  }
}

function frame(a: Section, b: Section) {
  const half = distance(a, b) / 2
  const dx = (b.x - a.x) / (2 * half),
    dz = (b.z - a.z) / (2 * half)
  const p: Local = (u, h, d) => [
    a.x + (half + u) * dx - d * dz,
    mix(a.y, b.y, (half + u) / (2 * half)) + h,
    a.z + (half + u) * dz + d * dx,
  ]
  return { half, p }
}

export function sideScreen(m: Work, a: Section, b: Section, fine: boolean) {
  const { p, half } = frame(a, b)
  blades(m, p, half - 0.19, 1.54, fine)
  if (fine) {
    const box = block(m, p)
    box(0.402, 1.02, 0.058, 0.048, 0.208, 0.073, 0xbcbcb6)
    box(0, 0.025, 0.013, 1.08, 0.075, 0.348, 0xe4d8c3)
  }
}

// The existing middle chord of the bend contains a closed pedestrian
// doorway. Its jambs and rising coping stay on the original barrier.
export function bendDoor(m: Work, a: Section, b: Section, style: Palette, fine: boolean) {
  const { half, p } = frame(a, b)
  const box = block(m, p)
  const iron = 0x332e29
  const gate = 0.692
  if (!fine) {
    m.face(
      p(-gate, -0.063, 0),
      p(gate, -0.063, 0),
      p(gate, 2.22, 0),
      p(-gate, 2.22, 0),
      style.leaf,
      finish.timber,
      0.875,
      0,
      0.68,
    )
  } else {
    box(0, 1.09, 0.016, 0.049, 2.23, 0.051, iron)
    for (const y of [0.13, 1.08, 2.2]) box(0, y, 0, gate * 2, 0.083, 0.091, 0x473329)
    m.course(
      p(-gate, 2.225, 0),
      p(gate, 2.225, 0),
      p(gate, 2.386, 0),
      p(-gate, 2.386, 0),
      iron,
      finish.iron,
      0.75,
      0,
      101,
      24,
    )
  }
  for (const sign of [-1, 1]) {
    const u = sign * 0.844
    if (!fine) {
      box(u, 0.936, 0, 0.326, 2.29, 0.398, style.wall)
    } else {
      for (const s of [-1, 1]) box(u + s * 0.112, 2.207, 0, 0.102, 0.26, 0.398, style.wall)
      box(u, 2.37, 0, 0.394, 0.096, 0.453, style.cap)
      m.tile(
        p(u - 0.058, 0.085, 0.205),
        p(u - 0.058, 1.934, 0.205),
        p(u + 0.058, 1.934, 0.205),
        p(u + 0.058, 0.085, 0.205),
        2,
      )
      box(sign * 0.107, 1.08, 0.062, 0.046, 0.166, 0.049, iron)
      if (sign < 0) {
        box(-1.34, 1.13, 0.173, 0.211, 0.268, 0.079, iron)
        box(-1.34, 1.239, 0.222, 0.23, 0.034, 0.056, 0x574736)
        box(-1.34, 1.094, 0.217, 0.121, 0.017, 0.021, 0xb99866)
      } else {
        box(u, 1.382, 0.217, 0.098, 0.155, 0.039, iron)
        box(u, 1.355, 0.24, 0.042, 0.028, 0.023, 0xb3986b)
      }
    }
    // Ease down to the straight coping and match the neighbouring mitre.
    const end = sign < 0 ? a : b
    function shoulder(i: number, h: number, d: number): V {
      const t = i / 6
      const y = style.height + 0.205 * (1 + Math.cos(t * Math.PI)) + h
      if (i === 6) return [end.x + end.nx * d, end.y + y, end.z + end.nz * d]
      return p(sign * mix(0.98, half, t), y, d)
    }
    for (let i = 0; i < 6; i++) {
      const edge = (h: number, d: number) => shoulder(i, h, d)
      const next = (h: number, d: number) => shoulder(i + 1, h, d)
      if (fine) {
        m.quad(edge(-0.036, 0.18), next(-0.036, 0.18), next(0.048, 0.18), edge(0.048, 0.18), style.cap)
        m.quad(edge(0.048, 0.18), next(0.048, 0.18), next(0.048, -0.18), edge(0.048, -0.18), style.cap)
      } else {
        for (const d of [0.145, -0.145]) {
          const l = edge(0, d),
            r = next(0, d)
          const foot = (v: V): V => [v[0], a.y - 0.24, v[2]]
          m.face(foot(l), foot(r), r, l, style.wall, finish.lime, 0.04, i * 0.04, 0.65)
        }
        m.quad(edge(0, 0.145), next(0, 0.145), next(0, -0.145), edge(0, -0.145), style.cap)
      }
    }
  }
}
