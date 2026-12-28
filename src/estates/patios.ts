import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import type { Work } from './finishes.ts'
import type { Solid } from './layout.ts'

// Calle 3 · IGN PNOA MA, July 2025, scne.es (CC BY 4.0), and DGC.
// Rectified on the pool edges. u runs along the terraces, d towards
// the street. Paving cuts under the balconies and furniture are estimates.
// Keep the rings usable without the renderer in cover and footstep code.
const c = Math.cos(0.283),
  s = Math.sin(0.283)
const site = (u: number, d: number) => [-625 + c * u - s * d, 1100 + s * u + c * d]
type Point = (u: number, d: number, h: number) => V

// [left, right, depth] at each cross section. The walk jogs around
// the date palm, ending before the planted inside face of the wall.
type Row = [number, number, number]
const stone = 0xf1e6d5
type Paving = { rows: Row[]; tint: number; join?: 'sides' | 'left' | 'head' } | { rows: Row[]; landing: true }
const paths: Paving[] = [
  {
    rows: [
      [-14.55, -5.97, 1.16],
      [-14.55, -5.97, 2.91],
    ],
    tint: stone,
  },
  {
    rows: [
      [-5.97, -1.14, 1.16],
      [-5.97, -1.14, 2.13],
    ],
    tint: 0xe0cfb6,
    join: 'sides',
  },
  {
    rows: [
      [-2.88, -1.14, 2.13],
      [-2.82, -1.14, 6.75],
      [-2.54, -0.97, 9.86],
      [-2.72, -1.14, 12.42],
      [-3.66, -2.08, 16.16],
      [-3.66, -2.08, 17.36],
    ],
    tint: 0xd5bfa4,
    join: 'head',
  },
  {
    rows: [
      [-1.14, 7.96, -0.18],
      [-1.14, 7.96, 3.59],
    ],
    tint: stone,
  },
  {
    rows: [
      [7.96, 13.46, -4.21],
      [7.96, 13.46, 2.84],
      [7.96, 12.68, 3.59],
    ],
    tint: 0xf4e7d1,
    join: 'left',
  },
  {
    rows: [
      [9.08, 12.64, 15.23],
      [9.08, 12.64, 17.01],
    ],
    landing: true,
  },
  {
    rows: [
      [22.43, 23.31, -4.33],
      [22.64, 23.55, 3.96],
      [22.61, 23.53, 8.7],
      [23.45, 24.27, 14.06],
    ],
    tint: 0xf3e9da,
  },
]
export const patioRings: number[][] = paths.map(({ rows }) => [
  ...rows.flatMap(([u, , d]) => site(u, d)),
  ...rows
    .slice()
    .reverse()
    .flatMap(([, u, d]) => site(u, d)),
])
// Keep the existing ground texture on the three lawns and the shared
// strip beyond the hedges. Only suppress rough grass and litter.
export const patioLawns: number[][] = [
  [
    ...site(-23, -4.9),
    ...site(-14.6, 1),
    ...site(-1.25, 0.92),
    ...site(-1.25, -0.25),
    ...site(7.89, -0.25),
    ...site(7.89, -4.28),
    ...site(13.52, -4.28),
    ...site(13.52, -6.43),
    ...site(16.2, -6.43),
    ...site(18.58, -8.35),
    ...site(18.7, -12.31),
    ...site(25.1, -12.31),
    ...site(25.96, 14.7),
    ...site(17, 17.2),
    ...site(3, 21.3),
    ...site(-3.46, 21.3),
    ...site(-23, 5.32),
  ],
]

