import { ShapeUtils, Vector2 } from 'three'
import type { Model } from '../arcada/model.ts'
import type { Solid } from '../estates/layout.ts'
import { mix, random } from '../math.ts'
import { face, moulding } from '../villas/neighbours.ts'
import { at, walls, type Side } from '../villas/plan.ts'
import type { Batch, V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import works from './obras.json' with { type: 'json' }
import { northPlot } from './sites.ts'

// Obra derivada de IGN PNOA MA, July 2025 (scne.es, CC BY 4.0) and DGC
// INSPIRE. The two outlines, hips, empty tank and arc across the yard
// follow the aerial. Heights and the state of the openings are inferred.
const plan = works[1]
const lower = walls(plan.p, 4),
  upper = walls(plan.upper!, 4),
  pool = walls(plan.pool!, 4)
const lime = 0xf5f2e9,
  mortar = 0xb5afa2,
  form = 0xb88b5e,
  steel = 0x505b5e

function patch(b: Batch, outer: V[], tint: number, hole: V[] = []) {
  const points = (ps: V[]) => ps.map(([x, , z]) => new Vector2(x, z))
  const ids = [...outer, ...hole].map((p) => b.vertex(p, tint))
  for (const [a, c, d] of ShapeUtils.triangulateShape(points(outer), hole.length ? [points(hole)] : [])) {
    b.triangle(ids[d], ids[c], ids[a])
  }
}

// The gutter returns into every inside corner. Use the same mitres on
// the outer lip, its inner cheek and the start of each hip.
function rim(b: Batch, sides: Side[], y: number, top: number, w: number, tint: number) {
  const edge = sides.map((s, i): V => {
    const p = sides[(i + sides.length - 1) % sides.length]
    const f = w / (1 + p.ux * s.ux + p.uz * s.uz)
    return [s.x + f * (p.uz + s.uz), y, s.z - f * (p.ux + s.ux)]
  })
  const cap = edge.map(([x, , z]): V => [x, top, z])
  for (const [i, s] of sides.entries()) {
    const j = (i + 1) % sides.length
    face(b, s, s.w / 2, y, 0, s.w, top - y, tint, 0.78, 1)
    b.quad(at(s, 0, top, 0), at(s, s.w, top, 0), cap[j], cap[i], tint)
    b.quad(edge[j], edge[i], cap[i], cap[j], mortar, 1, 1, 0, 0, 0.51, 0.85)
  }
  return edge
}

function hips(m: Model, y: number) {
  const b = m.shell,
    eave = rim(b, upper, y, y + 0.255, 0.33, lime)
  // Indices 0–19 are the inner eaves in survey order. 20–32 are the
  // west arm, two north gables, centre spine, south hip and east arm.
  // Local metres along and across the first wall, then rise.
  const ridges = [
    [4.1, -4.04, 1.09],
    [8.04, -4.04, 1.09],
    [8.03, -7.64, 0.78],
    [10.04, -4.72, 0.78],
    [8.92, 2.18, 0.55],
    [14.3, -3.46, 1.12],
    [14.3, 1.13, 1.22],
    [14.3, 4.96, 0.85],
    [19.84, 1.29, 0.58],
    [18.61, -4.72, 0.79],
    [20.54, -7.64, 0.78],
    [20.55, -3.51, 1.1],
    [24.92, -3.51, 1.1],
  ]
  const v = eave.concat(ridges.map(([u, d, h]) => at(upper[0], u, y + h, d)))
  // Each pitch meets the next at a shared break line. The last two
  // close around the twin rectangular recesses visible in the roof.
  const faces = [
    [0, 1, 21, 20],
    [1, 2, 24, 21],
    [2, 3, 26, 24],
    [3, 4, 27, 26],
    [4, 5, 27],
    [5, 6, 26, 27],
    [6, 7, 28, 26],
    [7, 8, 31, 28],
    [8, 9, 32, 31],
    [9, 10, 32],
    [10, 11, 31, 32],
    [11, 12, 30, 31],
    [12, 13, 30],
    [13, 14, 29, 30],
    [14, 15, 23, 25, 29],
    [15, 16, 22, 23],
    [16, 17, 22],
    [17, 18, 21, 22],
    [18, 19, 20, 21],
    [19, 0, 20],
    [21, 23, 22],
    [31, 30, 29],
    [21, 24, 26, 25, 23],
    [31, 29, 25, 26, 28],
  ]
  for (const [i, ids] of faces.entries()) {
    const hole: V[] = []
    if (i >= 22) {
      const a = i === 22 ? 9.68 : 18.12
      const p = (u: number, d: number, h: number) => at(upper[0], a + u, y + h, d)
      const corners = [
        [0, -2.21],
        [0, 0.45],
        [1.36, 0.45],
        [1.36, -2.21],
      ]
      const bed = corners.map(([u, d]) => p(u, d, -0.66))
      for (const [u, d] of corners) hole.push(p(u, d, 0.21))
      for (let j = 0; j < 4; j++) {
        const k = (j + 1) % 4
        b.quad(bed[k], bed[j], hole[j], hole[k], 0xba9274, 1, 1, 0, 0, 0.38, 0.83)
      }
      patch(b, bed, 0x615349)
    }
    patch(
      b,
      ids.map((j) => v[j]),
      [0xceccc5, 0xc8c6bf, 0xd4d1cc, 0xc2c0b9][i % 4],
      hole,
    )
  }
}

// Windows facing the yard are at different stages of installation.
// Formwork protects the unfinished openings. Keep their deep reveals
// and temporary guard posts even when the finer boards are culled.
function bay(
  m: Model,
  s: Side,
  a: number,
  b: number,
  y: number,
  lo: number,
  hi: number,
  glazed: boolean,
  depth: number,
) {
  const l = y + lo,
    h = y + hi,
    w = b - a,
    u = (a + b) / 2
  const p = (t: number, v: number, d = 0) => at(s, t, v, d)
  const shell = m.shell
  shell.quad(p(a, l), p(a, l, depth), p(a, h, depth), p(a, h), mortar, 1, 1, 0, 0, 0.57, 0.92)
  shell.quad(p(b, l, depth), p(b, l), p(b, h), p(b, h, depth), mortar, 1, 1, 0, 0, 0.57, 0.92)
  shell.quad(p(a, l), p(b, l), p(b, l, depth), p(a, l, depth), 0xc9c2b4, 1, 1, 0, 0, 0.95, 0.44)
  shell.quad(p(a, h, depth), p(b, h, depth), p(b, h), p(a, h), 0xaea99e, 1, 1, 0, 0, 0.51, 0.79)
  face(shell, s, u, l, depth, w, h - l, glazed ? steel : 0x514e47, 0.8, 0.47)
  if (glazed) {
    m.glass.quad(
      p(a + 0.06, l + 0.067, depth + 0.024),
      p(b - 0.06, l + 0.067, depth + 0.024),
      p(b - 0.06, h - 0.065, depth + 0.024),
      p(a + 0.06, h - 0.065, depth + 0.024),
      0xffffff,
      1,
      1,
      0,
      16 * (32 + ((s.id / 2) % 4)),
    )
  } else if (lo < 0.7) {
    for (const t of [a + 0.085, b - 0.085]) moulding(shell, s, t, l + 0.471, -0.129, 0.071, 1.003, 0.086, steel)
    for (const v of [0.25, 0.82]) moulding(m.fine, s, u, l + v, -0.073, w - 0.072, 0.128, 0.044, form)
  } else {
    moulding(m.fine, s, a + 0.36, (h + l) / 2, depth + 0.04, 0.64, h - l - 0.016, 0.102, form)
  }
}

function storey(m: Model, sides: Side[], y: number, rise: number) {
  const high = sides === upper
  for (const [i, s] of sides.entries()) {
    const door = !high && i === 19
    const wide = high ? [0, 4, 8, 9, 12, 16, 19].includes(i) : [0, 2, 4, 6, 7, 10, 14, 17].includes(i)
    const count = s.w < 3.82 ? 0 : Math.ceil(s.w / 4.84)
    const pitch = s.w / Math.max(1, count)
    const band = rise - 0.265
    let start = 0
    function render(a: number, b: number, lo: number, hi: number) {
      face(m.shell, s, (a + b) / 2, y + lo, 0, b - a, hi - lo, lime, 0.82, 0.99)
    }
    for (let j = 0; j < count; j++) {
      const u = (j + 0.5) * pitch
      const width = door ? 2.11 : wide ? pitch - 0.86 : Math.min(1.75, pitch * 0.56)
      const l = u - width / 2,
        r = u + width / 2
      const lo = door ? 0.013 : wide ? (high ? 0.42 : 0.09) : 1.04
      const hi = wide || door ? 2.48 : 2.32
      render(start, l, 0, band)
      render(l, r, 0, lo)
      render(l, r, hi, band)
      if (door) {
        // Temporary sheeted door in the west return, facing the drive.
        face(m.shell, s, u, y + lo, 0, width, hi - lo, 0x747e7c)
        for (let k = 0; k < 11; k++) face(m.fine, s, l + 0.105 + k * 0.19, y + lo, 0.015, 0.024, hi - lo, steel)
        moulding(m.fine, s, u - 0.27, y + 1.05, 0.046, 0.29, 0.042, 0.104, steel)
      } else bay(m, s, l, r, y, lo, hi, (i + j + (high ? 1 : 0)) % 3 === 1, wide ? -0.39 : -0.22)
      start = r
    }
    render(start, s.w, 0, band)
    face(m.shell, s, s.w / 2, y + band, 0, s.w, 0.265, 0xcec9bc, 0.71, 0.99)
    if (count) {
      // Dark drip beneath the strip left by the edge shutter.
      face(m.fine, s, s.w / 2, y + band + 0.029, 0.009, s.w - 0.04, 0.018, 0x83786b)
      for (let k = 0.39; k < s.w - 0.17; k += 1.52)
        face(m.fine, s, k, y + band + 0.119, 0.008, 0.033, 0.036, 0x786f65)
    }
  }
}

function barrier(out: Solid[], s: Side, a: number, b: number, d: number, r: number) {
  const n = Math.ceil((b - a) / (1.9 * r))
  for (let i = 0; i <= n; i++) {
    const [x, , z] = at(s, mix(a, b, i / n), 0, d)
    out.push({ x, z, r })
  }
}

function building(m: Model, streets: Streets, out: Solid[]) {
  const h = lower.map((s) => streets.surface(s.x, s.z))
  const foot = Math.min(...h) - 0.14,
    base = Math.max(...h) + 0.045
  const deck = base + 3.01
  for (const s of lower) {
    const p = (t: number, y: number) => at(s, t, y, 0)
    m.shell.quad(
      p(0, foot),
      p(s.w, foot),
      p(s.w, base),
      p(0, base),
      0xc8bfae,
      0,
      base - foot,
      -1,
      foot - base,
      0.54,
      0.95,
    )
  }
  storey(m, lower, base, 3.01)
  patch(
    m.shell,
    lower.map((s) => [s.x, deck, s.z]),
    0xd8d0c0,
  )
  storey(m, upper, deck, 2.89)
  hips(m, deck + 2.89)
  const door = lower[19],
    u = door.w / 2
  for (const i of [0, 1]) {
    const top = base + 0.008 - 0.15 * i
    moulding(m.shell, door, u, (top + foot) / 2, 0.165 + 0.342 * i, 2.5, top - foot, 0.34, mortar)
  }
  barrier(out, door, u - 0.95, u + 0.95, 0.36, 0.35)
  // Low, interrupted formwork above the two exposed shoulders.
  for (const i of [0, 6, 19]) {
    const s = lower[i]
    const n = Math.ceil(s.w / 2.1)
    // The return and the frontage share their west corner post.
    for (let j = 0; j <= n - (i === 19 ? 1 : 0); j++)
      moulding(m.shell, s, 0.16 + ((s.w - 0.32) * j) / n, deck + 0.477, -0.172, 0.067, 1.02, 0.086, steel)
    const end = i === 19 ? 0.15 : 0.09
    for (const y of [0.23, 0.83])
      moulding(m.fine, s, (s.w + 0.09 - end) / 2, deck + y, -0.118, s.w - 0.09 - end, 0.135, 0.045, form)
  }
}

function basin(m: Model, streets: Streets, out: Solid[]) {
  // The game has continuous soil below the empty pool. Keep the floor
  // above the high end and let the shuttered outer face take up the fall.
  const grade = pool.map((s) => streets.surface(s.x, s.z))
  const low = Math.min(...grade) - 0.11,
    bed = Math.max(...grade) + 0.06
  const inset = rim(m.shell, pool, bed, bed + 0.84, 0.275, 0xd9d2c2)
  patch(m.shell, inset, 0xbdb6a6)
  for (const s of pool) {
    face(m.shell, s, s.w / 2, low, 0, s.w, bed - low, mortar, 0.54, 0.88)
    barrier(out, s, 0.34, s.w - 0.34, -0.28, 0.36)
  }
  // The paired rusty lengths stacked at the west end and a dark
  // shutter board still across the other end.
  const s = pool[0]
  for (const d of [-2.04, -2.31]) moulding(m.shell, s, 2.89, bed + 0.052, d, 4.68, 0.118, 0.116, 0x9f5c42)
  moulding(m.shell, s, s.w - 0.385, bed + 0.389, -3.1, 0.17, 0.818, 5.54, 0x63584b)
  for (let i = 0; i < 4; i++) moulding(m.fine, s, 2.13 + i * 2.98, bed + 0.52, -0.288, 0.135, 0.124, 0.051, steel)
}

// The mapped kerb is farther inside the parcel than the photo. Use the
// two built wall ends as the street axis and leave the lamp on the walk.
const road = walls([-946.53, 1029.46, -925.56, 1054.99], 4)[0]
const gate = (plan.gate[0] - road.x) * road.ux + (plan.gate[1] - road.z) * road.uz - 1.04
const left = gate - 2.32,
  right = gate + 2.32

function here(u: number, depth: number) {
  const [x, , z] = at(road, u, 0, -depth)
  return [x, z]
}

function wall(m: Model, streets: Streets, out: Solid[], line: number[], height: number) {
  const arc = height < 1
  const sides = walls(line, 4).slice(0, -1)
  const width = arc ? 0.085 : 0.117
  const stain = random(Math.round(Math.abs(line[0]) * 100))
  for (const [i, s] of sides.entries()) {
    barrier(out, s, 0.19, s.w - 0.19, 0, 0.306)
    const n = Math.ceil(s.w / 4)
    const point = (k: number, d: number, y: number): V => {
      const u = (s.w * k) / n
      const [x, , z] = at(s, u, 0, 0)
      const h = streets.surface(x, z) + y
      const t = k === 0 ? sides[i - 1] : k === n ? sides[i + 1] : undefined
      if (!t) return at(s, u, h, d)
      const f = d / (1 + s.ux * t.ux + s.uz * t.uz)
      return [x - (s.uz + t.uz) * f, h, z + (s.ux + t.ux) * f]
    }
    if (i === 0)
      m.shell.quad(
        point(0, -width, -0.17),
        point(0, width, -0.17),
        point(0, width, height),
        point(0, -width, height),
        mortar,
      )
    if (i === sides.length - 1)
      m.shell.quad(
        point(n, width, -0.17),
        point(n, -width, -0.17),
        point(n, -width, height),
        point(n, width, height),
        mortar,
      )
    for (let k = 0; k < n; k++) {
      const a = (d: number, h: number) => point(k, d, h)
      const b = (d: number, h: number) => point(k + 1, d, h)
      m.shell.quad(
        a(width, -0.17),
        b(width, -0.17),
        b(width, height),
        a(width, height),
        arc ? mortar : lime,
        1,
        1,
        0,
        0,
        0.54,
        0.96,
      )
      m.shell.quad(
        b(-width, -0.17),
        a(-width, -0.17),
        a(-width, height),
        b(-width, height),
        mortar,
        1,
        1,
        0,
        0,
        0.63,
        1,
      )
      m.shell.quad(a(width, height), b(width, height), b(-width, height), a(-width, height), 0xdcd5c6)
      if (!arc) {
        const d = width + 0.008
        m.fine.quad(a(d, -0.12), b(d, -0.12), b(d, 0.293), a(d, 0.293), 0xbeb5a6, 1, 1, 0, 0, 0.54, 0.91)
        // Lime leached through the joints below the coping.
        if (k && stain() < 0.65) {
          const y = height - 0.078
          const bottom = y - 0.22 - 0.76 * stain()
          const t = 0.04 + 0.082 * stain()
          const p = (u: number, h: number) => at(s, (s.w * k) / n + u, a(d, h)[1], d + 0.003)
          m.fine.quad(
            p(-0.01, bottom),
            p(0.015, bottom),
            p(t, y),
            p(-t * 0.37, y),
            0xe0dbcd,
            1,
            1,
            0,
            0,
            0.99,
            0.72,
          )
        }
        m.fine.quad(
          a(d, height - 0.065),
          b(d, height - 0.065),
          b(d, height - 0.048),
          a(d, height - 0.048),
          0x9b9180,
        )
      }
    }
  }
}

function boundary(m: Model, streets: Streets, out: Solid[]) {
  // Skip the existing 7.6 m estate wall near the south corner.
  wall(m, streets, out, [...here(0, 0), ...here(left, 0)], 1.52)
  wall(m, streets, out, [...here(right, 0), -932.93, 1045.09], 1.52)
  // Tuck the rear coping inside the three cadastral corners.
  const inset = (i: number, dx: number, dz: number) => [northPlot[i] + dx, northPlot[i + 1] + dz]
  wall(
    m,
    streets,
    out,
    [
      -928.14,
      1051,
      ...here(road.w, 0),
      ...inset(4, -0.29, -0.05),
      ...inset(6, -0.05, 0.29),
      ...inset(8, 0.21, 0.11),
      ...here(0, 0),
    ],
    1.63,
  )
  // Low curved retaining wall from the pool to the eastern shoulder,
  // ending in the broad arc visible behind the north roofs.
  wall(
    m,
    streets,
    out,
    [
      -921.96, 1037.45, -919.35, 1037.41, -914.32, 1035.97, -911.76, 1034.53, -907.37, 1032.88, -903.25, 1031.83,
      -898.21, 1032.46, -896.22, 1032.31, -894.68, 1031.39, -893.31, 1029.02, -893.1, 1025.44, -893.25, 1021.71,
      -893.65, 1017.06, -894.57, 1013.94, -896, 1011.59, -899.82, 1008, -902.25, 1006.22, -905.41, 1005.18,
    ],
    0.56,
  )

  // A pair of open steel leaves, each with a solid lower panel, open
  // grille, timber kick rail and two pivot straps. No barrier across the drive.
  for (const u of [left, right]) {
    const [x, z] = here(u, 0)
    const y = streets.surface(x, z)
    moulding(m.shell, road, u, y + 0.812, 0, 0.386, 2.02, 0.364, 0xe1ddd3)
    moulding(m.shell, road, u, y + 1.846, 0, 0.434, 0.076, 0.404, mortar)
    out.push({ x, z, r: 0.252 })
    const s = walls([...here(u, 0.146), ...here(u, 0.146 + 2.28)], 3)[0]
    barrier(out, s, 0.14, 2.19, 0, 0.165)
    for (const a of [0.034, 2.246]) moulding(m.shell, s, a, y + 0.947, 0, 0.073, 1.724, 0.078, steel)
    for (const h of [0.135, 1.306, 1.77]) moulding(m.shell, s, 1.14, y + h, 0, 2.245, 0.069, 0.075, steel)
    moulding(m.shell, s, 1.14, y + 0.72, 0, 2.166, 1.161, 0.039, 0x728789)
    for (let k = 1; k < 16; k++) {
      const a = 0.035 + k * 0.138
      moulding(m.fine, s, a, y + 1.535, 0, 0.024, 0.422, 0.027, steel)
      moulding(m.fine, s, a, y + 0.721, 0, 0.036, 1.162, 0.054, 0x829693)
    }
    for (const h of [0.31, 1.62]) moulding(m.fine, s, 0.067, y + h, 0, 0.268, 0.111, 0.119, 0x414a4d)
    moulding(m.fine, s, 1.14, y + 0.219, 0, 2.175, 0.135, 0.062, form)
  }
}

// Chords across the cleared yard in the street frame, west shoulder,
// east shoulder and distance in from the pavement. Leave the southern
// wedge under the trees and the green margin behind the bowed wall.
function yard(m: Model, streets: Streets, out: Solid[]) {
  const sections = [
    [left, right, 0],
    [-1.26, 8.8, 1.59],
    [-4.35, 14.4, 4.21],
    [-4.32, 20.94, 10.82],
    [-3.72, 25.95, 17.41],
    [-2.86, 30.48, 26.95],
    [-1.25, 33.67, 42.43],
    [-0.62, 33.43, 51.96],
  ]
  const rand = random(751)
  const vertex = (u: number, d: number, color: number, shade: number) => {
    const [x, z] = here(u, d)
    return m.shell.vertex([x, streets.surface(x, z) + 0.019, z], color, 0, 0, shade)
  }
  const n = 14
  let last: number[] = []
  function strip(row: number[]) {
    if (last.length)
      for (let k = 1; k <= n; k++) {
        m.shell.triangle(last[k - 1], last[k], row[k])
        m.shell.triangle(last[k - 1], row[k], row[k - 1])
      }
    last = row
  }
  strip(
    Array.from({ length: n + 1 }, (_, k) =>
      vertex(mix(left, right, k / n), mix(-0.439, -0.343, k / n), 0xd8ccba, 1),
    ),
  )
  for (let i = 1; i < sections.length; i++) {
    const [l, r, a] = sections[i - 1],
      [ll, rr, b] = sections[i]
    const count = Math.ceil((b - a) / 1.75)
    for (let j = i === 1 ? 0 : 1; j <= count; j++) {
      const t = j / count,
        d = mix(a, b, t)
      const row: number[] = []
      for (let k = 0; k <= n; k++) {
        const u = mix(mix(l, ll, t), mix(r, rr, t), k / n)
        const wheel = Math.abs(u - gate + 0.016 * d * d)
        const tone =
          d < 14 && wheel < 2.4
            ? wheel > 0.58 && wheel < 1.28
              ? 0xbaa58c
              : 0xd7cab7
            : k <= 1 || k >= n - 1 || d > 46
              ? 0xa78c6a
              : 0xcebfab
        row.push(vertex(u, d, tone, 0.87 + 0.13 * rand()))
      }
      strip(row)
    }
  }
  // The small, pale, sheet-roofed shelter and material stacks north
  // of the mouth are kept off the through route to the west door.
  const [x, z] = here(-1.49, 5.11)
  const y = streets.surface(x, z)
  moulding(m.shell, road, -1.49, y + 0.934, -5.11, 3.17, 2.18, 2.3, 0xc8c9bb)
  moulding(m.shell, road, -1.49, y + 2.069, -5.11, 3.33, 0.139, 2.46, 0xe5e2d8)
  face(m.shell, road, -1.98, y + 0.813, -3.942, 1.38, 0.84, steel)
  for (let k = 0; k < 5; k++) face(m.fine, road, -2.52 + k * 0.27, y + 0.829, -3.927, 0.025, 0.809, 0xe4e2d9)
  for (const d of [4.48, 5.67]) barrier(out, road, -2.53, -0.45, -d, 0.624)
  for (const [u, d, shade] of [
    [-0.32, 9.15, 0xa98966],
    [0.04, 10.46, 0xc8b69b],
    [3.42, 45.2, 0xc3af8a],
    [5.14, 45.7, 0xd3d1c0],
  ]) {
    const [a, b] = here(u, d)
    const h = streets.surface(a, b)
    moulding(m.shell, road, u, h + 0.039, -d, 1.32, 0.235, 1.08, form)
    moulding(m.shell, road, u, h + 0.568, -d, 1.25, 0.872, 1.025, shade)
    for (const dx of [-0.341, 0.341]) moulding(m.fine, road, u + dx, h + 0.576, -d, 0.041, 0.897, 1.044, steel)
    barrier(out, road, u - 0.301, u + 0.301, -d, 0.553)
  }
}

export function norte(m: Model, streets: Streets, solids: Solid[]) {
  building(m, streets, solids)
  basin(m, streets, solids)
  boundary(m, streets, solids)
  yard(m, streets, solids)
}
