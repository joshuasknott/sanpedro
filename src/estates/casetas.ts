import { bar } from '../heritage/site.ts'
import { centroid } from '../math.ts'
import { moulding } from '../villas/neighbours.ts'
import { at, walls, type Side } from '../villas/plan.ts'
import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { finish, type Work } from './finishes.ts'

// DGC INSPIRE BU, one storey each. Roof colours and orientation from IGN
// PNOA MA July 2025 (CC BY 4.0 scne.es). Grades, slopes and fittings inferred.
export const casetas = [
  {
    lot: 598,
    p: [-809.855, 846.32, -806.691, 852.313, -803.861, 850.832, -807.126, 844.801],
    lime: 0xedd4b0,
    roof: 0xc17e58,
    door: 0x627368,
    height: 3.02,
    rise: 0.56,
  },
  {
    lot: 521,
    p: [
      -1065.497, 1180.564, -1068.856, 1177.729, -1070.691, 1179.88, -1070.487, 1180.056, -1070.223, 1180.281,
      -1069.927, 1180.546, -1068.043, 1182.189, -1067.371, 1182.786,
    ],
    lime: 0xf7f3e9,
    roof: 0xeeeae0,
    door: 0x747d83,
    height: 2.83,
    rise: 0.15,
  },
  {
    lot: 337,
    p: [-1588.213, 1106.604, -1591.861, 1106.72, -1591.746, 1110.343, -1588.088, 1110.217],
    lime: 0xfff4db,
    roof: 0xac6949,
    door: 0x875237,
    height: 2.65,
    rise: 0.74,
  },
].map((site) => {
  // Use all the short surveyed segments for the Calle 5 wall and collision.
  // Span them with one lintel and a straight eave.
  const corners = site.lot === 521 ? site.p.slice(0, 6).concat(site.p.slice(-2)) : site.p
  return { ...site, ...centroid(corners), corners }
})
type Caseta = (typeof casetas)[number]

// Inset the centres so only the thickness of the plinth reaches the walk.
// Register once, independently of the two lazy geometry layers.
export const casetaSolids = casetas.flatMap((site) =>
  walls(site.p, 4).flatMap((s) => {
    const steps = Math.ceil(s.w / 0.32)
    return Array.from({ length: steps }, (_, i) => {
      const [x, , z] = at(s, ((i + 0.5) * s.w) / steps, 0, -0.12)
      return { x, z, r: 0.21 }
    })
  }),
)

const reveal = 0x302e29,
  stone = 0xb9ab95,
  chalk = 0xfff9e9

function roof(m: Work, site: Caseta, sides: Side[], y: number, fine: boolean) {
  const pale = site.lot === 521
  const lip = pale ? 0.115 : 0.19
  const corners = sides.map((s) => at(s, -lip, y, lip))
  const crown: V = [site.x, y + site.rise, site.z]
  const hip = (s: Side) => (site.lot === 337 ? crown : at(s, s.w / 2, crown[1], -s.w / 2))
  const a = hip(sides[3]),
    b = hip(sides[1])
  const peaks = [a, b, b, a]
  if (!fine && a !== b) bar(m, a, b, pale ? 0.045 : 0.128, site.roof)
  for (const [i, s] of sides.entries()) {
    const j = (i + 1) % 4
    const l = corners[i],
      r = corners[j],
      high = peaks[i],
      end = peaks[j]
    if (fine) {
      if (pale) continue
      // Half-round clay noses project beyond the dark pan ends.
      const n = Math.round((s.w + 2 * lip) / 0.21)
      for (let k = 0; k < n; k++) {
        const u = ((k + 0.5) * (s.w + 2 * lip)) / n - lip
        for (let t = 0; t < 3; t++) {
          const tile = (step: number, back: number) => {
            const angle = (Math.PI * step) / 3
            return at(
              s,
              u - 0.076 * Math.cos(angle),
              y - 0.032 + 0.081 * Math.sin(angle) + 0.33 * back,
              lip + 0.019 - back,
            )
          }
          m.quad(tile(t, 0), tile(t + 1, 0), tile(t + 1, 0.14), tile(t, 0.14), k % 3 ? site.roof : 0xd88c61)
        }
      }
      continue
    }
    // Project the atlas pan grooves up the slope without narrowing them
    // into the hips. The small pale roof has a smooth folded cap instead.
    const vertex = (p: V) => {
      const u = (p[0] - l[0]) * s.ux + (p[2] - l[2]) * s.uz
      return m.vertex(p, site.roof, pale ? 0 : u / (16 * 0.21), pale ? 0 : 99 / (11 * 128))
    }
    const left = vertex(l),
      right = vertex(r),
      top = vertex(end)
    m.triangle(left, right, top)
    if (high !== end) m.triangle(left, top, vertex(high))
    bar(m, l, high, pale ? 0.036 : 0.102, site.roof)
    const lower = (p: V): V => [p[0], y - 0.094, p[2]]
    m.quad(lower(l), lower(r), r, l, pale ? 0xd2ccc1 : 0x723e2e)
    m.quad(lower(r), lower(l), at(s, 0, y - 0.094, 0), at(s, s.w, y - 0.094, 0), stone)
    moulding(m, s, s.w / 2, y - 0.155, 0.026, s.w + 0.1, 0.124, 0.107, chalk)
  }
}