const depth = 0.045
function pave(m: Work, point: Point, path: Paving, fine: boolean) {
  if ('landing' in path) return landing(m, point, path.rows, fine)
  const { rows, tint, join } = path
  const count = Math.max(1, Math.round((rows[0][1] - rows[0][0]) / 0.89))
  for (let i = 1; i < rows.length; i++) {
    const [l, r, z] = rows[i - 1],
      [a, b, w] = rows[i]
    const n = Math.ceil((w - z) / 0.91)
    const at = (j: number, t: number, h = depth) => {
      const u = l + ((r - l) * j) / count,
        v = a + ((b - a) * j) / count
      return point(u + ((v - u) * t) / n, z + ((w - z) * t) / n, h)
    }
    for (let k = 0; k < n; k++) {
      if (!fine) {
        for (let j = 0; j < count; j++) {
          const shade = (k * 3 + j * 7 + i) % 11
          const color = shade === 0 ? tint - 0x090708 : shade < 4 ? tint - 0x040404 : tint
          m.quad(at(j, k), at(j, k + 1), at(j + 1, k + 1), at(j + 1, k), color)
        }
        // Omit internal skirts where two patches meet.
        for (const j of [0, count]) {
          if (join === 'sides') continue
          let start = k,
            stop = k + 1
          if (!j && join === 'left') stop = Math.min(stop, (n * (-0.18 - z)) / (w - z))
          if (j && join === 'head') start = Math.max(start, (n * (3.59 - z)) / (w - z))
          if (stop > start) m.quad(at(j, start, -0.09), at(j, stop, -0.09), at(j, stop), at(j, start), 0xb39b7e)
        }
      } else {
        // Narrow transverse joints and a recessed channel on long walks.
        if (k)
          for (let j = 0; j < count; j += 4) {
            const e = Math.min(count, j + 4)
            m.quad(
              at(j, k, depth + 0.004),
              at(j, k + 0.012, depth + 0.004),
              at(e, k + 0.012, depth + 0.004),
              at(e, k, depth + 0.004),
              0xb7a893,
            )
          }
        if (count > 2) {
          for (let j = 2; j < count; j += 2)
            m.quad(
              at(j, k, depth + 0.003),
              at(j, k + 1, depth + 0.003),
              at(j + 0.012, k + 1, depth + 0.003),
              at(j + 0.012, k, depth + 0.003),
              0xb7a893,
            )
        } else
          m.quad(
            at(0.08, k, depth + 0.006),
            at(0.08, k + 1, depth + 0.006),
            at(0.122, k + 1, depth + 0.006),
            at(0.122, k, depth + 0.006),
            0x857764,
          )
      }
    }
    if (!fine)
      for (const k of [0, n]) {
        if (k === 0 ? i !== 1 || join === 'head' : i !== rows.length - 1) continue
        for (let j = 0; j < count; j++)
          m.quad(at(j, k, -0.09), at(j + 1, k, -0.09), at(j + 1, k), at(j, k), 0xc3ab91)
      }
  }
}

// Clipped screens follow individual gardens. Breaks at the end of
// the pool divider keep both raised coping edges accessible on foot.
const beds = [
  // u, d, far u, far d, width, height, colour
  [-5.51, 3.33, -5.51, 15.17, 0.89, 1.02, 0x635132],
  [-4.35, 3.29, -4.35, 5.52, 0.92, 0.57, 0x647631],
  [0.02, 4.25, 0.24, 12.57, 0.94, 1.32, 0x375932],
  [0.24, 12.68, -0.64, 16.69, 0.8, 1.14, 0x456432],
  [2.78, 17.74, 8.38, 16.68, 0.67, 0.9, 0x3d602c],
  [14.34, 1.64, 14.34, 8.72, 0.94, 1.31, 0x426739],
  [14.34, 11.68, 14.34, 15.61, 0.78, 0.88, 0x516a32],
  [24.38, 1.74, 24.52, 8.76, 0.8, 1.41, 0x354f2b],
  [24.52, 8.84, 25.19, 13.35, 0.82, 1.32, 0x45632c],
]
const table = [21.26, 12.6]
const seats = [9.91, 10.81]
function disc(u: number, d: number, r: number) {
  const [x, z] = site(u, d)
  return { x, z, r }
}
export const patioSolids: Solid[] = [disc(table[0], table[1], 1.27)]
for (const d of seats) for (const u of [4.6, 5.18, 5.76]) patioSolids.push(disc(u, d, 0.354))
for (const [u, d, x, z, w] of beds) {
  const n = Math.ceil(Math.hypot(x - u, z - d) / (w * 0.81))
  for (let i = 0; i < n; i++)
    patioSolids.push(disc(u + ((x - u) * (i + 0.5)) / n, d + ((z - d) * (i + 0.5)) / n, w * 0.51))
}

