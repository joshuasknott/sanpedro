import type { Model } from '../arcada/model.ts'
import { face, moulding } from '../villas/neighbours.ts'
import { at, walls, type Side } from '../villas/plan.ts'
import type { Batch, V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { lampUV } from '../world/windows.ts'
import plan from './triangulo.json' with { type: 'json' }

// Obra derivada de IGN PNOA MA (scne.es, CC BY 4.0), checked against
// the DGC INSPIRE parcel. The roof outlines, slatted shade and terrace
// follow the aerial. Heights, openings, screens and finishes are inferred.
const render = 0xfffdf8,
  limestone = 0xe4d8c2,
  aluminium = 0x313b3c,
  bronze = 0x625248
const oak = [0xb38457, 0xa5744d, 0xa77c54, 0xb7875e]

function mitre(prev: Side, s: Side, y: number, reach: number): V {
  const d = reach / (1 + s.ux * prev.ux + s.uz * prev.uz)
  return [s.x - d * (s.uz + prev.uz), y, s.z + d * (s.ux + prev.ux)]
}

// Mitre the projecting slab at the six unequal angles. The convex rings
// have clockwise winding in x,z. The first vertex fans out to a flat lid.
function slab(batch: Batch, sides: Side[], base: number, height: number, reach: number, tile: number) {
  const top = base + height
  const edge = sides.map((s, i) => mitre(sides[(i + sides.length - 1) % sides.length], s, base, reach))
  const drip = edge.map(([x, , z]): V => [x, base + 0.041, z])
  const cap = edge.map(([x, , z]): V => [x, top, z])
  for (const [i, s] of sides.entries()) {
    const j = (i + 1) % sides.length
    batch.quad(at(s, 0, base, 0), at(s, s.w, base, 0), edge[j], edge[i], 0xdad4c8, 1, 1, 0, 0, 0.68, 0.93)
    batch.quad(edge[i], edge[j], drip[j], drip[i], 0x9c978e)
    batch.quad(drip[i], drip[j], cap[j], cap[i], render, 1, 1, 0, 0, 0.91, 1)
  }
  const lid = cap.map((p) => batch.vertex(p, tile))
  for (let i = 2; i < lid.length; i++) batch.triangle(lid[0], lid[i - 1], lid[i])
}

// A hole cut all the way back to the joinery. The two jambs and soffit
// are in the main batch so even at distance they cast real shadows.
function recess(m: Model, s: Side, left: number, right: number, low: number, high: number, d: number) {
  const p = (u: number, y: number, out = 0) => at(s, u, y, out)
  const b = m.shell
  b.quad(p(left, low), p(left, low, d), p(left, high, d), p(left, high), render, 1, 1, 0, 0, 0.64, 0.87)
  b.quad(p(right, low, d), p(right, low), p(right, high), p(right, high, d), render, 1, 1, 0, 0, 0.64, 0.87)
  b.quad(p(left, low), p(right, low), p(right, low, d), p(left, low, d), limestone, 1, 1, 0, 0, 0.93, 0.68)
  b.quad(p(left, high, d), p(right, high, d), p(right, high), p(left, high), 0xd7d1c5, 1, 1, 0, 0, 0.48, 0.82)
  face(b, s, (left + right) / 2, low, d, right - left, high - low, aluminium, 0.91, 0.66)
}

function glazing(m: Model, s: Side, l: number, r: number, y: number, h: number, d: number, style: number) {
  m.glass.quad(
    at(s, l, y, d),
    at(s, r, y, d),
    at(s, r, y + h, d),
    at(s, l, y + h, d),
    0xffffff,
    1,
    1,
    0,
    16 * style,
  )
}

function entrance(m: Model, s: Side, y: number, d: number) {
  const u = s.w / 2
  for (const sign of [-1, 1]) {
    const x = u + sign * 1.01
    glazing(m, s, x - 0.275, x + 0.275, y + 0.065, 2.45, d + 0.018, 36)
  }
  // A pivot leaf set between two full-height sidelights. Vary the staves
  // just enough to catch the change of direction in the morning sun.
  moulding(m.shell, s, u, y + 1.29, d + 0.04, 1.32, 2.51, 0.1, 0x805a40)
  for (let i = 0; i < 12; i++)
    moulding(m.fine, s, u - 0.605 + 0.11 * i, y + 1.29, d + 0.093, 0.103, 2.49, 0.026, oak[i % 4])
  for (const h of [0.83, 1.77]) moulding(m.shell, s, u + 0.51, y + h, d + 0.139, 0.036, 0.036, 0.113, bronze)
  moulding(m.shell, s, u + 0.51, y + 1.3, d + 0.196, 0.041, 1.19, 0.045, 0xc1a577)
  moulding(m.shell, s, u, y + 2.664, 0.49, 3.43, 0.122, 1.13, aluminium)
  moulding(m.fine, s, u, y + 2.58, 0.515, 3.26, 0.052, 1.01, 0xb58c64)
  // The same warm emissive mask as the Arcada landings.
  for (const off of [-1.1, 0, 1.1]) {
    const light = (a: number, t: number) => at(s, u + off + a, y + 2.548, t)
    m.fine.quad(
      light(-0.165, 0.751),
      light(0.165, 0.751),
      light(0.165, 0.809),
      light(-0.165, 0.809),
      0xfff1db,
      0,
      0,
      lampUV,
      1.14,
    )
  }
  moulding(m.shell, s, u, y - 0.112, 0.125, 2.79, 0.27, 0.32, limestone)
}

// Distances along each surveyed face. A zero panel count denotes the
// timber entrance. Each glazed panel is a pair of sliders in the atlas.
type Bay = [left: number, right: number, sill: number, head: number, panels: number]
function facade(m: Model, s: Side, y: number, height: number, bays: Bay[], tint = render) {
  let start = 0
  const panel = (a: number, b: number, low: number, high: number) => {
    if (b <= a || high <= low) return
    if (tint === limestone) {
      // Continue the coursed plinth up the two entrance piers.
      m.shell.quad(
        at(s, a, y + low, 0),
        at(s, b, y + low, 0),
        at(s, b, y + high, 0),
        at(s, a, y + high, 0),
        tint,
        0,
        high - low,
        -1,
        low - height,
        0.91,
        1,
      )
    } else face(m.shell, s, (a + b) / 2, y + low, 0, b - a, high - low, tint, 0.91, 1)
  }
  for (const [l, r, sill, head, n] of bays) {
    panel(start, l, 0, height)
    panel(l, r, 0, sill)
    panel(l, r, head, height)
    start = r
    const d = n === 0 ? -0.49 : s.id === 2 ? -0.37 : -0.21
    const low = y + sill,
      high = y + head
    recess(m, s, l, r, low, high, d)
    if (!n) {
      entrance(m, s, y, d)
      continue
    }
    const pitch = (r - l - 0.08) / n
    for (let i = 0; i < n; i++) {
      const a = l + 0.04 + i * pitch
      glazing(
        m,
        s,
        a + 0.026,
        a + pitch - 0.026,
        low + 0.056,
        high - low - 0.112,
        d + 0.022,
        32 + ((s.id / 2 + i) % 4),
      )
      if (i) moulding(m.shell, s, a, (low + high) / 2, d + 0.043, 0.059, high - low - 0.036, 0.099, aluminium)
    }
    // Lower track and the lip under the projecting sill.
    moulding(m.fine, s, (l + r) / 2, low + 0.022, d + 0.095, r - l - 0.03, 0.048, 0.055, bronze)
    if (sill > 0.2) moulding(m.shell, s, (l + r) / 2, low - 0.03, 0.036, r - l + 0.112, 0.061, 0.11, limestone)
  }
  panel(start, s.w, 0, height)
}

// Angled timber brise-soleil across part of the road-facing glazing.
// Recess both carriers into the head and sill. Open slots retain views.
function screen(m: Model, s: Side, from: number, to: number, y: number, h: number, count: number) {
  for (const off of [0.074, h - 0.074])
    moulding(m.shell, s, (from + to) / 2, y + off, 0.048, to - from, 0.064, 0.142, bronze)
  for (let i = 0; i < count; i++) {
    const u = from + ((to - from) * (i + 0.5)) / count
    const [x, , z] = at(s, u, y, 0.155)
    const c = Math.cos(0.54),
      a = Math.sin(0.54)
    m.shell.box(x, y + h / 2, z, 0.061, h, 0.201, oak[i % 4], s.ux * c - s.uz * a, s.uz * c + s.ux * a, true)
  }
}

function pergola(m: Model, s: Side, y: number) {
  const depth = Math.hypot(plan.pergola[2] - s.x, plan.pergola[3] - s.z)
  // The cantilever slots run all the way out to the transverse tie.
  // The pavement remains open below, including the corner by the pool.
  for (let i = 0; i < 17; i++) {
    const u = 0.174 + ((s.w - 0.348) * i) / 16
    moulding(m.shell, s, u, y - 0.216, depth / 2, 0.307, 0.298, depth, render)
    moulding(m.fine, s, u, y - 0.357, depth / 2, 0.186, 0.037, depth - 0.49, 0xe0d7c7)
  }
  moulding(m.shell, s, s.w / 2, y - 0.141, depth - 0.115, s.w, 0.248, 0.148, 0xefece3)
}

// The terrace wraps back to both short cheeks of the upper floor.
// Keep the thin rails in the detail batch and the solid curb in silhouette.
function terrace(m: Model, sides: Side[], y: number) {
  const spans = [
    [sides[0].w - 4.62, sides[0].w],
    [0, sides[1].w],
    [0, 4.61],
  ]
  const line = (h: number, d: number, extra: number) => [
    at(sides[0], spans[0][0] - extra, y + h, d),
    mitre(sides[0], sides[1], y + h, d),
    mitre(sides[1], sides[2], y + h, d),
    at(sides[2], spans[2][1] + extra, y + h, d),
  ]
  // Continue the four faces through each bend with no overlapping caps.
  function rail(b: Batch, low: number, high: number, inset: number, out: number, color: number, extra = 0) {
    const a = line(low, out, extra),
      c = line(high, out, extra),
      d = line(high, inset, extra),
      e = line(low, inset, extra)
    for (let i = 0; i < 3; i++) {
      const j = i + 1
      b.quad(a[i], a[j], c[j], c[i], color)
      b.quad(c[i], c[j], d[j], d[i], color)
      b.quad(d[i], d[j], e[j], e[i], color)
      b.quad(e[i], e[j], a[j], a[i], color)
    }
    b.quad(e[0], a[0], c[0], d[0], color)
    b.quad(a[3], e[3], d[3], c[3], color)
  }
  rail(m.shell, -0.012, 0.338, -0.11, 0.078, render)
  rail(m.shell, 0.33, 0.378, -0.127, 0.095, limestone, 0.018)
  rail(m.shell, 1.004, 1.052, -0.062, 0.008, aluminium)
  for (const h of [0.515, 0.68, 0.845]) rail(m.fine, h, h + 0.019, -0.038, -0.017, bronze)
  for (const [i, [l, r]] of spans.entries()) {
    const s = sides[i],
      w = r - l
    const n = Math.ceil(w / 1.45)
    for (let j = 0; j <= n; j++) {
      const x = l + 0.1 + (j * (w - 0.2)) / n
      moulding(m.shell, s, x, y + 0.696, -0.027, 0.043, 0.646, 0.044, aluminium)
    }
  }
  // The darker inset visible between the pergola and the triangular roof.
  const s = sides[1]
  moulding(m.shell, s, 6.422, y, -2.174, 7.53, 0.024, 3.675, 0x897f72)
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 8; i++) {
      const color = [0xb0aca1, 0xb6b2aa, 0xb5afa6][(i + j * 2) % 3]
      moulding(m.fine, s, 3.125 + i * 0.942, y + 0.017, -0.795 - j * 0.92, 0.93, 0.018, 0.909, color)
    }
}

