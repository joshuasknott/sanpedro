import { ShapeUtils, Vector2 } from 'three'
import type { Model } from '../arcada/model.ts'
import type { Solid } from '../estates/layout.ts'
import { mix, random } from '../math.ts'
import { face, moulding } from '../villas/neighbours.ts'
import { at, walls, type Side } from '../villas/plan.ts'
import type { Batch, V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import plan from './seto.json' with { type: 'json' }

// Obra derivada de IGN PNOA MA, July 2025 (scne.es, CC BY 4.0), with
// the DGC INSPIRE parcel fitted to the game pavement. A roofed worksite
// in that image. The storeys, finishes, openings and temporary works are
// estimates, not a statement about the current state of construction.
const white = 0xfffdf9,
  chalk = 0xeae7dd,
  cast = 0xbab5a9,
  steel = 0x525c5f,
  pine = 0xbc915f
const house = walls(plan.p, 4),
  basin = walls(plan.pool, 4),
  site = walls(plan.plot, 4)
const street = site[1]
const gateStart = 15.04,
  gateEnd = 19.91

function block(solids: Solid[], s: Side, a: number, b: number, d: number, r: number) {
  const n = Math.ceil((b - a) / (1.88 * r))
  for (let i = 0; i <= n; i++) {
    const [x, , z] = at(s, mix(a, b, i / n), 0, d)
    solids.push({ x, z, r })
  }
}

// Both the pool and the roof have a recessed centre. Share the mitres
// at the two returns of the entrance cutout and keep all faces disjoint.
function tray(
  b: Batch,
  sides: Side[],
  bottom: number,
  floor: number,
  top: number,
  width: number,
  outer: number,
  inner: number,
  cap: number,
  bed: number,
) {
  const rim = sides.map((s, i) => {
    const t = sides[(i + sides.length - 1) % sides.length]
    const d = width / (1 + s.ux * t.ux + s.uz * t.uz)
    return new Vector2(s.x + d * (s.uz + t.uz), s.z - d * (s.ux + t.ux))
  })
  const p = (i: number, y: number): V => [rim[i].x, y, rim[i].y]
  for (const [i, s] of sides.entries()) {
    const j = (i + 1) % sides.length
    face(b, s, s.w / 2, bottom, 0, s.w, top - bottom, outer, 0.76, 1)
    b.quad(at(s, 0, top, 0), at(s, s.w, top, 0), p(j, top), p(i, top), cap)
    b.quad(p(j, floor), p(i, floor), p(i, top), p(j, top), inner, 1, 1, 0, 0, 0.63, 0.94)
  }
  const ids = rim.map((_, i) => b.vertex(p(i, floor), bed))
  for (const [a, c, d] of ShapeUtils.triangulateShape(rim, [])) b.triangle(ids[d], ids[c], ids[a])
}

function roof(m: Model, y: number) {
  tray(m.shell, house, y, y + 0.19, y + 0.59, 0.205, white, chalk, white, 0xeeeae1)
  const s = house[0]
  // Short upstands, the long white curb and a small group of capped
  // risers alongside the blue-grey patch near the north end.
  for (const [u, d, w, h] of [
    [10.1, -4.48, 1.63, 0.15],
    [16.2, -7.32, 4.53, 0.21],
    [19.64, -1.63, 1.11, 0.23],
  ]) {
    moulding(m.shell, s, u, y + 0.18 + h / 2, d, w, h + 0.03, 0.78, white)
    moulding(m.fine, s, u, y + 0.207 + h, d, w - 0.14, 0.041, 0.64, 0xd0cec7)
  }
  moulding(m.shell, s, 2.1, y + 0.32, -5.24, 1.54, 0.29, 2.64, 0xa7bac1)
  for (const u of [1.71, 2.49]) moulding(m.fine, s, u, y + 0.461, -5.24, 0.051, 0.035, 2.59, steel)
  for (const [u, d, h] of [
    [1.6, -2.26, 0.46],
    [3.74, -5.3, 0.5],
    [3.74, -5.83, 0.42],
    [12.98, -2.08, 0.36],
    [18.87, -7.39, 0.44],
  ]) {
    moulding(m.shell, s, u, y + 0.18 + h / 2, d, 0.31, h + 0.04, 0.36, chalk)
    moulding(m.fine, s, u, y + 0.2 + h, d, 0.26, 0.045, 0.32, steel)
  }
}

// A bank of recessed sliders, shuttered openings or the site door.
// The concrete head, reveals and bottom rail remain at distance.
type Opening = [left: number, right: number, sill: number, head: number, panes: number]
function elevation(m: Model, s: Side, y: number, openings: Opening[]) {
  let start = 0
  const fill = (a: number, b: number, lo: number, hi: number) =>
    face(m.shell, s, (a + b) / 2, y + lo, 0, b - a, hi - lo, white, 0.87, 1)
  for (const [a, b, lo, hi, n] of openings) {
    fill(start, a, 0, 2.82)
    fill(a, b, 0, lo)
    fill(a, b, hi, 2.82)
    start = b
    const depth = s.id === 0 ? -0.58 : -0.275
    const p = (u: number, h: number, d = 0) => at(s, u, y + h, d)
    const w = b - a,
      mid = (a + b) / 2
    m.shell.quad(p(a, lo), p(b, lo), p(b, lo, depth), p(a, lo, depth), chalk, 1, 1, 0, 0, 0.94, 0.46)
    m.shell.quad(p(a, hi, depth), p(b, hi, depth), p(b, hi), p(a, hi), cast, 1, 1, 0, 0, 0.44, 0.84)
    m.shell.quad(p(a, lo), p(a, lo, depth), p(a, hi, depth), p(a, hi), chalk, 1, 1, 0, 0, 0.57, 0.92)
    m.shell.quad(p(b, lo, depth), p(b, lo), p(b, hi), p(b, hi, depth), chalk, 1, 1, 0, 0, 0.57, 0.92)
    face(m.shell, s, mid, y + lo, depth, w, hi - lo, n < 0 ? 0x77888a : 0x343c3d, 0.78, 0.6)
    if (n < 0) {
      for (let i = 1; i < 9; i++) face(m.fine, s, a + (w * i) / 9, y + lo, depth + 0.014, 0.019, hi - lo, steel)
      moulding(m.fine, s, b - 0.21, y + 1.02, depth + 0.048, 0.24, 0.044, 0.105, 0x262d2c)
      continue
    }
    for (let i = 0; i < n; i++) {
      const left = a + (w * i) / n + 0.064,
        right = a + (w * (i + 1)) / n - 0.064
      m.glass.quad(
        p(left, lo + 0.073, depth + 0.022),
        p(right, lo + 0.073, depth + 0.022),
        p(right, hi - 0.074, depth + 0.022),
        p(left, hi - 0.074, depth + 0.022),
        0xffffff,
        1,
        1,
        0,
        16 * (32 + ((i + s.id / 2) % 4)),
      )
      if (i)
        moulding(m.shell, s, left - 0.064, y + (hi + lo) / 2, depth + 0.035, 0.1, hi - lo - 0.012, 0.084, steel)
    }
    // Temporary timber protection on unfinished bays. The upper
    // openings above the basin keep their low white guard and rail.
    if (!n || (lo > 0.35 && lo < 0.75)) {
      const wood = !n,
        shade = wood ? pine : steel
      for (const x of [a + 0.11, mid, b - 0.11])
        moulding(m.shell, s, x, y + lo + 0.429, -0.096, 0.053, 0.9, 0.06, shade)
      for (const h of [0.24, 0.54, 0.84])
        moulding(m.fine, s, mid, y + lo + h, -0.055, w - 0.046, wood ? 0.127 : 0.041, 0.043, shade)
    }
  }
  fill(start, s.w, 0, 2.82)
  face(m.shell, s, s.w / 2, y + 2.82, 0, s.w, 0.29, chalk, 0.73, 0.98)
}

function villa(m: Model, streets: Streets, solids: Solid[]) {
  const grade = house.map((s) => streets.surface(s.x, s.z)),
    base = Math.max(...grade) + 0.05,
    foot = Math.min(...grade) - 0.16
  for (const s of house) face(m.shell, s, s.w / 2, foot, 0, s.w, base - foot, cast, 0.56, 0.98)
  const [west, left, door, right, short, south, east, north] = house
  for (const floor of [0, 1]) {
    const y = base + floor * 3.11,
      sill = floor ? 0.44 : 0.09
    elevation(m, west, y, [
      [0.45, 4.84, sill, 2.6, 2],
      [5.26, 9.64, sill, 2.6, floor ? 2 : 0],
      [10.05, 14.39, sill, 2.6, 2],
    ])
    elevation(m, left, y, [])
    elevation(m, door, y, floor ? [[0.62, 3.32, 1.13, 2.48, 1]] : [[0.97, 2.99, 0.012, 2.48, -1]])
    elevation(m, right, y, [])
    elevation(m, short, y, [[0.63, 3.84, 0.93, 2.47, 1]])
    elevation(m, south, y, [
      [0.68, 4.18, sill, 2.6, 1],
      [4.62, 8.01, sill, 2.6, floor ? 1 : 0],
    ])
    elevation(m, east, y, [
      [0.85, 4.27, 0.92, 2.36, 1],
      [5.94, 8.14, 1.5, 2.36, 1],
      [9.3, 12.87, 1.5, 2.36, 2],
      [14.5, 17.52, 0.92, 2.36, 1],
      [19.4, 22.2, 0.92, 2.36, 1],
    ])
    elevation(m, north, y, [
      [0.74, 3.51, 1.22, 2.42, 1],
      [4.29, 8.42, sill, 2.53, 2],
    ])
  }
  // Exposed rainwater stacks at the ends of the long frontage.
  for (const u of [0.226, west.w - 0.237]) {
    const [x, z] = point(west, u, 0.094)
    m.shell.cylinder(x, foot, z, 0.057, 0.057, base + 6.38 - foot, 7, 0x9b9d96)
    for (const y of [0.21, 2.91, 5.94]) moulding(m.fine, west, u, base + y, 0.074, 0.126, 0.066, 0.166, steel)
    moulding(m.shell, west, u, base + 6.417, 0.067, 0.151, 0.242, 0.189, chalk)
  }
  roof(m, base + 6.22)
  // Five rough treads sit wholly inside the notch.
  for (let i = 0; i < 5; i++) {
    const top = base + 0.008 - i * 0.159
    moulding(m.shell, door, 1.98, (top + foot) / 2, 0.169 + 0.343 * i, 2.46, top - foot, 0.342, cast)
  }
  for (const d of [0.29, 0.87, 1.44]) block(solids, door, 1.04, 2.92, d, 0.34)
}

function dryPool(m: Model, streets: Streets, solids: Solid[]) {
  // The terrain is continuous, so bury the shuttering downhill and
  // place the dry bed just above the highest terrain sample.
  const h = basin.map((s) => streets.surface(s.x, s.z)),
    floor = Math.max(...h) + 0.052
  tray(m.shell, basin, Math.min(...h) - 0.12, floor, floor + 0.78, 0.28, cast, 0xc0b9a8, 0xd9d1bf, 0xb3ab99)
  for (const s of basin) block(solids, s, 0.29, s.w - 0.29, -0.31, 0.34)
  const s = basin[0]
  for (let i = 0; i < 3; i++) {
    const h = 0.55 - i * 0.18
    moulding(m.shell, s, 0.49 + 0.376 * i, floor + h / 2 - 0.012, -1.14, 0.373, h + 0.027, 1.65, 0xcfc6b4)
  }
  for (const u of [2.82, 6.69, 10.56]) {
    moulding(m.fine, s, u, floor + 0.49, -0.302, 0.17, 0.165, 0.07, 0xe9e3d4)
    moulding(m.fine, basin[2], basin[2].w - u, floor + 0.494, -0.287, 0.129, 0.102, 0.035, steel)
  }
}

// A low stepped enclosure follows the fall to the open vehicle gate.
// The estate layer supplies the entire fifth side and both end posts.
function enclosure(m: Model, streets: Streets, solids: Solid[]) {
  function run(s: Side, a: number, b: number, h: number) {
    block(solids, s, a + 0.21, b - 0.21, 0, 0.286)
    const n = Math.ceil((b - a) / 4.5)
    for (let i = 0; i < n; i++) {
      const l = mix(a, b, i / n),
        r = mix(a, b, (i + 1) / n),
        u = (l + r) / 2
      const [x, , z] = at(s, u, 0, 0)
      const y = streets.surface(x, z),
        w = r - l - 0.065
      const low = y - 0.31
      moulding(m.shell, s, u, (low + y + h) / 2, 0, w, y + h - low, 0.186, s.id < 4 ? 0xdcd6c9 : 0xc6c0b4)
      moulding(m.shell, s, u, y + h + 0.031, 0, w + 0.015, 0.077, 0.238, chalk)
      if (s.id < 4) {
        const plinth = (offset: number, v: number) => at(s, u + offset, y + v, 0.101)
        m.shell.quad(
          plinth(-w / 2, -0.31),
          plinth(w / 2, -0.31),
          plinth(w / 2, 0.28),
          plinth(-w / 2, 0.28),
          0xb2a99d,
          0,
          0.59,
          -1,
          -0.59,
          0.59,
          0.95,
        )
      }
      if (i) {
        const [px, , pz] = at(s, l, 0, 0)
        moulding(m.shell, s, l, streets.surface(px, pz) + h / 2, 0, 0.152, h + 0.31, 0.24, cast)
      }
    }
  }
  run(site[0], 0.13, site[0].w, 1.54)
  run(street, 0, gateStart, 1.52)
  run(street, gateEnd, street.w - 0.13, 1.5)
  run(site[2], 0.13, site[2].w, 1.69)
  run(site[3], 0, site[3].w - 0.13, 1.56)
  for (const s of [street, site[2], site[3]]) {
    const h = s.id === 2 ? 1.69 : 1.83
    moulding(m.shell, s, 0, streets.surface(s.x, s.z) + h / 2 - 0.091, 0, 0.316, h + 0.18, 0.33, 0xd5cfc0)
  }

  // The corrugated leaf is slid fully behind the wall. Leave the
  // delivery opening free, including the outer edge of the pavement.
  const level = streets.surface(...point(street, gateStart, 0))
  for (const u of [gateStart, gateEnd]) {
    moulding(m.shell, street, u, level + 0.846, 0, 0.35, 2.04, 0.396, chalk)
    moulding(m.fine, street, u, level + 1.893, 0, 0.407, 0.072, 0.445, cast)
    const [x, z] = point(street, u, 0)
    solids.push({ x, z, r: 0.28 })
  }
  const mid = gateStart - 2.46
  // The track and both shoes sit inside the wall, not across the mouth.
  moulding(m.shell, street, mid, level - 0.024, -0.235, 4.95, 0.263, 0.133, cast)
  block(solids, street, mid - 2.24, mid + 2.24, -0.23, 0.219)
  moulding(m.shell, street, mid, level + 0.971, -0.282, 4.87, 1.601, 0.076, 0x779190)
  for (let i = 0; i < 36; i++) {
    const u = mid - 2.38 + i * 0.136
    moulding(m.fine, street, u, level + 0.971, -0.324, 0.058, 1.59, 0.025, 0x93a4a2)
  }
  for (const h of [0.182, 1.771]) moulding(m.shell, street, mid, level + h, -0.291, 4.93, 0.078, 0.137, steel)
  for (const u of [mid - 2.416, mid + 2.416]) {
    moulding(m.shell, street, u, level + 0.964, -0.289, 0.078, 1.637, 0.141, steel)
    moulding(m.shell, street, u, level + 0.131, -0.237, 0.12, 0.112, 0.196, 0x6b6258)
  }
}

function point(s: Side, u: number, d: number): [number, number] {
  const [x, , z] = at(s, u, 0, d)
  return [x, z]
}

// Local stations extend inward from the straighter section of Calle
// 7C. Grade the truck tracks and exposed ochre subsoil together. No
// driveway overlays the existing paving or modifies the public surface.
function yard(m: Model, streets: Streets, solids: Solid[]) {
  const rnd = random(719)
  let previous: number[] = []
  // Use the same four stations for the gate apron and the first row
  // of the yard. A single long cut here leaves a crack after float32 rounding.
  const gate = Array.from({ length: 4 }, (_, i) => mix(gateStart, gateEnd, i / 3))
  const stations = [
    ...Array.from({ length: 10 }, (_, i) => mix(-15.6, 0, i / 10)),
    ...Array.from({ length: 10 }, (_, i) => (gateStart * i) / 10),
    ...gate,
    street.w,
  ]
  const rows = 14
  for (let j = 0; j <= rows; j++) {
    const d = (j * 20.4) / rows
    const row: number[] = []
    for (const [i, start] of stations.entries()) {
      const u = start < 0 ? start : start * (1 - (0.313 * d) / street.w)
      const depth = u < 0 ? d + 0.12 * u * (1 - j / rows) : d
      const [x, z] = point(street, u, -depth)
      const tyre = Math.abs(u - (17.47 - 0.57 * d))
      const drive = u > 12 || (u > 4 && d > 5)
      const tint = drive
        ? tyre < 1.32 && tyre > 0.52
          ? 0xc4b7a5
          : 0xd7cdbc
        : u > 3 && d < 6.2
          ? 0x9e8065
          : 0xbba38c
      const shade = 0.84 + 0.15 * rnd()
      row.push(m.shell.vertex([x, streets.surface(x, z) + 0.019, z], tint, 0, 0, shade))
      if (i && j) {
        m.shell.triangle(previous[i - 1], previous[i], row[i])
        m.shell.triangle(previous[i - 1], row[i], row[i - 1])
      }
    }
    previous = row
  }
  // The walk is cut on a slightly different bearing from the wall.
  const edge = (u: number, d: number): V => {
    const [x, z] = point(street, u, d)
    return [x, streets.surface(x, z) + 0.019, z]
  }
  const lip = (i: number) => edge(gate[i], mix(0.543, 0.467, i / 3))
  for (let i = 0; i < gate.length - 1; i++)
    m.shell.quad(lip(i), lip(i + 1), edge(gate[i + 1], 0), edge(gate[i], 0), 0xd5c9b5)

  // Light aggregate and the interrupted tyre impressions on the last
  // few metres of the run into the site. Keep the public paving clean.
  for (let i = 0; i < 80; i++) {
    const mark = i < 30
    const d = mark
      ? 0.34 + Math.floor(i / 2) * 0.55 + rnd() * 0.08
      : 0.21 + Math.floor((i - 30) / 2) * 0.329 + rnd() * 0.17
    const u =
      17.47 -
      0.57 * d +
      (i % 2 ? 1 : -1) * (mark ? 0.87 + rnd() * 0.14 : i % 3 ? 1.21 + rnd() * 0.84 : 0.13 + rnd() * 0.52)
    const r = mark ? 0.07 + rnd() * 0.14 : 0.024 + rnd() * 0.044
    const w = mark ? 0.064 : r * 0.75
    const stone = (x: number, z: number): V => {
      const [a, b] = point(street, u + x - 0.57 * z, -d - z)
      return [a, streets.surface(a, b) + 0.028, b]
    }
    const tint = mark ? 0xb6a58f : i % 3 ? 0xe3d9c7 : 0x968879
    m.fine.quad(stone(-w, -r), stone(0.72 * w, -r), stone(w, 0.57 * r), stone(-0.63 * w, r), tint)
  }

  // Two wrapped pallets stand off the wheel paths, behind the wall.
  for (const [u, d, tint] of [
    [7.1, 1.18, 0xcdc2ad],
    [8.58, 1.27, 0xb9c5c6],
  ]) {
    const y = streets.surface(...point(street, u, -d))
    moulding(m.shell, street, u, y + 0.053, -d, 1.19, 0.204, 0.88, pine)
    moulding(m.shell, street, u, y + 0.536, -d, 1.14, 0.811, 0.84, tint)
    for (const x of [u - 0.36, u + 0.36]) moulding(m.fine, street, x, y + 0.547, -d, 0.031, 0.804, 0.86, steel)
    block(solids, street, u - 0.28, u + 0.28, -d, 0.483)
  }
}

export function seto(m: Model, streets: Streets, solids: Solid[]) {
  villa(m, streets, solids)
  dryPool(m, streets, solids)
  enclosure(m, streets, solids)
  yard(m, streets, solids)
}