// The orthophoto shows a short warm landing almost enclosed by
// planting south of the centre basin. Retain the mapped walking area.
function landing(m: Work, point: Point, rows: Row[], fine: boolean) {
  const [l, r, d] = rows[0],
    z = rows[1][2]
  const p = (u: number, v: number, h = depth) => point(l + u, d + v, h)
  const w = r - l,
    t = z - d
  const band = 0.155
  for (let j = 0; j < 4; j++) {
    const v = band + ((t - 2 * band) * j) / 4,
      b = v + (t - 2 * band) / 4
    const n = j % 2 ? 6 : 5
    const seam = (i: number) => band + Math.min(1, Math.max(0, (i - (j % 2) * 0.5) / 5)) * (w - 2 * band)
    for (let i = 0; i < n; i++) {
      const a = seam(i),
        u = seam(i + 1)
      if (fine) {
        if (i) m.quad(p(a, v, 0.048), p(a, b, 0.048), p(a + 0.011, b, 0.048), p(a + 0.011, v, 0.048), 0x986d50)
        if (j) m.quad(p(a, v, 0.049), p(a, v + 0.01, 0.049), p(u, v + 0.01, 0.049), p(u, v, 0.049), 0xb08668)
      } else
        m.quad(
          p(a, v),
          p(a, b),
          p(u, b),
          p(u, v),
          [0xe9cfa8, 0xe0c299, 0xead9bb, 0xdbbe98, 0xe2cfae][(i * 3 + j) % 5],
        )
    }
  }
  // Mitred limestone sill with a recessed clay course and a thin
  // ceramic accent. Divide it at mortar joints to follow the grade.
  const corners = [
    [0, 0],
    [w, 0],
    [w, t],
    [0, t],
    [0, 0],
  ]
  for (let i = 0; i < 4; i++) {
    const [x, y] = corners[i],
      [a, b] = corners[i + 1]
    const n = i % 2 ? 3 : 6
    const q = (j: number, inset: number, h: number) => {
      const u = x + ((a - x) * j) / n,
        v = y + ((b - y) * j) / n
      return p(u + (1 - (2 * u) / w) * inset, v + (1 - (2 * v) / t) * inset, h)
    }
    if (!fine) {
      m.quad(q(0, 0, -0.115), q(n, 0, -0.115), q(n, 0, 0.067), q(0, 0, 0.067), 0xb48964)
      m.quad(q(0, band, 0.067), q(n, band, 0.067), q(n, band, depth), q(0, band, depth), 0x986949)
    }
    for (let j = 0; j < n; j++) {
      const strip = (o: number, e: number, h: number, k: number, tint: number) =>
        m.quad(q(j, o, h), q(j + 1, o, h), q(j + 1, e, k), q(j, e, k), tint)
      if (!fine) {
        strip(0, band, 0.067, 0.067, j % 2 ? 0xf0dbb6 : 0xe7ceab)
      } else {
        strip(-0.004, -0.004, 0.034, 0.048, 0x8f674d)
        m.tile(q(j, 0.043, 0.072), q(j + 1, 0.043, 0.072), q(j + 1, 0.103, 0.072), q(j, 0.103, 0.072), 0.59)
        if (j)
          m.quad(q(j, 0, 0.075), q(j + 0.018, 0, 0.075), q(j + 0.018, band, 0.075), q(j, band, 0.075), 0x9c795a)
      }
    }
  }
  if (!fine) return
  // Low clusters at the cropped corners, leaving the centre and
  // both through routes open. These are ground cover, not barriers.
  function plant(u: number, v: number, h: number, i: number) {
    for (let j = 0; j < 5; j++) {
      const a = j * 2.4 + i * 3.8
      const sprig = (side: number, k: number) =>
        p(
          u + side * Math.cos(a) - 0.116 * k * Math.sin(a),
          v + side * Math.sin(a) + 0.116 * k * Math.cos(a),
          -0.027 + (h + 0.045 * Math.cos(j)) * k,
        )
      m.spray(
        sprig(-0.118, 0),
        sprig(0.118, 0),
        sprig(0.284, 1),
        sprig(-0.284, 1),
        [0x87a457, 0x587d45, 0x62905a, 0x9ea549, 0x658247][j],
        (j + i) % 2,
      )
    }
  }
  for (let i = 0; i < 13; i++) {
    plant(0.05 + i * 0.285, -0.215, 0.29 + 0.094 * Math.cos(1.66 * i), i)
    plant(0.02 + i * 0.283, t + 0.19, 0.264 + 0.047 * Math.sin(1.35 * i), i + 1)
  }
  for (let i = 0; i < 5; i++) {
    plant(-0.156, 0.1 + i * 0.35, 0.368 + 0.068 * Math.sin(3 * i), i)
    plant(w + 0.18, 0.05 + i * 0.36, 0.25 + 0.03 * i, i + 2)
  }
}

