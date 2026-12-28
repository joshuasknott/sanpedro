import type { Model } from '../arcada/model.ts'
import { mix } from '../math.ts'
import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'

// DGC parcel 231. Obra derivada de IGN PNOA MA, July 2025, CC BY 4.0 scne.es.
// Join the existing Calle 4 post to the Calle 8 divider, turning behind
// the separate transformer plot. Gate heights and joinery are inferred.
export const esquinaFront = [-1640.38, 1072.11, -1617.38, 1055.16, -1608.93, 1057.1, -1608.28, 1071.71]
type Point = [number, number]
function section(i: number) {
  const [x, z, bx, bz] = esquinaFront.slice(i, i + 4)
  const length = Math.hypot(bx - x, bz - z),
    ux = (bx - x) / length,
    uz = (bz - z) / length
  // Distance along the boundary and offset towards the street.
  const point = (u: number, d = 0): Point => [x + ux * u + uz * d, z + uz * u - ux * d]
  return { length, ux, uz, point }
}

const east = section(4).point
// The public walk starts 1.00–1.02 m out from this wall. End both
// private thresholds just short of the paving, including the bend.
const apron = 0.99
// Matching cross sections along the drive. The first pair meets the
// limestone tread of the villa, the third is the turn into the side path.
const drive: Point[][] = [
  [
    [-1615.28, 1056.37],
    [-1616.785, 1061.079],
  ],
  [
    [-1613.32, 1056.85],
    [-1614.264, 1062.275],
  ],
  [
    [-1612.35, 1057.12],
    [-1612.3, 1062.36],
  ],
  [
    [-1610.51, 1057.44],
    [-1610.26, 1062.36],
  ],
  [east(0.61), east(5.21)],
  [east(0.61, apron), east(5.21, apron)],
]
const path: Point[][] = [
  [drive[2][1], drive[3][1]],
  [
    [-1612.1, 1066.96],
    [-1610.07, 1066.96],
  ],
  [
    [-1612.02, 1068.54],
    [-1610, 1068.54],
  ],
]
const landing: Point[][] = [
  [path[1][1], path[2][1]],
  [east(9.81), east(11.36)],
  [east(9.81, apron), east(11.36, apron)],
]

export const esquinaPaving = [
  ...drive.map(([a]) => a),
  drive[5][1],
  drive[4][1],
  drive[3][1],
  ...landing.map(([a]) => a),
  ...landing.map(([, b]) => b).reverse(),
  path[2][0],
  path[1][0],
  drive[2][1],
  drive[1][1],
  drive[0][1],
].flat()

function paving({ shell }: Model, streets: Streets) {
  const slabs = [0xe1dacb, 0xe5dfd3, 0xe7e0d1, 0xe3ddcf, 0xe4ded0]
  function patch([a, b]: Point[], [c, d]: Point[], cols: number, rows: number, lip = false) {
    function corner(i: number, j: number): V {
      const u = i / cols,
        v = j / rows
      const x = mix(mix(a[0], b[0], v), mix(c[0], d[0], v), u)
      const z = mix(mix(a[1], b[1], v), mix(c[1], d[1], v), u)
      return [x, streets.surface(x, z) + 0.016, z]
    }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const tint = lip ? 0xc5bdaa : slabs[(i * 3 + j * j + j) % slabs.length]
        shell.quad(corner(i, j + 1), corner(i + 1, j + 1), corner(i + 1, j), corner(i, j), tint)
      }
  }
  for (let i = 1; i < drive.length; i++) patch(drive[i - 1], drive[i], [3, 1, 2, 2, 1][i - 1], 5, i === 5)
  // Transpose the grid at the two bends so slab edges share vertices.
  patch([path[0][0], path[1][0]], [path[0][1], path[1][1]], 2, 5)
  patch([path[1][0], path[2][0]], [path[1][1], path[2][1]], 2, 2)
  patch(landing[0], landing[1], 2, 2)
  patch(landing[1], landing[2], 1, 2, true)
}

const white = 0xfffdf8,
  stone = 0xe4d8c2,
  metal = 0x313b3c
