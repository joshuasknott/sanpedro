import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { finish, type Work } from './finishes.ts'
import type { Solid } from './layout.ts'

// Calle 16, lot 404. July 2025 IGN PNOA MA (CC BY 4.0, scne.es).
// Measure along the wall with the open shutters, then toward the street.
// The stone bands, cut corners and two pale landings are visible from
// above. Heights, finishes and the short links beneath foliage are inferred.
type UV = [number, number]
const width = Math.hypot(10.1, 9.05)
const c = 10.1 / width,
  s = 9.05 / width
const world = ([u, v]: UV): UV => [-1387.55 + c * u + s * v, 955.45 + s * u - c * v]
const lerp = (a: UV, b: UV, t: number): UV => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]

const center: UV = [7.23, 7.12]
// Parallel offsets preserve the width of the coping on the four bevels.
function bed(offset: number) {
  const w = 1.6 + offset,
    h = 2.36 + offset
  const cut = 0.63 + (2 - Math.SQRT2) * offset
  return [
    [-w + cut, -h],
    [w - cut, -h],
    [w, -h + cut],
    [w, h - cut],
    [w - cut, h],
    [-w + cut, h],
    [-w, h - cut],
    [-w, -h + cut],
  ].map(([x, y]): UV => [center[0] + x, center[1] + y])
}
const outer = bed(0.48)
// The wings are slightly out of square. Use the projected cadastral corners.
const west = (v: number): UV => [(0.0459022 * v) / 12.4612557, v]
const east = (v: number): UV => [width - 0.0296798 * Math.min(1, v / 8.4996541), v]
type Row = [UV, UV]
const row = (a: number, b: number, v: number): Row => [
  [a, v],
  [b, v],
]
const span = (v: number): Row => [west(v), east(v)]
const top = 12.4612557
const foot = outer[0][1],
  head = outer[4][1]
const sill: UV = [-3.04, 12.36462]
const strips: Row[][] = [
  [span(0), span(2.12), span(foot)],
  [
    [west(foot), outer[0]],
    [west(outer[7][1]), outer[7]],
    [west(7.12), [outer[7][0], 7.12]],
    [west(outer[6][1]), outer[6]],
    [west(head), outer[5]],
  ],
  [
    [outer[1], east(foot)],
    [outer[2], east(outer[2][1])],
    [[outer[2][0], 7.12], east(7.12)],
    [[outer[2][0], 8.4996541], east(8.4996541)],
    [outer[3], east(outer[3][1])],
    [outer[4], east(head)],
  ],
  [
    span(head),
    span(11.28),
    span(top),
    row(0.0459022, 12.38, 13.85),
    row(4.98, 9.45, 14.47),
    row(6.34, 8.14, 15.34),
    row(6.34, 8.14, 17.63),
  ],
  // Keep the street landing inside the oleanders and behind the wall.
  [row(3.69, 12.44, 17.63), row(3.32, 12.07, 18.61), row(3.55, 10.67, 19.04), row(3.94, 10.19, 20.94)],
  // The entrance is around the west corner, one bay along the short wing.
  [[sill, west(top)], row(-3.04, 0.0459022, 13.85), row(-3.04, -1.65, 14.35)],
]

// The pale apron turns through a quarter circle. Take the alternating
// dark and light courses around the bend and out to both straight ends.
function sweep(r: number): UV[] {
  const arc = Array.from({ length: 11 }, (_, i): UV => {
    const a = (i * Math.PI) / 20
    return [-6.04 + Math.cos(a) * r, 14.64 + Math.sin(a) * r]
  })
  return [[-6.04 + r, 14.35], ...arc, [-8.06, 14.64 + r]]
}
const bands = [0.42, 1.08, 1.25, 2.18, 2.34, 3.21, 3.38, 4.39].map(sweep)
const inner = bands[0]
const fan: UV[] = [...bands.at(-1)!, [-8.06, 14.35]]
export const bancalRings: number[][] = [
  ...strips.map((rows) => [...rows.map((r) => r[1]), ...rows.map((r) => r[0]).reverse()].flatMap(world)),
  fan.flatMap(world),
]

export const bancalBed = bed(0).flatMap(world)
const middle = bed(0.23)
export const bancalSolids: Solid[] = []
for (const [i, a] of middle.entries()) {
  const b = middle[(i + 1) % 8]
  const n = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 0.37)
  for (let k = 0; k < n; k++) {
    const [x, z] = world(lerp(a, b, k / n))
    bancalSolids.push({ x, z, r: 0.26 })
  }
}