function screen(m: Work, point: Point, bed: number[], fine: boolean) {
  const [u, d, x, z, w, h, color] = bed
  const length = Math.hypot(x - u, z - d),
    n = Math.ceil(length / 1.12)
  const dx = (x - u) / length,
    dz = (z - d) / length
  const at = (run: number, t: number, y: number) => point(u + dx * run - dz * t, d + dz * run + dx * t, y)
  const seed = u * 7.7 + d * 1.3
  const wave = (j: number) => Math.sin(seed + 2.27 * j)
  const height = (i: number) => h + 0.067 * wave(i) + 0.038 * Math.cos(i * 1.5 + seed)
  const tip = h < 1 ? 0x9ca851 : 0x799547
  if (fine) {
    // Sprays rooted just inside the clipping line break the outline from
    // above as well as across the lawn. Turn some down along the sides.
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < 9; j++) {
        const phase = seed + i * 23 + j * 7.4
        const t = (0.35 + (j % 5) + 0.23 * Math.sin(phase)) / 5
        const run = Math.max(0.264, Math.min(length - 0.264, ((i + t) * length) / n)),
          top = height(i) * (1 - t) + height(i + 1) * t
        const side = (j + i) % 2 ? 1 : -1
        const face = j > 4
        const root = face ? top * (j < 7 ? 0.67 : 0.34) : top - 0.13
        const rise = face ? (j < 7 ? 0.265 : -0.217) : 0.325 + 0.072 * Math.sin(phase)
        const a = face ? 0.376 : j === 2 ? 0.04 : 0.21
        const b = face ? 0.63 : j === 2 ? 0.21 : 0.49
        const spread = 0.235 + 0.058 * Math.cos(phase * 2)
        const fan = (s: number, outer: boolean) =>
          at(
            run + s * spread + (outer ? 0.084 * Math.sin(phase) : 0),
            w * side * (outer ? b : a) + s * 0.077 * Math.cos(phase),
            root + (outer ? rise : 0) + s * 0.063 * Math.sin(phase),
          )
        m.spray(
          fan(-1, false),
          fan(1, false),
          fan(1, true),
          fan(-1, true),
          face ? (j % 2 ? 0x729143 : 0x617637) : j % 3 ? tip : 0xa0ad55,
          (j + i) % 2,
        )
      }
    }
    for (const sign of [-1, 1]) {
      const end = sign < 0 ? 0 : length
      for (let j = 0; j < 6; j++) {
        const side = j % 2 ? 1 : -1,
          high = height(sign < 0 ? 0 : n)
        const y = high * (0.29 + 0.255 * Math.floor(j / 2))
        const sprig = (a: number, t: number) =>
          at(
            end + sign * (-0.19 + t * 0.32 + 0.05 * a * side),
            side * w * 0.18 + a * 0.218,
            y + t * (j < 2 ? -0.17 : 0.32) + a * 0.055 * side,
          )
        m.spray(sprig(-1, 0), sprig(1, 0), sprig(1, 1), sprig(-1, 1), j < 2 ? 0x70853e : tip, j % 2)
      }
    }
    return
  }
  // Share normals across both shoulders. A full rise towards the
  // ridge keeps the close-up leaf texture from streaking along the top.
  let last: number[] = []
  for (let i = 0; i <= n; i++) {
    const end = i === 0 ? 1 : i === n ? -1 : 0
    const run = (i * length) / n,
      crest = height(i) - (end ? 0.09 : 0)
    const spread = w * (end ? 0.33 : 0.465 + 0.022 * wave(i + 3))
    const side = crest - Math.min(0.19, h * 0.22)
    const ring = [
      at(run + end * 0.106, -spread, -0.135),
      at(run + end * 0.122, -spread, side + 0.034 * wave(i - 1)),
      at(run + end * 0.212, w * 0.062 * wave(i + 1), crest),
      at(run + end * 0.152, spread, side - 0.039 * wave(i + 2)),
      at(run + end * 0.106, spread, -0.135),
    ]
    const light = 0.98 + 0.12 * wave(i + 2)
    const row = ring.map((p, k) =>
      m.privet(
        p,
        k === 2 ? tip : color,
        run * 0.46,
        [6, 64, 122, 64, 6][k],
        light * [0.6, 1.46, 1.64, 1.37, 0.54][k],
      ),
    )
    if (i)
      for (let j = 0; j < 4; j++) {
        m.triangle(last[j], row[j], row[j + 1])
        m.triangle(last[j], row[j + 1], last[j + 1])
      }
    last = row
    if (end) {
      const middle = m.privet(at(run, 0, crest * 0.49), color, 0.21, 58, 1.13)
      const cap = ring.map((p, k) =>
        m.privet(
          p,
          k === 2 ? tip : color,
          [0, 0, 0.21, 0.42, 0.42][k],
          [6, 86, 122, 86, 6][k],
          k === 0 || k === 4 ? 0.6 : 1.34,
        ),
      )
      for (let j = 0; j < 5; j++) {
        const next = (j + 1) % 5
        m.triangle(middle, cap[end > 0 ? next : j], cap[end > 0 ? j : next])
      }
    }
  }
}

