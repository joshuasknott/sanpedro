import * as THREE from 'three'
import { Batch, arc, between, sum } from '../car/geometry.ts'
import type { V } from '../car/geometry.ts'

// Pattern dimensions in mm, in the wheel frame at three o'clock. +Z faces
// the driver. Mirror the finished right hand, including all the tailoring.
const hide = 0x59392c,
  worn = 0x724a35,
  gusset = 0x352423
const cord = 0x281918,
  thread = 0xdaab75
export const wrist: V = [205, -45, 87]

type Station = [z: number, x: number, y: number, depth: number, breadth: number, tint: number]

// As the hand closes, the knuckles fall away towards the little finger.
// These sections cup the rim before opening into the heel of the palm.
const palm: Station[] = [
  [0, 201, -1, 5, 31, gusset],
  [5, 201.5, -1, 8, 37, hide],
  [11, 202, -1, 11, 40, worn],
  [17, 200, -2, 13, 41, hide],
  [22, 198, -3, 15, 42, worn],
  [28, 195, -5, 18, 42, hide],
  [36, 192, -9, 22, 41, hide],
  [45, 190, -15, 25, 40, hide],
  [54, 191, -22, 26, 38, hide],
  [63, 194, -30, 26, 36, worn],
  [70, 197, -35, 25, 35, hide],
  [75, 199, -38, 25, 34, gusset],
  [78, 201, -40, 26, 34, hide],
  [84, 204, -44, 25, 33, gusset],
  [94, 208, -50, 24, 30, cord],
]
const cuff: Station[] = [
  [78, 201, -40, 24, 32, cord],
  [79, 201, -40, 28, 36, gusset],
  [81, 202, -41, 29, 37, worn],
  [84, 203, -43, 28, 36, hide],
  [94, 208, -49, 29, 36, hide],
  [97, 209, -51, 30, 37, worn],
  [99, 210, -52, 29, 36, gusset],
  [100, 210, -52, 24, 30, cord],
  [97, 209, -51, 16, 22, cord],
]

function section(rows: Station[], i: number, u: number, lift = 0): V {
  const [z, x, y, a, b] = rows[i]
  const [c, s] = arc(u, 0.87)
  const slope = Math.max(0, 1 - z / 65)
  const height = y + (b + lift) * s
  const scallop = (1 - Math.cos((height + 1) * 0.31)) * slope
  return [x + (a + lift + (c > 0 ? scallop : 0)) * c - slope * (0.004 * height ** 2 - 0.04 * height), height, z]
}

// Follow the actual faceted surface rather than floating thread over a curve.
function stitch(b: Batch, a: V, d: V, n: number) {
  for (let i = 0; i < n; i++) {
    const p = between(a, d, (i + 0.1) / n),
      q = between(a, d, (i + 0.84) / n)
    b.tube((t) => between(p, q, t), 1, 0.53, thread, 4)
  }
}

function tailoring(b: Batch) {
  const facets = 32
  for (const rows of [palm, cuff]) {
    const index = (v: number) => Math.round(v * (rows.length - 1))
    b.grid(
      facets,
      rows.length - 1,
      (u, v) => section(rows, index(v), u),
      false,
      (u, v) => (u > 0.36 && u < 0.77 && rows === palm ? gusset : rows[index(v)][5]),
      true,
    )
  }
  // Saddle seam over the index metacarpal, with two rows of waxed thread.
  const edge = (i: number, side: number) =>
    between(section(palm, i, 9 / facets, 0.8), section(palm, i, 10 / facets, 0.8), 0.5 + side * 0.26)
  b.tube((t) => edge(2 + Math.round(t * 10), 0), 10, 0.64, cord, 5)
  for (let i = 2; i < 12; i++)
    for (const s of [-1, 1]) {
      stitch(b, edge(i, s), edge(i + 1, s), i < 5 ? 1 : 2)
    }
  // Bound edges of the wrist strap and a recessed brass press stud.
  for (let i = 3; i < 19; i++)
    for (const j of [3, 4]) {
      stitch(b, section(cuff, j, i / facets, 0.45), section(cuff, j, (i + 1) / facets, 0.45), 2)
    }
  const centre = section(cuff, 4, 10 / facets, -1)
  const orient = ([x, y, z]: V): V =>
    sum(centre, [x - 0.29 * y, 0.36 * x + 0.85 * y - 0.48 * z, 0.48 * y + 0.87 * z - 4])
  b.oval([0, 0, 0], [7, 2.8, 7], cord, 1, 14, 5, orient)
  b.oval([0, 1.5, 0], [5.6, 2.5, 5.6], 0xaf8050, 1, 14, 5, orient)
  b.oval([0, 3.3, 0], [4.2, 1, 4.2], 0x634630, 1, 12, 4, orient)
}