export function vent(m: Work, s: Side, u: number, y: number, w: number, h: number, fine: boolean) {
  if (!fine) {
    moulding(m, s, u, y, 0.032, w + 0.09, h + 0.09, 0.09, reveal)
    return
  }
  const count = Math.ceil(h / 0.071)
  for (let i = 0; i < count; i++) {
    const z = y + h / 2 - (i * h) / count
    m.quad(
      at(s, u - w / 2, z - 0.046, 0.13),
      at(s, u + w / 2, z - 0.046, 0.13),
      at(s, u + w / 2, z, 0.08),
      at(s, u - w / 2, z, 0.08),
      0x818981,
    )
  }
  moulding(m, s, u, y - h / 2 - 0.055, 0.067, w + 0.175, 0.05, 0.171, stone)
}

function doors(m: Work, site: Caseta, s: Side, u: number, base: number, fine: boolean) {
  const timber = site.lot === 337
  const w = timber ? 1.42 : 1.81
  const h = timber ? 2.08 : 2.26
  if (!fine) {
    moulding(m, s, u, base + h / 2, 0.018, w + 0.084, h + 0.08, 0.072, reveal)
    moulding(m, s, u, base - 0.057, 0.076, w + 0.19, 0.145, 0.217, stone)
    moulding(m, s, u, base + h + 0.104, 0.064, w + 0.36, 0.117, 0.204, timber ? site.roof : chalk)
    for (const sign of [-1, 1]) {
      const l = u + ((sign - 1) * w) / 4 + 0.014,
        r = l + w / 2 - 0.028
      m.face(
        at(s, l, base, 0.061),
        at(s, r, base, 0.061),
        at(s, r, base + h, 0.061),
        at(s, l, base + h, 0.061),
        site.door,
        timber ? finish.timber : finish.louvre,
        0.48,
        0,
        0.73,
      )
    }
    return
  }
  for (const sign of [-1, 1]) {
    const edge = u + (sign * w) / 2,
      centre = u + (sign * w) / 4
    for (const x of [edge - sign * 0.032, u + sign * 0.036])
      moulding(m, s, x, base + h / 2, 0.075, 0.046, h, 0.034, site.door)
    for (const v of [0.063, 0.87, h - 0.044])
      moulding(m, s, centre, base + v, 0.075, w / 2 - 0.04, 0.073, 0.035, site.door)
    for (const v of [0.31, 1.83]) moulding(m, s, edge, base + v, 0.098, 0.047, 0.155, 0.051, reveal)
  }
  moulding(m, s, u + 0.095, base + 1.08, 0.092, 0.085, 0.212, 0.029, reveal)
  moulding(m, s, u + 0.14, base + 1.12, 0.136, 0.175, 0.037, 0.072, timber ? 0xc0a06c : 0xb4b7b6)
}

export function caseta(streets: Streets, m: Work, site: Caseta, fine: boolean) {
  const sides = walls(site.corners, 4)
  const grade = sides.map((s) => streets.surface(s.x, s.z))
  const bottom = Math.min(...grade) - 0.18
  const eave = Math.max(...grade) + site.height
  roof(m, site, sides, eave, fine)
  if (!fine)
    for (const s of walls(site.p, 4)) {
      const p = (u: number, y: number) => at(s, u, y, 0)
      const sill = bottom + 0.58
      m.face(p(0, bottom), p(s.w, bottom), p(s.w, sill), p(0, sill), stone, finish.stone, s.w * 0.3, 0, 0.53)
      m.face(
        p(0, sill),
        p(s.w, sill),
        p(s.w, eave - 0.097),
        p(0, eave - 0.097),
        site.lime,
        finish.lime,
        s.w * 0.41,
        0,
        0.92,
      )
    }
  const entrance = (s: Side, u: number) => {
    const [x, , z] = at(s, u, 0, 0.1)
    doors(m, site, s, u, streets.surface(x, z) + 0.071, fine)
  }
  if (site.lot === 598) {
    // Calle 3. Two service bays with separate upper and lower air intakes.
    const front = sides[0]
    entrance(front, 1.56)
    entrance(front, 5.13)
    for (const y of [eave - 0.77, eave - 2.21]) vent(m, front, 3.34, y, 0.92, 0.48, fine)
    for (const end of [sides[1], sides[3]]) vent(m, end, end.w / 2, eave - 0.71, 1.56, 0.45, fine)
  } else if (site.lot === 521) {
    // Calle 5. Narrow painted inspection cabinet beside the paired doors.
    const front = sides[2]
    entrance(front, 1.55)
    vent(m, sides[3], 1.49, eave - 0.78, 1.21, 0.54, fine)
    if (fine) {
      moulding(m, front, 3.47, eave - 1.54, 0.053, 0.82, 1.04, 0.112, 0x968f83)
      moulding(m, front, 3.47, eave - 1.54, 0.119, 0.74, 0.96, 0.027, 0xe3e2d8)
      moulding(m, front, 3.71, eave - 1.51, 0.148, 0.051, 0.092, 0.036, reveal)
      moulding(m, front, 3.47, eave - 0.98, 0.081, 0.93, 0.058, 0.179, stone)
    }
  } else {
    // Calle 8. A garden store beside the court, with screened side openings.
    entrance(sides[2], 1.81)
    if (!fine)
      for (const s of [sides[1], sides[3]]) {
        const u = s.w / 2,
          y = eave - 0.93
        moulding(m, s, u, y, 0.032, 1.66, 0.87, 0.08, reveal)
        m.face(
          at(s, u - 0.76, y - 0.38, 0.081),
          at(s, u + 0.76, y - 0.38, 0.081),
          at(s, u + 0.76, y + 0.38, 0.081),
          at(s, u - 0.76, y + 0.38, 0.081),
          chalk,
          finish.screen,
          0.73,
        )
        moulding(m, s, u, y - 0.48, 0.06, 1.82, 0.105, 0.18, site.roof)
      }
  }
}