export function bancal(streets: Streets, work: Work, fine: boolean) {
  function point(p: UV, h = 0): V {
    const [x, z] = world(p)
    // Keep the original step proud of the landing on the uphill side.
    const lift = 0.018 + 0.008 * Math.min(1, Math.max(0, p[0] / 2))
    return [x, streets.surface(x, z) + lift + h, z]
  }
  function skirt(a: UV, b: UV) {
    work.quad(point(a, -0.09), point(b, -0.09), point(b), point(a), 0xb4a18d)
  }

  if (!fine) {
    // One continuous running bond. Anchor the joints to the house instead
    // of stretching each course as the path flares towards the main court.
    for (const rows of strips) {
      for (let i = 1; i < rows.length; i++) {
        const [a, b] = rows[i - 1],
          [d, e] = rows[i]
        const v0 = Math.min(a[1], b[1])
        // Repeat every pair of staggered courses, within the atlas gutter.
        const start = 8 + ((35 * v0) % 32)
        const n = Math.ceil(Math.max(b[0] - a[0], e[0] - d[0]) / 1.8)
        function vertex(p: UV) {
          return work.vertex(
            point(p),
            0xede2ce,
            p[0] / 4.48,
            (finish.pavers + (start + 35 * (p[1] - v0)) / 128) / 11,
          )
        }
        let left = vertex(a),
          right = vertex(d)
        for (let k = 1; k <= n; k++) {
          const lo = vertex(lerp(a, b, k / n)),
            hi = vertex(lerp(d, e, k / n))
          work.triangle(left, lo, hi)
          work.triangle(left, hi, right)
          left = lo
          right = hi
        }
        // The link around the entry shares one edge with the main court.
        if (a[1] !== top) skirt(d, a)
        if (b[1] !== top || b[0] > 1) skirt(b, e)
      }
    }
    // Finish only the exposed garden edges of the two short paths.
    skirt([3.69, 17.63], [6.34, 17.63])
    skirt([8.14, 17.63], [12.44, 17.63])
    skirt([10.19, 20.94], [3.94, 20.94])

    for (let k = 1; k < bands.length; k++) {
      const a = bands[k - 1],
        b = bands[k]
      let distance = 0
      const across = 35 * (b[0][0] - a[0][0])
      for (let i = 1; i < b.length; i++) {
        const shade = k % 2 ? 0xf0e6d4 : 0xb6ab9c
        const length = Math.hypot(b[i][0] - b[i - 1][0], b[i][1] - b[i - 1][1]) / 4.48
        work.course(
          point(b[i - 1]),
          point(b[i]),
          point(a[i]),
          point(a[i - 1]),
          shade,
          finish.pavers,
          length,
          distance,
          16,
          across,
          0.96,
        )
        distance += length
        if (k === bands.length - 1) skirt(b[i - 1], b[i])
      }
      skirt(b.at(-1)!, a.at(-1)!)
      if (a[0][0] < -3.04) skirt(a[0], [Math.min(-3.04, b[0][0]), 14.35])
    }
    const corner: UV = [-8.06, 14.35]
    for (let i = 1; i < inner.length; i++) {
      const index = work.vertex(point(corner), 0xe4d7c2, 0, 20 / 1408)
      work.triangle(
        index,
        work.vertex(point(inner[i - 1]), 0xe4d7c2, 0, 20 / 1408),
        work.vertex(point(inner[i]), 0xe4d7c2, 0, 20 / 1408),
      )
    }
    skirt(corner, inner[0])
    skirt(inner.at(-1)!, corner)
  }

  // Short, straight inlays flank the bed. Leave the diagonal cuts clear.
  if (fine) {
    const edging = [0.91, 0.95, 1.08, 1.12].map(bed)
    for (let i = 0; i < 8; i += 2) {
      const n = i % 4 === 0 ? 3 : 5
      for (let k = 0; k < n; k++) {
        const at = (band: number, t: number) => point(lerp(edging[band][i], edging[band][i + 1], t), 0.006)
        const l = k / n,
          r = (k + 1) / n
        for (let b = 0; b < 3; b++)
          work.quad(
            at(b + 1, l),
            at(b + 1, r),
            at(b, r),
            at(b, l),
            b === 1 ? (k % 2 ? 0x897866 : 0x948270) : 0xead9bc,
          )
      }
    }
  }

  // The dark border has longer straight runs and four dark corner marks.
  // A small shadow course separates the dressed blocks from the coping.
  const seam = bed(0.005),
    soil = bed(0),
    toe = bed(0.41),
    lip = bed(0.445),
    bevel = bed(0.421)
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8
    const a = outer[i],
      b = outer[j]
    const n = Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) / 0.8)
    const cut = i % 2 === 1
    const at = (row: UV[], t: number, h: number) => point(lerp(row[i], row[j], t), h)
    for (let k = 0; k < n; k++) {
      const l = k / n,
        r = (k + 1) / n
      if (fine) {
        work.quad(
          at(bevel, l, 0.264),
          at(bevel, l + 0.014 / n, 0.264),
          at(seam, l + 0.014 / n, 0.264),
          at(seam, l, 0.264),
          0xa49580,
        )
        continue
      }
      work.quad(at(outer, l, 0), at(outer, r, 0), at(toe, r, 0.012), at(toe, l, 0.012), 0x897864)
      work.course(
        at(toe, l, -0.04),
        at(toe, r, -0.04),
        at(toe, r, 0.19),
        at(toe, l, 0.19),
        0xdbc9af,
        finish.stone,
        0.26,
        k * 0.26,
        9,
        25,
        0.68,
      )
      work.quad(at(toe, l, 0.19), at(toe, r, 0.19), at(lip, r, 0.205), at(lip, l, 0.205), 0x86725b)
      work.quad(at(lip, l, 0.205), at(lip, r, 0.205), at(lip, r, 0.244), at(lip, l, 0.244), 0xd6c5a7)
      work.quad(at(lip, l, 0.244), at(lip, r, 0.244), at(bevel, r, 0.26), at(bevel, l, 0.26), 0xf6ecd8)
      work.quad(
        at(bevel, l, 0.26),
        at(bevel, r, 0.26),
        at(soil, r, 0.26),
        at(soil, l, 0.26),
        cut ? 0x98836b : k % 2 ? 0xede0c7 : 0xe6d7bb,
      )
      work.quad(at(soil, l, 0.26), at(soil, r, 0.26), at(soil, r, 0.094), at(soil, l, 0.094), 0x9b8566)
      const q = work.vertex(point(center, 0.115), 0x614730, 0.4, 0.13)
      work.triangle(
        q,
        work.vertex(at(soil, l, 0.094), 0x493b2a, 0, 0.11),
        work.vertex(at(soil, r, 0.094), 0x54402b, 0.8, 0.157),
      )
    }
  }
}