function roof(m: Model, y: number, east: Side) {
  const lantern = walls(plan.lantern, 4)
  for (const s of lantern) {
    const u = s.w / 2
    face(m.shell, s, u, y, 0, s.w, 0.19, limestone)
    face(m.shell, s, u, y + 0.19, 0, s.w, 0.57, 0x536366, 0.85, 0.43)
    for (let j = 0; j < 6; j++)
      moulding(m.fine, s, ((j + 0.5) * s.w) / 6, y + 0.474, 0.013, 0.041, 0.585, 0.056, aluminium)
    face(m.shell, s, u, y + 0.76, 0, s.w, 0.048, aluminium)
  }
  slab(m.shell, lantern, y + 0.808, 0.18, 0.17, 0xe8e5dc)
  // Small grouped service vents on the east roof strip.
  for (const [u, w] of [
    [2.35, 0.36],
    [3.09, 0.36],
    [6.48, 0.54],
  ]) {
    moulding(m.shell, east, u, y + 0.14, -2, w, 0.322, 0.48, render)
    moulding(m.shell, east, u, y + 0.323, -2, w - 0.04, 0.071, 0.43, aluminium)
    moulding(m.shell, east, u, y + 0.374, -2, w + 0.075, 0.06, 0.55, limestone)
  }
}

