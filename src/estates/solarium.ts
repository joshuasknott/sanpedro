import { bar } from '../heritage/site.ts'
import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { calle7c } from './aerial-pools.ts'
import { finish, type Work } from './finishes.ts'
import type { Solid } from './layout.ts'
import type { Pool } from './pools.ts'

// Calle 7C, IGN PNOA MA, July 2025, CC BY 4.0 scne.es. Measure southeast
// along the two outside mitres of the 85 cm coping. Positive d faces the
// villa. Bed returns, shaded seating and materials under the trees inferred.
const x0 = -1005.897852,
  z0 = 1034.668229
const dx = -992.928986 - x0,
  dz = 1048.833039 - z0
const length = Math.hypot(dx, dz),
  ux = dx / length,
  uz = dz / length
const point = (u: number, d: number, y: number): V => [x0 + u * ux + d * uz, y, z0 + u * uz - d * ux]
const bay = length / 16
const lip = 0.015
const depth = (i: number) => (i === 3 || i === 14 ? 1.9 : 2.8)

// Follow the two planting recesses with the same corners as the paving.
export const solariumRing: number[] = [x0, z0, x0 + dx, z0 + dz]
for (let i = 16; i >= 0; i--) {
  const before = i < 16 ? depth(i) : 0,
    after = i > 0 ? depth(i - 1) : 0
  if (before === after) continue
  for (const d of [before, after]) {
    if (!d) continue
    const [x, , z] = point(i * bay, d, 0)
    solariumRing.push(x, z)
  }
}

function floor(streets: Streets, u: number, d: number) {
  const [x, , z] = point(u, d, 0)
  return streets.surface(x, z)
}

function paving(streets: Streets, m: Work) {
  // The skirt grows from 17 to 72 cm above grade. Lay the tiles at its
  // foot, following the walker surface all the way down to the south lawn.
  const top = (u: number, d: number) => point(u, d, floor(streets, u, d) + lip)
  const edge = (a: V, b: V) => {
    const lower = ([x, y, z]: V): V => [x, y - 0.052, z]
    m.quad(a, b, lower(b), lower(a), 0xb4a086)
  }
  const rows = [0, 0.1, 0.4, 1.6, 1.9, 2.5, 2.8]
  for (let i = 0; i < 16; i++) {
    const a = bay * i,
      b = bay * (i + 1)
    const end = depth(i)
    const left = i ? depth(i - 1) : 0,
      right = i === 15 ? 0 : depth(i + 1)
    for (let j = 1; j < rows.length && rows[j] <= end; j++) {
      const low = rows[j - 1],
        high = rows[j]
      const p = top(a, low),
        q = top(b, low),
        r = top(b, high),
        s = top(a, high)
      if (j === 1) {
        // Narrow linear drain alongside the pool plinth.
        m.course(p, q, r, s, 0x948777, finish.louvre, 0.5, 0, 18, 27, 0.56)
      } else {
        // Two 60 x 30 cm flags per bay. Keep the half-bond and scale
        // continuous across bays, with a cut border returning at each bed.
        const trim = high === end || j === 2
        const course = Math.round((low - 0.1) / 0.3)
        m.course(
          p,
          q,
          r,
          s,
          trim ? 0xe7d8bb : 0xf4ecda,
          finish.pavers,
          0.25,
          i / 4,
          16 + (course % 6) * 16,
          Math.round((high - low) / 0.3) * 16,
          j === 2 ? 0.82 : 1,
        )
      }
      if (high === end) edge(r, s)
      if (low >= left) edge(s, p)
      if (low >= right) edge(q, r)
    }
  }
}

// The matching pair beyond the southeast coping is on the grass. Each
// adjustable back rises towards the signed end of the long axis.
const loungers = [
  { u: 10.62, d: 1.93, sign: 1, pitch: 0.65, lawn: false, towel: true },
  { u: 14.24, d: 1.88, sign: -1, pitch: 0.49, lawn: false, towel: false },
  { u: 21.23, d: -2.92, sign: 1, pitch: 0.23, lawn: true, towel: false },
  { u: 21.47, d: -1.65, sign: 1, pitch: 0.42, lawn: true, towel: true },
]
const shade = { u: 12.43, d: 1.88 }
const pot = { u: 6.99, d: 1.93 }
function disc(u: number, d: number, r: number): Solid {
  const [x, , z] = point(u, d, 0)
  return { x, z, r }
}

export const solariumSolids: Solid[] = [
  disc(shade.u, shade.d, 0.38),
  disc(pot.u, pot.d, 0.35),
  ...loungers.flatMap(({ u, d }) => [-0.63, 0, 0.63].map((s) => disc(u + s, d, 0.385))),
]