// A pale ring beneath the eastern canopy. Keep the eight seats on the
// surveyed circle, allowing small differences in rake and distance.
type Frame = (u: number, d: number, y: number) => V
const teak = 0x916749,
  trim = 0xb38b62,
  linen = 0xf2e8d1

// Four faces between square ends. The tenons finish inside the seat,
// back or turf. Keeping the legs separate leaves a clear view underneath.
function rail(
  m: Work,
  p: Frame,
  u: number,
  d: number,
  y: number,
  v: number,
  e: number,
  h: number,
  w: number,
  tint: number,
) {
  const corner = (k: number, top: boolean) =>
    p((top ? v : u) + (k % 4 < 2 ? -w : w), (top ? e : d) + (k === 1 || k === 2 ? w : -w), top ? h : y)
  for (let k = 0; k < 4; k++)
    m.quad(corner(k, false), corner(k + 1, false), corner(k + 1, true), corner(k, true), tint)
}

function dining(m: Work, point: Point, fine: boolean) {
  const [x, y, z] = point(table[0], table[1], 0)
  if (!fine) {
    m.cylinder(x, y - 0.068, z, 0.246, 0.124, 0.77, 8, teak, false)
    m.cylinder(x, y + 0.685, z, 0.703, 0.742, 0.055, 16, trim)
    m.cylinder(x, y + 0.74, z, 0.693, 0.693, 0.013, 16, 0x9bb5b0)
  } else {
    m.cylinder(x, y + 0.588, z, 0.146, 0.283, 0.104, 12, 0x765039, false)
    m.cylinder(x, y - 0.022, z, 0.292, 0.265, 0.089, 12, 0x735039)
    // Low glazed pot and succulent in the centre of the table.
    m.cylinder(x, y + 0.753, z, 0.088, 0.12, 0.129, 10, 0x677f7a)
    m.cylinder(x, y + 0.865, z, 0.126, 0.126, 0.029, 10, 0xb7c3b0)
    m.cylinder(x, y + 0.894, z, 0.105, 0.105, 0.004, 10, 0x604238)
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4
      const leaf = (s: number, t: number): V => [
        x + s * Math.cos(a) - t * 0.039 * Math.sin(a),
        y + 0.89 + t * (0.15 + 0.048 * Math.sin(i)),
        z + s * Math.sin(a) + t * 0.039 * Math.cos(a),
      ]
      m.spray(leaf(-0.084, 0), leaf(0.084, 0), leaf(0.148, 1), leaf(-0.148, 1), i % 2 ? 0x6e934a : 0x94a657, i % 2)
    }
  }
  for (let j = 0; j < 8; j++) {
    const a = (j * Math.PI) / 4 + 0.23 + 0.038 * Math.cos(j * 3)
    const angle = a + 0.137 * Math.sin(j * 2.72)
    const ca = Math.cos(angle),
      sa = Math.sin(angle)
    const radius = 1.006 + 0.068 * Math.cos(j * 1.63)
    const cx = x - Math.sin(a) * radius,
      cz = z + Math.cos(a) * radius
    const chair: Frame = (u, d, h) => [cx + ca * u - sa * d, y + h, cz + sa * u + ca * d]
    const fabric = [linen, 0xd1d9c5, 0xe6dfc9, 0xefeddf][j % 4]
    const frame = j % 3 ? teak : 0x785642
    if (!fine) {
      m.box(...chair(0, 0, 0.424), 0.472, 0.061, 0.452, fabric, ca, sa, true)
      for (const side of [-1, 1]) {
        const u = 0.205 * side
        rail(m, chair, side * 0.224, -0.223, -0.052, u, -0.172, 0.405, 0.019, frame)
        rail(m, chair, side * 0.217, 0.134, -0.052, u, 0.283, 0.858, 0.019, frame)
      }
      // A shallow curved sling between the rear uprights, with an
      // open lumbar gap below its lower rail.
      const back = (u: number, h: number) => chair(u, 0.22 + 0.23 * (h - 0.58) + 0.035 * (1 - (u / 0.202) ** 2), h)
      for (let i = 0; i < 3; i++) {
        const l = (i - 1.5) * 0.134,
          r = l + 0.134
        m.quad(back(l, 0.575), back(r, 0.575), back(r, 0.834), back(l, 0.834), fabric)
      }
    } else {
      m.box(...chair(0, 0.285, 0.853), 0.462, 0.039, 0.054, trim, ca, sa, true)
      m.box(...chair(0, 0.232, 0.579), 0.428, 0.029, 0.044, frame, ca, sa, true)
      m.box(...chair(0, 0, 0.381), 0.443, 0.038, 0.401, frame, ca, sa, true)
      for (const side of [-1, 1]) {
        const u = side * 0.215
        rail(m, chair, u, -0.163, 0.448, u, -0.14, 0.638, 0.013, frame)
        m.box(...chair(u, 0.034, 0.645), 0.043, 0.028, 0.418, trim, ca, sa, true)
      }
    }
  }
}