export function triangulo(m: Model, streets: Streets) {
  const lower = walls(plan.p, 4),
    upper = walls(plan.upper, 4)
  const heights = lower.map((s) => streets.height(s.x, s.z))
  const base = Math.max(...heights) + 0.215,
    foot = Math.min(...heights) - 0.18
  const deck = base + 3.17,
    top = deck + 3.08
  for (const s of lower) {
    const p = (u: number, y: number) => at(s, u, y, 0)
    m.shell.quad(
      p(0, foot),
      p(s.w, foot),
      p(s.w, base),
      p(0, base),
      0xcec0a9,
      0,
      base - foot,
      -1,
      foot - base,
      0.52,
      0.93,
    )
  }
  const [west, south, corner, east, door, north] = lower
  facade(m, west, base, 2.8, [[0.59, 5.46, 0.18, 2.55, 2]])
  facade(m, south, base, 2.8, [
    [0.46, 6.29, 0.055, 2.59, 2],
    [6.69, 12.4, 0.055, 2.59, 2],
  ])
  facade(m, corner, base, 2.8, [[0.57, 4.92, 0.14, 2.53, 2]])
  facade(m, east, base, 2.8, [
    [0.74, 3.51, 0.61, 2.57, 1],
    [4.28, 7.42, 1.31, 2.57, 1],
  ])
  facade(m, door, base, 2.8, [[door.w / 2 - 1.36, door.w / 2 + 1.36, 0.022, 2.565, 0]], limestone)
  facade(m, north, base, 2.8, [
    [0.85, 3.62, 0.48, 2.53, 1],
    [4.27, 8.07, 1.34, 2.53, 2],
  ])
  screen(m, north, 0.55, 2.12, base + 0.12, 2.606, 9)
  screen(m, east, 2.36, 4.05, base + 0.16, 2.55, 10)
  slab(m.shell, lower, base + 2.8, 0.37, 0.216, 0xe7decd)
  pergola(m, south, deck)
  terrace(m, lower, deck)
  facade(m, upper[0], deck, 2.71, [])
  facade(m, upper[1], deck, 2.71, [
    [0.5, 5.25, 0.064, 2.45, 2],
    [6.11, 11.56, 0.064, 2.45, 2],
  ])
  facade(m, upper[2], deck, 2.71, [])
  facade(m, upper[3], deck, 2.71, [[0.85, 6.87, 0.74, 2.39, 2]])
  facade(m, upper[4], deck, 2.71, [[0.64, 4.31, 0.32, 2.39, 1]], limestone)
  facade(m, upper[5], deck, 2.71, [
    [0.78, 3.34, 1.26, 2.39, 1],
    [4.12, 7.91, 0.59, 2.39, 2],
  ])
  screen(m, upper[3], 5.23, 7.56, deck + 0.1, 2.545, 13)
  screen(m, upper[4], 0.29, 1.94, deck + 0.09, 2.55, 10)
  screen(m, upper[5], 6.51, 8.032, deck + 0.085, 2.55, 9)
  slab(m.shell, upper, deck + 2.71, 0.37, 0.35, 0xece8dd)
  roof(m, top, upper[3])
}