function chaise(streets: Streets, m: Work, bed: (typeof loungers)[number], fine: boolean) {
  const { u, d, sign, pitch, lawn, towel } = bed
  const ground = (s: number, t: number) => floor(streets, u + sign * s, d + sign * t) + (lawn ? 0 : lip)
  const y = ground(0, 0)
  const at = (s: number, t: number, h: number) => point(u + sign * s, d + sign * t, y + h)
  lounger(m, fine, u, pitch, lawn, towel, at, (s, t) => ground(s, t) - y)
}

export function lounger(
  m: Work,
  fine: boolean,
  u: number,
  pitch: number,
  lawn: boolean,
  towel: boolean,
  at: (s: number, t: number, h: number) => V,
  foot: (s: number, t: number) => number,
) {
  const teak = 0x9e704c,
    linen = lawn ? 0xf5efe1 : 0xe8deca
  const cs = Math.cos(pitch),
    sn = Math.sin(pitch)
  // Tangent and normal coordinates along the raised half of the mattress.
  const back = (s: number, t: number, h: number) => at(0.25 + cs * s - sn * h, t, 0.3 + sn * s + cs * h)
  if (!fine) {
    for (const t of [-0.32, 0.32]) {
      // Scribe each foot separately on the falling lawn.
      for (const s of [-0.81, 0.81]) bar(m, at(s, t, foot(s, t) - 0.008), at(s, t, 0.228), 0.061, 0x82563a)
      bar(m, at(0.82, t, 0.273), back(0.54, t, 0), 0.034, 0x705744)
    }
    const corner = (i: number, h: number) => at(i === 0 || i === 3 ? -1 : 1, i < 2 ? -0.37 : 0.37, h)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      m.quad(corner(i, 0.22), corner(j, 0.22), corner(j, 0.3), corner(i, 0.3), teak)
    }
    m.quad(corner(3, 0.22), corner(2, 0.22), corner(1, 0.22), corner(0, 0.22), 0x76503a)
    m.course(corner(0, 0.3), corner(1, 0.3), corner(2, 0.3), corner(3, 0.3), 0xbc895b, finish.timber, 1, 0, 9, 106)
    // Rolled linen edges keep the bright top separate from the welt.
    function pad(p: typeof at, length: number, underside = false) {
      const cross = [
        [-0.341, 0],
        [-0.341, 0.078],
        [-0.314, 0.102],
        [0.314, 0.102],
        [0.341, 0.078],
        [0.341, 0],
      ]
      const faces = underside ? cross.length : cross.length - 1
      for (let i = 0; i < faces; i++) {
        const [a, h] = cross[i],
          [b, k] = cross[(i + 1) % cross.length]
        m.course(
          p(0, a, h),
          p(length, a, h),
          p(length, b, k),
          p(0, b, k),
          i === 0 || i === 4 ? 0xcac1ad : linen,
          finish.lime,
          length / 1.4,
          u,
          36,
          58,
        )
      }
      for (const s of [0, length]) {
        m.quad(p(s, -0.341, 0), p(s, 0.341, 0), p(s, 0.341, 0.078), p(s, -0.341, 0.078), linen)
        m.quad(p(s, -0.341, 0.078), p(s, 0.341, 0.078), p(s, 0.314, 0.102), p(s, -0.314, 0.102), linen)
      }
    }
    pad((s, t, h) => at(s - 0.97, t, 0.3 + h), 1.138)
    pad(back, 0.74, true)
    return
  }
  // A small upholstered headrest, folded around the back rail.
  const cushion = towel ? 0xe1d8c1 : 0xabc0b6
  for (const [a, b, h, k] of [
    [0.51, 0.54, 0.098, 0.155],
    [0.54, 0.71, 0.155, 0.155],
    [0.71, 0.739, 0.155, 0.098],
  ]) {
    m.quad(back(a, -0.246, h), back(b, -0.246, k), back(b, 0.246, k), back(a, 0.246, h), cushion)
  }
  for (const t of [-0.246, 0.246])
    m.quad(back(0.51, t, 0.098), back(0.54, t, 0.155), back(0.71, t, 0.155), back(0.739, t, 0.098), cushion)
  if (!towel) return
  // A striped towel draped over the foot, with its short end hanging
  // towards the path. Carry the two bleached stripes around the fold.
  const folds = [
    [0.26, 0.41],
    [-0.326, 0.41],
    [-0.377, 0.365],
    [-0.387, 0.183],
  ]
  const stripes = [-0.852, -0.804, -0.777, -0.737, -0.715, -0.346]
  for (let i = 1; i < stripes.length; i++) {
    const l = stripes[i - 1],
      r = stripes[i]
    for (let j = 1; j < folds.length; j++) {
      const [a, h] = folds[j - 1],
        [b, k] = folds[j]
      m.quad(at(l, a, h), at(r, a, h), at(r, b, k), at(l, b, k), i % 2 ? 0x387e86 : 0xefeadd)
    }
  }
}