export function esquina(m: Model, streets: Streets, solids: { x: number; z: number; r: number }[]) {
  paving(m, streets)
  const { shell, fine } = m
  for (const i of [0, 2, 4]) {
    const { point, length, ux, uz } = section(i)
    const grade = (u: number) => streets.surface(...point(u))
    const at = (u: number, y: number, d: number): V => {
      const [x, z] = point(u, d)
      return [x, y, z]
    }
    function block(
      batch: Model['shell'],
      u: number,
      y: number,
      d: number,
      w: number,
      h: number,
      depth: number,
      color: number,
      bottom = false,
    ) {
      const [x, z] = point(u, d)
      batch.box(x, y, z, w, h, depth, color, ux, uz, bottom)
    }
    function panel(u: number, y: number, d: number, w: number, h: number, color: number) {
      const l = u - w / 2,
        r = u + w / 2
      fine.quad(at(r, y, d), at(l, y, d), at(l, y + h, d), at(r, y + h, d), color)
    }
    function post(u: number, w: number, top: number, cap = true) {
      const foot = grade(u) - 0.16
      block(shell, u, (foot + top) / 2, 0, w, top - foot, 0.41, white)
      if (cap) block(shell, u, top + 0.035, 0, w + 0.07, 0.07, 0.48, stone, true)
    }
    // Level coping steps with the gradient. Recess the foot of the
    // render behind a projecting course of local stone.
    function bay(l: number, r: number) {
      const u = (l + r) / 2,
        top = grade(u) + 1.84,
        foot = Math.min(grade(l), grade(r)) - 0.15
      block(shell, u, (foot + top) / 2, 0, r - l, top - foot, 0.24, white)
      block(shell, u, top + 0.03, 0, r - l, 0.06, 0.32, stone, true)
      panel(u, top - 0.043, 0.124, r - l, 0.043, 0xb9b3a5)
      const sill = top - 1.57
      shell.quad(
        at(r, foot, 0.14),
        at(l, foot, 0.14),
        at(l, sill, 0.14),
        at(r, sill, 0.14),
        0xd5c9b4,
        0,
        sill - foot,
        -1,
        foot - sill,
        0.53,
        1,
      )
      shell.quad(
        at(l, sill, 0.14),
        at(l, sill + 0.016, 0.119),
        at(r, sill + 0.016, 0.119),
        at(r, sill, 0.14),
        stone,
      )
    }

    // Closed gates share the boundary collision run. The existing estate
    // walls supply both end posts. Include each bend only once.
    const n = Math.ceil(length / 0.54)
    for (let j = 1; j <= n; j++) {
      if (i === 4 && j === n) break
      const [x, z] = point((j * length) / n)
      solids.push({ x, z, r: 0.29 })
    }
    if (i !== 4) {
      const bays = Math.ceil(length / 4.2)
      for (let j = 1; j <= bays; j++) {
        const end = (j * length) / bays
        bay(((j - 1) * length) / bays, end)
        post(end, j === bays ? 0.46 : 0.34, grade(end) + 1.99)
      }
      continue
    }

    // Calle 8. A sliding gate with folded aluminium blades, a shadow
    // gap under each return and an open transom above the privacy sheet.
    const car = 2.925,
      base = Math.max(grade(0.765), grade(5.085)) + 0.065
    bay(0, 0.55)
    for (const u of [0.555, 5.295]) post(u, 0.42, base + 2.01)
    bay(5.295, 9.75)
    bay(11.47, length)
    block(shell, car, base + 0.775, -0.047, 4.32, 1.55, 0.066, 0x202a2b, true)
    for (const u of [0.815, car, 5.035]) block(shell, u, base + 0.965, -0.06, 0.096, 1.93, 0.124, metal)
    for (let j = 0; j < 15; j++) {
      const y = base + j * 0.129,
        l = 0.79,
        r = 5.06
      shell.quad(at(r, y, 0.057), at(l, y, 0.057), at(l, y + 0.103, 0.026), at(r, y + 0.103, 0.026), metal)
      shell.quad(
        at(r, y + 0.103, 0.026),
        at(l, y + 0.103, 0.026),
        at(l, y + 0.103, -0.022),
        at(r, y + 0.103, -0.022),
        0x586260,
      )
    }
    block(shell, car, base + 1.934, 0, 4.32, 0.06, 0.135, metal, true)

    // Separate, sheltered oak wicket matching the villa entrance.
    const walk = 10.61,
      y = Math.max(grade(10), grade(11.22)) + 0.052
    for (const u of [9.75, 11.47]) post(u, 0.5, y + 2.25, false)
    block(shell, walk, y + 2.32, 0.055, 2.43, 0.14, 1.15, metal, true)
    block(shell, walk, y + 2.236, 0.055, 2.32, 0.028, 1.04, 0xa77c54, true)
    block(shell, walk, y + 1.1, -0.055, 1.22, 2.2, 0.103, metal, true)
    const oak = [0xb38457, 0xa5744d, 0xa77c54, 0xb7875e]
    for (let j = 0; j < 9; j++) panel(walk + (j - 4) * 0.124, y + 0.048, 0.006, 0.116, 2.1, oak[j % 4])
    for (const h of [0.73, 1.41]) block(fine, walk + 0.41, y + h, 0.054, 0.029, 0.029, 0.106, metal)
    block(fine, walk + 0.41, y + 1.07, 0.107, 0.035, 0.79, 0.034, 0xbe9b69, true)
    // Flush letter slot and video entry panel set into opposite piers.
    block(fine, 9.75, y + 1.125, 0.216, 0.39, 0.145, 0.044, metal, true)
    panel(9.75, y + 1.12, 0.24, 0.31, 0.034, 0x151d20)
    block(fine, 11.47, y + 1.365, 0.225, 0.16, 0.34, 0.062, metal, true)
    panel(11.47, y + 1.388, 0.259, 0.134, 0.112, 0x162122)
    panel(11.47, y + 1.426, 0.262, 0.042, 0.042, 0x647980)
    panel(11.47, y + 1.24, 0.259, 0.087, 0.037, 0xd4c7b4)
  }
}