// Paired recliners on the lawn. Give each back its own hinge angle.
function loungers(m: Work, point: Point, fine: boolean) {
  for (const [i, d] of seats.entries()) {
    const [u, h, v] = point(5.18, d, 0)
    const angle = 0.283 + (i ? 0.058 : -0.024)
    const dx = Math.cos(angle),
      dz = Math.sin(angle)
    const p: Frame = (a, b, t) => [u + dx * a - dz * b, h + t, v + dz * a + dx * b]
    const slope = i ? 0.59 : 0.38
    const back = (a: number, b: number, t: number) =>
      p(-0.306 - a * Math.cos(slope) + t * Math.sin(slope), b, 0.308 + a * Math.sin(slope) + t * Math.cos(slope))
    const fabric = i ? 0xe6dbbf : linen
    if (!fine) {
      for (const a of [-0.687, 0.716]) m.box(...p(a, 0, 0.078), 0.074, 0.304, 0.527, teak, dx, dz)
      m.box(...p(0, 0, 0.238), 1.91, 0.075, 0.704, teak, dx, dz)
      m.box(...p(0.322, 0, 0.311), 1.245, 0.081, 0.659, fabric, dx, dz)
      m.quad(back(0, -0.33, 0.042), back(0, 0.33, 0.042), back(0.68, 0.33, 0.042), back(0.68, -0.33, 0.042), fabric)
      for (const side of [-0.33, 0.33])
        m.quad(back(0, side, 0.042), back(0.68, side, 0.042), back(0.68, side, -0.04), back(0, side, -0.04), teak)
      m.quad(
        back(0.68, 0.33, 0.042),
        back(0.68, -0.33, 0.042),
        back(0.68, -0.33, -0.04),
        back(0.68, 0.33, -0.04),
        trim,
      )
    } else {
      for (const side of [-0.298, 0.298]) {
        rail(
          m,
          p,
          -0.825,
          side,
          0.265,
          -0.306 - 0.425 * Math.cos(slope),
          side,
          0.291 + 0.425 * Math.sin(slope),
          0.017,
          trim,
        )
        m.box(...p(-0.303, side, 0.297), 0.067, 0.082, 0.076, 0x89633f, dx, dz, true)
      }
      for (let j = 0; j < 6; j++) {
        const a = 0.009 + j * 0.11
        m.quad(
          back(a, -0.326, -0.037),
          back(a + 0.094, -0.326, -0.037),
          back(a + 0.094, 0.326, -0.037),
          back(a, 0.326, -0.037),
          j % 2 ? teak : trim,
        )
      }
      const cloth = i ? 0x789894 : 0x9baea5
      for (const a of [0.423, 0.469, 0.595])
        m.quad(
          back(a, -0.331, 0.046),
          back(a + 0.025, -0.331, 0.046),
          back(a + 0.025, 0.331, 0.046),
          back(a, 0.331, 0.046),
          cloth,
        )
      if (i) {
        m.box(...p(0.448, 0, 0.37), 0.41, 0.045, 0.53, cloth, dx, dz, true)
        for (const a of [0.28, 0.318, 0.604]) m.box(...p(a, 0, 0.393), 0.017, 0.004, 0.528, linen, dx, dz)
      }
    }
  }
}

export function patios(streets: Streets, work: Work, fine: boolean) {
  const point: Point = (u, d, h) => {
    const [x, z] = site(u, d)
    return [x, streets.surface(x, z) + h, z]
  }
  for (const path of paths) pave(work, point, path, fine)
  for (const bed of beds) screen(work, point, bed, fine)
  dining(work, point, fine)
  loungers(work, point, fine)
}
