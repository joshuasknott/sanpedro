import { bar } from '../heritage/site.ts'
import { centroid } from '../math.ts'
import { moulding } from '../villas/neighbours.ts'
import { at, walls, type Side } from '../villas/plan.ts'
import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { vent } from './casetas.ts'
import { finish, type Work } from './finishes.ts'

// Calle 3. One-storey DGC INSPIRE BU outlines. The long grey roof and
// smaller four-way hip follow IGN PNOA MA, July 2025 (CC BY 4.0 scne.es).
// Heights, openings and fittings are interpretations.
export const annexes = [
  { annex: 605, p: [-878.595, 755.807, -884.257, 750.878, -885.795, 752.903, -880.342, 757.867] },
  { annex: 604, p: [-957.88, 684.932, -955.923, 682.808, -958.321, 680.505, -960.456, 682.722] },
].map((site) => ({ ...site, ...centroid(site.p), sides: walls(site.p, 4) }))

// The narrow pavement falls 29 cm along the long front. Inset the
// collision line into the masonry so a walker can pass the cabinet.
export const annexSolids = annexes.flatMap(({ sides }) =>
  sides.flatMap((s) => {
    const n = Math.ceil(s.w / 0.3)
    return Array.from({ length: n }, (_, i) => {
      const [x, , z] = at(s, ((i + 0.5) * s.w) / n, 0, -0.14)
      return { x, z, r: 0.23 }
    })
  }),
)

const chalk = 0xfff8e9,
  sand = 0xeed5b1,
  stone = 0xc1b39c,
  shade = 0x302f2a
const steel = 0x697571,
  wood = 0x75452d,
  tile = 0xc18559

// Intersect the offset wall lines. The street and garden sides aren't
// quite parallel, so the strips share actual mitres at each corner.
function rim(sides: Side[], y: number, out: number): V[] {
  return sides.map((s, i) => {
    const prev = sides[(i + 3) % 4]
    const d = out / (1 + s.ux * prev.ux + s.uz * prev.uz)
    return [s.x - d * (s.uz + prev.uz), y, s.z + d * (s.ux + prev.ux)]
  })
}

function band(m: Work, a: V[], b: V[], color: number) {
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    m.quad(a[i], a[j], b[j], b[i], color)
  }
}

function door(m: Work, streets: Streets, s: Side, u: number, pair: boolean, fine: boolean) {
  const [x, , z] = at(s, u, 0, 0.1)
  const base = streets.surface(x, z) + 0.078
  const span = pair ? 1.88 : 1.01,
    h = pair ? 2.24 : 2.12
  const paint = pair ? steel : wood
  if (!fine) {
    // Independent, level thresholds buried past the downhill corner.
    moulding(m, s, u, base - 0.09, 0.052, span + 0.18, 0.18, 0.194, stone)
    moulding(m, s, u, base + h / 2, 0.014, span + 0.11, h + 0.073, 0.068, shade)
    moulding(m, s, u, base + h + 0.09, 0.063, span + 0.29, 0.103, 0.19, pair ? stone : tile)
    const n = pair ? 2 : 1
    for (let i = 0; i < n; i++) {
      const a = u - span / 2 + (i * span) / n + 0.014,
        b = a + span / n - 0.028
      m.face(
        at(s, a, base, 0.056),
        at(s, b, base, 0.056),
        at(s, b, base + h, 0.056),
        at(s, a, base + h, 0.056),
        paint,
        pair ? finish.louvre : finish.timber,
        0.5,
        0,
        0.7,
      )
    }
    return
  }
  for (const sign of [-1, 1]) {
    const edge = u + (sign * span) / 2
    moulding(m, s, edge, base + h / 2, 0.064, 0.063, h, 0.041, paint)
    if (pair || sign < 0)
      for (const y of [0.31, h - 0.31]) moulding(m, s, edge, base + y, 0.088, 0.046, 0.16, 0.051, shade)
  }
  if (pair) moulding(m, s, u, base + h / 2, 0.067, 0.055, h, 0.04, steel)
  for (const y of [0.074, 0.78, h - 0.05]) moulding(m, s, u, base + y, 0.069, span - 0.058, 0.075, 0.045, paint)
  const lock = u + (pair ? 0.115 : 0.36)
  moulding(m, s, lock, base + 1.04, 0.077, 0.091, 0.193, 0.05, shade)
  moulding(m, s, lock - 0.032, base + 1.083, 0.123, 0.155, 0.034, 0.07, pair ? 0xb7bcb5 : 0xc89d5d)
}