function parasol(streets: Streets, m: Work, fine: boolean) {
  const { u, d } = shade
  const y = floor(streets, u, d) + lip
  const [x, , z] = point(u, d, y)
  const rim = (i: number, span: number, h: number) => {
    const angle = (i * Math.PI) / 8
    const r = span * (i % 2 ? 0.913 : 1)
    return point(u + r * Math.cos(angle), d + r * Math.sin(angle), y + h - (i % 2 ? span * 0.043 : 0))
  }
  if (!fine) {
    // Central pole passes through a low circular table.
    m.cylinder(x, y - 0.02, z, 0.215, 0.143, 0.46, 10, 0xb5a891, false)
    m.cylinder(x, y + 0.44, z, 0.36, 0.378, 0.054, 12, 0xc1966b)
    m.cylinder(x, y + 0.493, z, 0.042, 0.034, 2.505, 8, 0x8b6749, false)
  }
  for (let i = 0; i < 16; i++) {
    const j = i + 1
    if (fine) {
      if (i % 2) continue
      bar(m, rim(i, 0.02, 2.905), rim(i, 1.3, 2.36), 0.026, 0xc1b39e)
      bar(m, rim(i, 0.02, 2.37), rim(i, 0.6, 2.658), 0.022, 0x896a4f)
    } else {
      // Eight slate canvas panels sag between the wooden ribs. A light
      // binding runs around the scallops below the vented crown.
      const cloth = i % 2 ? 0x536770 : 0x5e7279
      m.course(
        rim(i, 0.092, 2.89),
        rim(i, 1.31, 2.37),
        rim(j, 1.31, 2.37),
        rim(j, 0.092, 2.89),
        cloth,
        finish.lime,
        1,
        0,
        30,
        76,
      )
      m.quad(rim(i, 1.31, 2.37), rim(j, 1.31, 2.37), rim(j, 1.31, 2.318), rim(i, 1.31, 2.318), 0x445760)
      m.quad(rim(i, 1.31, 2.318), rim(j, 1.31, 2.318), rim(j, 1.31, 2.3), rim(i, 1.31, 2.3), 0xf3e9cf)
    }
  }
  if (fine) {
    m.cylinder(x, y + 2.34, z, 0.063, 0.069, 0.07, 8, 0x644b3a)
    m.cylinder(x, y + 3, z, 0.05, 0.029, 0.073, 8, 0x8b6749)
  } else m.cylinder(x, y + 2.857, z, 0.268, 0.058, 0.144, 8, 0x748589)
}

function planter(streets: Streets, m: Work, fine: boolean) {
  const { u, d } = pot
  const y = floor(streets, u, d) + lip
  const [x, , z] = point(u, d, y)
  if (!fine) {
    m.cylinder(x, y - 0.013, z, 0.212, 0.298, 0.46, 10, 0xb36646, false)
    m.cylinder(x, y + 0.447, z, 0.317, 0.324, 0.071, 10, 0xcf8760, false)
    m.cylinder(x, y + 0.518, z, 0.324, 0.288, 0.004, 10, 0x734734)
  }
  // Two whorls of folded agave leaves.
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + (fine ? 1.2 : 0)
    const leaf = (r: number, t: number, h: number) =>
      point(u + r * Math.cos(a) - t * Math.sin(a), d + r * Math.sin(a) + t * Math.cos(a), y + 0.52 + h)
    const s = fine ? 0.65 : 1
    const root = leaf(0, 0, 0),
      fold = leaf(0.235 * s, 0, 0.22),
      tip = leaf(s * (0.38 + 0.013 * i), 0, (fine ? 0.55 : 0.31) - 0.023 * i)
    for (const side of [-1, 1])
      m.quad(fold, root, leaf(0.22 * s, side * 0.068, 0.183), tip, side > 0 ? 0x779166 : 0x597b66)
  }
}

export function solarium(streets: Streets, pool: Pool, work: Work, fine: boolean) {
  if (pool.ring[0].x !== calle7c.p[0] || pool.ring[0].z !== calle7c.p[1]) return
  if (!fine) paving(streets, work)
  for (const bed of loungers) chaise(streets, work, bed, fine)
  parasol(streets, work, fine)
  planter(streets, work, fine)
}
