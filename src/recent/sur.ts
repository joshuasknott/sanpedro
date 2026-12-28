import { ShapeUtils, Vector2 } from 'three'
import type { Model } from '../arcada/model.ts'
import { edges, inside, mix, random } from '../math.ts'
import type { Batch, V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import works from './obras.json' with { type: 'json' }
import { southPlot } from './sites.ts'

// DGC lot 573. Obra derivada de IGN PNOA MA, July 2025, CC BY 4.0 scne.es.
// One continuous fresh pour. The two small dark rectangles are treated as
// shuttered service openings. Heights and construction finishes are inferred.
const { p, gate } = works[0]
type Point = [number, number]
type Solid = { x: number; z: number; r: number }
const iron = 0x454e50,
  zinc = 0x949e9b,
  rust = 0x874f36,
  blue = 0x386379

function axes(x: number, z: number, ux: number, uz: number) {
  const point = (u: number, d: number): Point => [x + ux * u - uz * d, z + uz * u + ux * d]
  const at = (u: number, y: number, d: number): V => {
    const [a, b] = point(u, d)
    return [a, y, b]
  }
  function box(
    batch: Batch,
    u: number,
    y: number,
    d: number,
    w: number,
    h: number,
    depth: number,
    colour: number,
    bottom = false,
  ) {
    const [a, b] = point(u, d)
    batch.box(a, y, b, w, h, depth, colour, ux, uz, bottom)
  }
  function panel(batch: Batch, u: number, y: number, d: number, w: number, h: number, colour: number) {
    const l = u - w / 2,
      r = u + w / 2
    batch.quad(at(r, y, d), at(l, y, d), at(l, y + h, d), at(r, y + h, d), colour)
  }
  return { point, at, box, panel }
}

// The cadastral line is under the present pavement. Return to the
// neighbour's terminal pier at the south end, keeping the gate axis.
const inset = (i: number, dx: number, dz: number): Point => [southPlot[i] + dx, southPlot[i + 1] + dz]
const a = inset(2, -1.01, 0.98),
  b = inset(0, -0.91, 0.4),
  c = inset(8, -0.07, -0.22),
  d = inset(6, 0.06, -0.33),
  e = inset(4, 0.35, 0.07)
const length = Math.hypot(b[0] - a[0], b[1] - a[1]),
  dx = (b[0] - a[0]) / length,
  dz = (b[1] - a[1]) / length
const front = axes(...a, dx, dz),
  entry = (gate[0] - a[0]) * dx + (gate[1] - a[1]) * dz
const deck = axes(-904.9, 1132.1, 0.7986, -0.60186)

function barrier(solids: Solid[], ring: number[]) {
  edges(ring, (x, z, xx, zz) => {
    const n = Math.ceil(Math.hypot(xx - x, zz - z) / 0.64)
    for (let i = 0; i < n; i++) {
      const px = mix(x, xx, i / n),
        pz = mix(z, zz, i / n)
      // The elevated slab already has map collision, including its overlap with the apron.
      if (!inside(px, pz, p)) solids.push({ x: px, z: pz, r: 0.33 })
    }
  })
}

export function southSlabY(streets: Streets) {
  let top = -Infinity
  edges(p, (x, z) => {
    top = Math.max(top, streets.height(x, z))
  })
  return top + 0.76
}

function concrete({ shell, fine }: Model, streets: Streets, solids: Solid[]) {
  const y = southSlabY(streets)
  function pour(ring: number[], top: number, tint: number) {
    const shape: Vector2[] = [],
      ids: number[] = []
    edges(ring, (x, z, xx, zz) => {
      shape.push(new Vector2(x, z))
      ids.push(shell.vertex([x, top, z], tint))
      const bottom = Math.min(streets.height(x, z), streets.height(xx, zz)) - 0.24
      const joint = top - 0.26
      shell.quad([x, bottom, z], [xx, bottom, zz], [xx, joint, zz], [x, joint, z], 0x938f85, 1, 1, 0, 0, 0.48, 0.92)
      shell.quad([x, joint, z], [xx, joint, zz], [xx, top, zz], [x, top, z], 0xc3bdb0, 1, 1, 0, 0, 0.74, 1)
    })
    for (const [i, j, k] of ShapeUtils.triangulateShape(shape, [])) shell.triangle(ids[k], ids[j], ids[i])
  }
  pour(p, y, 0xdeddd6)
  const { point, box } = deck
  // The two rounded pads are below the deck on the west side, outside
  // the map's building collider. Tuck their inside edges under the pour.
  const apron = [
    [-25.6, 7.21],
    [-21.3, 7.21],
    [-21.3, 17.83],
    [-29.65, 17.83],
    [-30.8, 17.3],
    [-31.34, 16.2],
    [-31.34, 11.05],
    [-30.69, 9.83],
    [-31.55, 9.2],
    [-32, 8.1],
    [-32, 3.48],
    [-31.34, 2.26],
    [-30.16, 1.73],
    [-27.5, 1.73],
    [-26.35, 2.24],
    [-25.6, 3.46],
  ]
    .reverse()
    .flatMap(([u, v]) => point(u, v))
  pour(apron, y - 0.96, 0xccc8bc)
  barrier(solids, apron)
  for (let i = 0; i < 6; i++) {
    const h = (6 - i) * (0.96 / 7)
    box(shell, -23.52, y - 0.97 + h / 2, 7.39 + i * 0.32, 2.74, h + 0.02, 0.32, 0xd4d1c7)
  }
  for (const [u, v, w] of [
    [-16.85, -6.06, 1.73],
    [-4.37, -4.67, 2.06],
  ]) {
    box(shell, u, y + 0.044, v, w, 0.09, 1.68, 0x735640)
    for (const side of [-1, 1])
      box(shell, u + side * w * 0.25, y + 0.098, v, w * 0.47, 0.037, 1.56, side === 1 ? 0xb18963 : 0x977755)
  }
  // Short starter cages and stacked steel visible on the exposed deck.
  // Keep a clear 4.8 m square centred on the crane footing.
  for (const [u, v] of [
    [-24.9, -7.9],
    [-18, -7.9],
    [-9.5, -7.9],
    [0.12, -7.9],
    [3.07, 3.23],
    [0.75, 9.8],
    [0.75, 17.4],
    [-7.1, 19.13],
    [-15, 19.13],
    [-20.7, 19.13],
  ]) {
    for (const i of [-1, 1])
      for (const j of [-1, 1]) box(fine, u + i * 0.107, y + 0.42, v + j * 0.107, 0.032, 0.84, 0.032, rust)
    for (const h of [0.25, 0.64]) {
      const corner = (i: number, j: number): V => deck.at(u + i * 0.13, y + h, v + j * 0.13)
      for (const side of [-1, 1]) {
        const a = corner(side, side),
          b = corner(-side, side),
          c = corner(-side, -side)
        const up = ([x, y, z]: V): V => [x, y + 0.023, z]
        fine.quad(b, a, up(a), up(b), iron)
        fine.quad(c, b, up(b), up(c), iron)
      }
    }
  }
  for (const [u, v] of [
    [-17.6, 14],
    [-7.4, 13.9],
  ]) {
    for (const j of [-1, 1]) box(shell, u + j * 1.6, y + 0.056, v, 0.16, 0.112, 1.12, 0x9e815e)
    for (let j = -2; j <= 2; j++)
      box(shell, u, y + 0.185, v + j * 0.18, 4.82, 0.146, 0.125, j % 2 ? iron : 0x696b63)
  }
}

// Two strips meet at the dogleg in the south boundary. Keep the pale
// hardstanding on the road side and the darker stripped soil at the rear.
function yard({ shell }: Model, streets: Streets) {
  const rand = random(573)
  // Share front row vertices with the short ramp to the public walk.
  // Two compressed wheel paths fade into the manoeuvring area.
  const cross = [0, 3, 6, entry - 3.1, entry - 1, entry, entry + 1, entry + 3.1, 18, 21, 24, 27, 30, 33, 36, length]
  let last: number[] = []
  for (let j = 0; j <= 20; j++) {
    const row: number[] = []
    for (let i = 0; i < cross.length; i++) {
      const f = j / 20,
        t = cross[i] / length
      const coord = (k: number) =>
        mix(mix(a[k], e[k], f), j < 10 ? mix(b[k], c[k], 2 * f) : mix(c[k], d[k], 2 * f - 1), t)
      const x = coord(0),
        z = coord(1)
      const drive = Math.abs(cross[i] - entry)
      const colour =
        j <= 3 && drive < 3.2
          ? drive > 0.5 && drive < 1.5
            ? 0xb29575
            : 0xd5c4a7
          : j < 4 && cross[i] >= 18
            ? 0xc4b599
            : j < 5
              ? 0xb6997a
              : 0x9b805f
      row.push(shell.vertex([x, streets.surface(x, z) + 0.033, z], colour, 0, 0, 0.79 + 0.21 * rand()))
      if (!j && drive < 3.2) {
        const [px, pz] = front.point(cross[i], -0.71)
        last[i] = shell.vertex([px, streets.surface(px, pz) + 0.013, pz], colour)
      }
      if (i && last[i - 1] !== undefined && last[i] !== undefined) {
        shell.triangle(last[i - 1], row[i - 1], last[i])
        shell.triangle(last[i], row[i - 1], row[i])
      }
    }
    last = row
  }
}

function boundary({ shell }: Model, streets: Streets, solids: Solid[]) {
  const ring = [b, c, d, e, a].flat()
  barrier(solids, ring)
  edges(
    ring,
    (x, z, xx, zz) => {
      const w = Math.hypot(xx - x, zz - z),
        ux = (xx - x) / w,
        uz = (zz - z) / w
      const { point, at, box } = axes(x, z, ux, uz)
      const n = Math.ceil(w / 6.5)
      for (let i = 0; i < n; i++) {
        const u = (w * (i + 0.5)) / n,
          y = streets.surface(...point(u, 0))
        // The piers close both ends. Shade down to the stripped earth.
        for (const sign of [-1, 1]) {
          const l = u - (sign * w) / (2 * n),
            r = u + (sign * w) / (2 * n),
            offset = -sign * 0.095
          shell.quad(
            at(r, y - 0.36, offset),
            at(l, y - 0.36, offset),
            at(l, y + 1.66, offset),
            at(r, y + 1.66, offset),
            0xd8d1c2,
            1,
            1,
            0,
            0,
            0.56,
            1,
          )
        }
        box(shell, u, y + 1.7, 0, w / n, 0.08, 0.235, 0xe7e1d5)
        box(shell, (i * w) / n, y + 0.69, 0, 0.25, 2.15, 0.25, 0xc5bda9)
      }
    },
    false,
  )
  front.box(shell, 0, streets.surface(...a) + 0.68, 0, 0.25, 2.15, 0.25, 0xc5bda9)
}

function cabins({ shell, fine }: Model, streets: Streets, solids: Solid[]) {
  const { point, box, panel } = front
  // Two parallel 6 x 2.45 m prefabs. Shift both tails back from the
  // pavement with the fence. Each rests level on a separate steel skid.
  for (const u of [3.68, 6.54]) {
    const y = streets.surface(...point(u, 0.53)) + 0.16
    const paint = u < 5 ? 0x57748a : 0xb4bfbd
    barrier(
      solids,
      [point(u - 1.19, 0.53), point(u + 1.19, 0.53), point(u + 1.19, 6.53), point(u - 1.19, 6.53)].flat(),
    )
    box(shell, u, y - 0.19, 3.53, 2.36, 0.38, 5.89, iron)
    box(shell, u, y + 1.28, 3.53, 2.45, 2.56, 6, 0xe8e5db)
    box(shell, u, y + 2.644, 3.53, 2.56, 0.168, 6.14, paint, true)
    for (const i of [-1, 1]) {
      for (const j of [-1, 1]) box(shell, u + i * 1.2, y + 1.28, 3.53 + j * 2.979, 0.115, 2.56, 0.115, paint)
      for (let k = 0; k < 3; k++) box(fine, u + i * (0.18 + 0.39 * k), y + 2.745, 3.53, 0.052, 0.034, 5.91, zinc)
    }
    for (let j = -4; j <= 4; j++) panel(fine, u + j * 0.225, y + 0.05, 0.523, 0.022, 2.5, 0xb8bab1)
    // Security grille outside the high sliding window.
    box(shell, u, y + 1.65, 0.493, 1.46, 1.06, 0.106, paint)
    panel(shell, u, y + 1.19, 0.436, 1.31, 0.91, 0x374950)
    for (let j = -4; j <= 4; j++) panel(fine, u + j * 0.143, y + 1.17, 0.411, j === 0 ? 0.055 : 0.023, 0.97, zinc)
    for (const h of [1.19, 2.08]) box(fine, u, y + h, 0.396, 1.42, 0.036, 0.052, iron)
  }
  // Office door and steps facing the vehicle entrance.
  const y = streets.surface(...point(6.54, 0.53)) + 0.16
  box(shell, 7.79, y + 1.09, 2.13, 0.09, 2.18, 1.02, iron)
  box(shell, 7.85, y + 1.065, 2.13, 0.04, 2.13, 0.89, 0xcdcec4)
  box(fine, 7.89, y + 1.02, 1.81, 0.078, 0.038, 0.17, iron)
  box(shell, 8.06, y - 0.14, 2.13, 0.65, 0.25, 1.21, zinc)
}

function roadside({ shell, fine }: Model, streets: Streets) {
  const { point, at, box, panel } = front
  const grade = (u: number) => streets.surface(...point(u, 0))
  // Galvanised temporary panels above a low, solid kickboard. The
  // openings keep the works legible from the public walk and a car seat.
  const half = 3.1
  for (const [l, r] of [
    [0, entry - half],
    [entry + half, length],
  ]) {
    const n = Math.ceil((r - l) / 3.55),
      w = (r - l) / n
    for (let i = 0; i < n; i++) {
      const u = l + (i + 0.5) * w,
        y = grade(u)
      box(shell, u, y + 0.34, 0, w, 1.07, 0.061, 0xb4bab5)
      panel(shell, u, y + 0.01, -0.034, w, 0.15, 0x827e72)
      for (const h of [0.9, 1.96]) box(shell, u, y + h, 0, w, 0.054, 0.067, zinc)
      for (let j = 1; j < 16; j++) {
        const s = l + i * w + (w * j) / 16
        panel(fine, s, y + 0.91, 0, 0.016, 1.04, 0x696f6e)
        if (j % 2 === 0) panel(fine, s, y - 0.05, -0.037, 0.042, 0.915, 0x949d9a)
      }
      for (let j = 1; j <= 6; j++) panel(fine, u, y + 0.917 + j * 0.145, -0.009, w, 0.014, 0x6d7776)
    }
    for (let i = 0; i <= n; i++) {
      const u = l + i * w,
        y = grade(u)
      box(shell, u, y + 0.98, 0, 0.097, 2.1, 0.097, iron)
      box(shell, u, y + 0.084, 0.04, 0.35, 0.205, 0.38, 0x8b8679)
    }
  }
  const y = grade(entry) + 0.16
  for (const side of [-1, 1]) {
    const u = entry + (side * half) / 2
    box(shell, u, y + 0.54, 0, 3.06, 1.08, 0.066, blue, true)
    for (const h of [0.05, 1.1, 1.94]) box(shell, u, y + h, 0, 3.08, 0.077, 0.122, iron, true)
    for (let j = -1; j <= 1; j++) box(shell, u + j * 1.486, y + 0.986, 0, 0.076, 1.95, 0.129, iron)
    for (let j = -9; j <= 9; j++) {
      const s = u + j * 0.15
      panel(fine, s, y + 0.092, -0.037, 0.038, 0.954, 0x537688)
      if (j) panel(shell, s, y + 1.13, 0, 0.025, 0.778, zinc)
    }
    const start = u + side * 1.46,
      end = u - side * 1.46
    fine.quad(
      at(start, y + 1.145, -0.045),
      at(end, y + 1.83, -0.045),
      at(end, y + 1.895, -0.045),
      at(start, y + 1.21, -0.045),
      iron,
    )
    for (const h of [0.26, 1.72]) box(fine, start + side * 0.052, y + h, -0.084, 0.241, 0.103, 0.075, zinc)
    for (const off of [-1.17, 1.17]) panel(fine, u + off, y + 0.88, -0.048, 0.28, 0.09, 0xf2d591)
  }
  box(fine, entry, y + 1.13, -0.09, 0.46, 0.075, 0.074, zinc)
  box(fine, entry, y + 1.04, -0.129, 0.102, 0.124, 0.064, 0xb18a48)
  // Wordless warning plate on the fixed panel beside the opening.
  const u = entry + half + 0.61
  box(shell, u, y + 1.11, -0.039, 0.62, 0.68, 0.048, 0xe9e5d8, true)
  for (const [size, col, depth] of [
    [0.27, iron, -0.069],
    [0.22, 0xf2bb36, -0.074],
  ]) {
    const vertex = (du: number, h: number) => fine.vertex(at(u + du, y + 1.05 + h, depth), col)
    fine.triangle(vertex(size, -0.16), vertex(-size, -0.16), vertex(0, (0.31 * size) / 0.27))
  }
  panel(fine, u, y + 1.045, -0.08, 0.043, 0.17, iron)
  panel(fine, u, y + 0.969, -0.08, 0.043, 0.044, iron)
}

// Steel bundles and packs of formwork laid out along the pale staging
// strip south of the gate. Keep the haul route between the cabins and slab.
function supplies({ shell, fine }: Model, streets: Streets, solids: Solid[]) {
  const { point, box } = front
  for (const [u, v, w, depth, h] of [
    [21.5, 6.7, 5.8, 1.6, 0.72],
    [27.4, 3.5, 5.67, 1.43, 0.49],
    [32.8, 6.5, 2.44, 3.43, 1.23],
    [6, 11.68, 4.8, 1.62, 0.85],
  ]) {
    const y = streets.surface(...point(u, v))
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].flatMap(([i, j]) => point(u + i * w * 0.5, v + j * depth * 0.5))
    barrier(solids, corners)
    const steel = h < 0.8
    box(shell, u, y + h / 2 - 0.06, v, w, h + 0.12, depth, steel ? 0x63696a : 0xb88b58)
    for (let i = 0; i < 6; i++)
      box(
        fine,
        u,
        y + h + 0.041,
        v + depth * ((i + 0.5) / 6 - 0.5),
        w,
        0.082,
        depth * 0.141,
        steel ? zinc : 0xd4ae7f,
      )
    for (const i of [-1, 1]) box(shell, u + w * i * 0.34, y + h * 0.5, v, 0.085, h + 0.21, depth + 0.046, iron)
  }
}

export function sur(m: Model, streets: Streets, solids: Solid[]) {
  yard(m, streets)
  concrete(m, streets, solids)
  boundary(m, streets, solids)
  cabins(m, streets, solids)
  roadside(m, streets)
  supplies(m, streets, solids)
}