function fingers(b: Batch) {
  // Each row is a flexion angle, half breadth and dorsal thickness.
  // A pinched crease either side of each joint breaks up the silhouette.
  const rows = [
    [-0.62, 8, 8],
    [-0.41, 10, 9.7],
    [-0.21, 10.5, 9.9],
    [0.03, 10, 9.8],
    [0.26, 9.7, 9.7],
    [0.48, 9.4, 9],
    [0.63, 9.8, 10.1],
    [0.77, 9.7, 10.3],
    [0.91, 9, 9],
    [1.15, 9, 9.3],
    [1.39, 8.6, 8.5],
    [1.55, 8.7, 9],
    [1.72, 8.4, 8.6],
    [1.97, 8, 8.2],
    [2.18, 7.5, 7.4],
    [2.32, 5.8, 5.5],
    [2.41, 0, 0],
  ]
  for (let finger = 0; finger < 4; finger++) {
    const scale = [1, 1.025, 0.975, 0.875][finger]
    const length = [0.98, 1, 0.96, 0.86][finger]
    const index = (v: number) => Math.round(v * (rows.length - 1))
    b.grid(
      10,
      rows.length - 1,
      (u, v) => {
        const [angle, width, depth] = rows[index(v)]
        const [c, s] = arc(u, 0.89)
        const a = angle * length
        const y = [30, 9, -12, -31][finger] + s * width * scale - 2 * v
        const r = 171 + (21.6 + scale * (9.8 + c * depth)) * Math.cos(a)
        return [Math.sqrt(r * r - y * y), y, -(23.4 + scale * (9.65 + c * depth)) * Math.sin(a)]
      },
      true,
      (u, v) =>
        u > 0.23 && u < 0.77 ? gusset : [5, 8, 10].includes(index(v)) ? 0x422921 : index(v) === 6 ? worn : hide,
      true,
    )
  }
}

// The thumb opposes the fingers across the face of the rim. Keep its pad
// forward of the spoke pads, even when the wheel slips through the hand.
const thumb: Station[] = [
  // Here the first coordinate runs along Y and the third is Z.
  [-37, 187, 55, 9, 9, gusset],
  [-28, 182, 52, 17, 14, gusset],
  [-16, 176, 48, 21, 17, hide],
  [-5, 169, 45, 20, 16, hide],
  [5, 162, 42, 18, 15, worn],
  [14, 156, 39, 15, 14, hide],
  [20, 153, 38, 13, 13, hide],
  [25, 151, 37, 12, 12, gusset],
  [28, 150, 37, 12.5, 12.5, hide],
  [32, 149, 36, 12.3, 12, worn],
  [40, 148, 35, 11.5, 11, hide],
  [47, 148, 34, 10, 10, hide],
  [51, 148, 33, 8, 8, hide],
  [54, 149, 32, 5, 5, worn],
  [55, 149, 32, 0, 0, gusset],
]
function opposition(b: Batch) {
  const point = (i: number, u: number, lift = 0): V => {
    const [y, x, z, w, d] = thumb[i],
      [c, s] = arc(u, 0.9)
    return [x + (w + lift) * c, y, z + (d + lift) * s]
  }
  const index = (v: number) => Math.round(v * (thumb.length - 1))
  b.grid(
    20,
    thumb.length - 1,
    (u, v) => point(index(v), u),
    true,
    (u, v) => (u > 0.5 ? gusset : thumb[index(v)][5]),
    true,
  )
  b.tube((t) => point(2 + Math.round(t * 11), 0.45, 0.3), 11, 0.65, cord, 5)
  for (let i = 2; i < 13; i++) stitch(b, point(i, 0.4, 0.42), point(i + 1, 0.4, 0.42), i < 5 ? 3 : i < 11 ? 2 : 1)
  // Punched ventilation holes in the thumb panel, following the same loft.
  for (const j of [4, 5, 6])
    for (const i of [3, 4, 5, 6, 9, 10, 11]) {
      const local = (u: number, v: number) =>
        between(
          between(point(i, j / 20, 0.34), point(i, (j + 1) / 20, 0.34), u),
          between(point(i + 1, j / 20, 0.34), point(i + 1, (j + 1) / 20, 0.34), u),
          v,
        )
      b.grid(
        6,
        1,
        (u, v) => {
          const [c, s] = arc(u)
          return local(0.5 + 0.28 * c * v, 0.5 + (1.15 * s * v) / (thumb[i + 1][0] - thumb[i][0]))
        },
        false,
        0x1d1311,
        true,
      )
    }
}

export function glove() {
  const b = new Batch()
  fingers(b)
  tailoring(b)
  opposition(b)
  const geo = b.build()
  const pos = geo.getAttribute('position')
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    uv[i * 2] = (x - 0.61 * z) / 78
    uv[i * 2 + 1] = (y - 0.76 * z) / 78
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geo.scale(0.001, 0.001, 0.001)
  // Ease the fingertips away from the hidden quadrant while sliding.
  const release = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const back = THREE.MathUtils.smoothstep(-pos.getZ(i), 0, 0.018)
    const curl = 1 - THREE.MathUtils.smoothstep(pos.getX(i), 0.156, 0.198)
    release[i * 3] = -0.003 * back * curl
    release[i * 3 + 2] = -0.0045 * back
  }
  geo.morphTargetsRelative = true
  geo.morphAttributes.position = [new THREE.BufferAttribute(release, 3)]
  return geo
}

// Match the exterior driver's short sleeves and warm skin. The wrist
// disappears under the binding. Local +Z runs from wrist to elbow.
export function forearm() {
  const b = new Batch()
  const rows = [
    [-9, 19, 16, 0x673721],
    [1, 26, 22, 0x86482f],
    [16, 27, 23, 0xad694b],
    [30, 29, 24, 0xc18460],
    [52, 31, 27, 0xc98964],
    [84, 36, 31, 0xc98964],
    [127, 41, 37, 0xc98964],
    [156, 44, 40, 0xc98964],
    [202, 42, 39, 0xbd7954],
    [231, 37, 36, 0xb17353],
  ]
  const index = (v: number) => Math.round(v * (rows.length - 1))
  b.grid(
    20,
    rows.length - 1,
    (u, v) => {
      const [z, w, d] = rows[index(v)],
        [c, s] = arc(u)
      return [c * w, s * d, z]
    },
    false,
    (_, v) => rows[index(v)][3],
    true,
  )
  return b.build().scale(0.001, 0.001, 0.001)
}