function service(m: Work, streets: Streets, sides: Side[], y: number, fine: boolean) {
  const front = sides[2]
  door(m, streets, front, 1.56, true, fine)
  door(m, streets, front, 5.77, true, fine)
  for (const s of [sides[1], sides[3]]) {
    vent(m, s, s.w / 2, y - 0.68, 1.49, 0.53, fine)
    vent(m, s, s.w / 2, y - 2.09, 1.49, 0.41, fine)
  }
  const u = front.w / 2
  vent(m, front, u, y - 0.61, 1.36, 0.37, fine)
  if (fine) {
    // Rebated inspection hatch with a pressed rain lip and twin handles.
    moulding(m, front, u, y - 1.67, 0.034, 1.12, 0.98, 0.096, shade)
    moulding(m, front, u, y - 1.139, 0.063, 1.23, 0.069, 0.169, stone)
    for (const sign of [-1, 1]) {
      moulding(m, front, u + sign * 0.267, y - 1.67, 0.092, 0.516, 0.918, 0.038, 0xbabcb0)
      moulding(m, front, u + sign * 0.087, y - 1.67, 0.122, 0.033, 0.148, 0.046, shade)
    }
  } else {
    // Shallow concrete slab with a fall away from the street. Keep the
    // footprint's different end widths right through the fascia.
    const top = rim(sides, y, 0.092)
    const back = sides[0]
    for (const p of top) p[1] += ((p[0] - back.x) * back.uz - (p[2] - back.z) * back.ux) * 0.032
    m.quad(top[0], top[1], top[2], top[3], 0xaaa699)
    const drip = top.map(([x, h, z]): V => [x, h - 0.046, z])
    band(m, rim(sides, y - 0.13, 0.092), drip, stone)
    band(m, drip, top, 0xd4cec1)
    // Raised rectangular cap over the eastern bay.
    moulding(m, front, 5.73, y + 0.095, -1.29, 0.91, 0.18, 0.82, 0x777568)
    moulding(m, front, 5.73, y + 0.207, -1.29, 1.064, 0.072, 0.955, 0xd3cfc4)
  }
}

function gatehouse(m: Work, streets: Streets, site: (typeof annexes)[number], y: number, fine: boolean) {
  const { sides } = site
  door(m, streets, sides[2], 1.55, false, fine)
  vent(m, sides[1], 1.68, y - 0.69, 0.77, 0.28, fine)
  // Two timber lights turn the corner from the road towards the entry.
  for (const s of [sides[3], sides[0]]) {
    const u = s.w / 2,
      w = s.w - 1.03
    if (!fine) {
      moulding(m, s, u, y - 1.22, 0.018, w + 0.145, 1.29, 0.064, wood)
      moulding(m, s, u, y - 1.22, 0.056, w, 1.15, 0.03, 0x394c50)
      moulding(m, s, u, y - 1.92, 0.046, w + 0.35, 0.105, 0.206, tile)
    } else {
      for (const k of [-1, 0, 1]) moulding(m, s, u + (k * w) / 2, y - 1.22, 0.076, 0.055, 1.2, 0.052, wood)
      moulding(m, s, u, y - 0.935, 0.081, w, 0.058, 0.054, wood)
      moulding(m, s, u, y - 0.522, 0.059, w + 0.27, 0.091, 0.173, chalk)
    }
  }
  if (fine) return
  const crown: V = [site.x, y + 0.63, site.z]
  const corners = rim(sides, y, 0.166)
  for (const [i, s] of sides.entries()) {
    const a = corners[i],
      b = corners[(i + 1) % 4]
    // Project the curved pan tile strip up each face to the apex.
    const pan = (v: V) =>
      m.vertex(v, tile, ((v[0] - a[0]) * s.ux + (v[2] - a[2]) * s.uz) / (16 * 0.205), 99 / (11 * 128))
    m.triangle(pan(a), pan(b), pan(crown))
    bar(m, a, crown, 0.115, 0xd49968)
    m.course(
      [a[0], y - 0.086, a[2]],
      [b[0], y - 0.086, b[2]],
      b,
      a,
      tile,
      0,
      (s.w + 0.332) / (16 * 0.205),
      0,
      90,
      18,
    )
  }
}

export function annex(streets: Streets, m: Work, site: (typeof annexes)[number], fine: boolean) {
  const { sides } = site
  const grade = sides.map((s) => streets.surface(s.x, s.z))
  const long = site.annex === 605
  const y = Math.max(...grade) + (long ? 2.86 : 2.91)
  if (!fine) {
    const bottom = Math.min(...grade) - 0.2,
      plinth = Math.max(...grade) + 0.19
    for (const s of sides) {
      const l = (h: number) => at(s, 0, h, 0),
        r = (h: number) => at(s, s.w, h, 0)
      m.face(l(bottom), r(bottom), r(plinth), l(plinth), stone, finish.stone, s.w * 0.31, 0, 0.52)
      m.face(
        l(plinth),
        r(plinth),
        r(y - 0.29),
        l(y - 0.29),
        long ? chalk : sand,
        finish.lime,
        s.w * 0.4,
        0,
        0.92,
        0.8,
      )
    }
    const lower = rim(sides, y - 0.26, 0.055)
    const head = rim(sides, y - 0.17, 0.055)
    const underside = rim(sides, long ? y - 0.13 : y - 0.086, long ? 0.092 : 0.166)
    band(m, rim(sides, y - 0.29, 0), lower, stone)
    band(m, lower, head, chalk)
    band(m, head, underside, long ? shade : stone)
  }
  if (long) service(m, streets, sides, y, fine)
  else gatehouse(m, streets, site, y, fine)
}
