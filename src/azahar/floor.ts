import { canalFloor } from '../estates/canal-site.ts'
import { approachHeight } from '../estates/approach-height.ts'
import { landingHeight } from '../arcada/steps.ts'
import { clamp, inside, mix } from '../math.ts'
import type { Streets } from '../world/town.ts'
import { deck, mainPool, pockets, smallPool } from './basins.ts'
import { angle, cos, east, level, local, sin, south } from './site.ts'

// A continuous court from the wide eastern portal to the narrower return.
// Each row is an east coordinate and two garden edges, in the house frame.
export const court = [
  [-41.69, -9.77, -4.06],
  [-39.38, -9.49, -4.45],
  [-36.2, -9.33, -4.05],
  [-32, -9.27, -4.05],
  [-26.7, -8.85, -4.05],
  [-22.7, -8.45, -4.05],
  [-20, -8.49, -4.05],
  [-17.41, -8.91, -3.82],
  [-16.03, -9.12, -4.98],
  [-12.58, -9.08, -4.97],
  [-11.51, -8.93, -3.9],
  // The two curved pool lips cover the house edge of the setts between
  // these points, including the landing under the last board of the bridge.
  [-9.3, -8.56, -4.88],
  [-8.86, -8.4, -5.42],
  [-8.48, -8.26, -5.28],
  [-8.17, -8.14, -5.04],
  [-7.77, -7.98, -4.63],
  [-6.66, -7.61, -3.27],
  [-6.26, -7.48, -2.71],
  [-6.04, -7.41, -2.06],
  [-5.94, -7.39, -1.71],
  [-5.63, -7.32, -1.55],
  [-5.05, -7.16, -1.45],
  [-4.36, -7.07, -1.31],
  [-3.81, -7.09, -0.88],
  [-3.15, -7.14, -0.69],
  [-2.22, -7.39, -0.69],
  [-1.42, -7.71, -0.84],
  [-0.43, -8.27, -1.24],
  [0.66, -8.77, -1.62],
  [1.63, -9.04, -2.07],
  [2.94, -9.26, -2.41],
  [3.57, -9.26, -2.41],
  [5.905, -9.75, -1.93],
]

// The two streets meet the portals at slightly different angles. Leave
// the outer 30 cm of the lowered kerb visible at both ends of the setts.
export function pavingX(u: number, v: number) {
  if (u < -39.38) return u - 0.11 * (v + 7) * ((-39.38 - u) / 2.31)
  if (u > 3.57) return u + 0.01 * (v + 6) * ((u - 3.57) / 2.335)
  return u
}

const border = 0.184
const rim = 1.48

function lift(u: number, v: number) {
  const inset = Math.min(u - pavingX(-41.69, v), pavingX(5.905, v) - u)
  return 0.008 + 0.029 * clamp(inset / 1.04)
}

// Match the mesh rows at the sloping aprons and where the raised edge
// tapers down to the footway. No triangle queries on the walking path.
const rows = [court[0]]
for (let i = 1; i < court.length; i++) {
  const a = court[i - 1],
    b = court[i]
  const n = Math.ceil((b[0] - a[0]) / 0.56)
  for (let j = 1; j <= n; j++) rows.push(a.map((v, k) => mix(v, b[k], j / n)))
}

// On each splayed apron the two endpoints of a course have different X.
function edgeAt(x: number, a: number[], b: number[], side: 1 | 2) {
  const start = pavingX(a[0], a[side])
  const end = pavingX(b[0], b[side])
  return mix(a[side], b[side], (x - start) / (end - start))
}

function settRise(x: number, z: number) {
  // Include the seam itself despite roundoff through the rotated house frame.
  const eps = 0.000005
  let lo = 0,
    hi = rows.length - 1
  if (x < pavingX(rows[lo][0], z) - eps || x > pavingX(rows[hi][0], z) + eps) return 0
  while (hi - lo > 1) {
    const mid = (hi + lo) >> 1
    if (x < pavingX(rows[mid][0], z)) hi = mid
    else lo = mid
  }
  const a = rows[lo],
    b = rows[hi]
  const lower = z - edgeAt(x, a, b, 1)
  const upper = edgeAt(x, a, b, 2) - z
  const inset = Math.min(lower, upper)
  if (inset < -eps) return 0
  const rise = lift(x, z)
  if (inset >= border) return rise
  // The border quads split from the low-z corner to the opposite corner.
  // Interpolate just the two outer vertex offsets on that diagonal.
  const start = pavingX(a[0], z)
  const t = clamp((x - start) / (pavingX(b[0], z) - start))
  const weight = clamp(1 - inset / border)
  const right = lower < upper ? Math.max(0, t + weight - 1) : Math.min(t, weight)
  return rise * (1 - weight + (weight - right) * (a[0] > 3.4 ? 0.47 : rim) + right * (b[0] > 3.4 ? 0.47 : rim))
}

export function pavingPoint(u: number, v: number) {
  const x = pavingX(u, v)
  return { x, raise: lift(x, v) }
}

function porchSurface(x: number, z: number) {
  // Invert the porch frame. The bridge covers the inner edge of both basins.
  const a = x + 10.29,
    b = z + 1.47
  const u = Math.abs(a * 0.6417 + b * 0.76696),
    d = a * 0.76696 - b * 0.6417
  if (u <= 0.95 && d >= -0.05 && d <= 4.54) return 'bridge'
  if (u > 0.95 && u <= 3.23 && d >= 0.18 && d <= 4.2 - 1.06 * ((u - 0.83) / 2.4) ** 2) return 'water'
}

// The wall-side strip continues north beyond the house. Its last bevel
// sinks into the footway, so only the part above the ground is stone.
export const marginRuns = [
  [-56.05, -9.249],
  [-2.418, 31.15],
] as const
export const marginProfile = [
  [0.07, 0.017],
  [0.265, 0.013],
  [0.497, 0.007],
  [0.509, -0.007],
] as const
export const marginX = (v: number) => 3.33 + v * 0.01035

function stoneRise(u: number, v: number) {
  const courtRise = v < 0 ? settRise(u, v) : 0
  const d = u - marginX(v)
  if (d < marginProfile[0][0] || d > marginProfile[3][0]) return courtRise
  for (const [start, end] of marginRuns) {
    if (v < start || v > end) continue
    for (let i = 1; i < marginProfile.length; i++) {
      const [x, y] = marginProfile[i]
      if (d > x) continue
      const [prev, base] = marginProfile[i - 1]
      return Math.max(courtRise, mix(base, y, (d - prev) / (x - prev)))
    }
  }
  return courtRise
}

function nearGarden(x: number, z: number) {
  return x >= -1464 && x <= -1400 && z >= 925 && z <= 1026
}

// Tyres already have the underlying triangle height and surface kind.
export function settLift(x: number, z: number) {
  if (!nearGarden(x, z)) return 0
  return stoneRise((x - east) * cos + (z - south) * sin, (z - south) * cos - (x - east) * sin)
}

// Along the outer edge of the court, a tyre can still be resting on
// the raised granite when its centre has already reached the soil.
// Project the tread and the curvature of its shoulder onto the edge
// normal. The splayed, lowered ends retain their usual ground samples.
export function tyreSettLift(x: number, z: number, yaw: number, radius: number, halfTread: number) {
  if (!nearGarden(x, z)) return
  const u = (x - east) * cos + (z - south) * sin,
    v = (z - south) * cos - (x - east) * sin
  if (u < -39.38 || u > 3.4 || v > -4 || v < -10) return
  let lo = 0,
    hi = court.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (court[mid][0] < u) lo = mid
    else hi = mid
  }
  const a = court[lo],
    b = court[hi]
  const slope = (b[1] - a[1]) / (b[0] - a[0])
  const inset = v - (a[1] + (u - a[0]) * slope)
  if (Math.abs(inset) > 0.35) return
  const inv = 1 / Math.hypot(1, slope)
  const w = yaw + angle
  const across = Math.abs((slope * Math.cos(w) + Math.sin(w)) * inv)
  const span = halfTread * across
  const gap = -inset * inv - span
  const rise = lift(u, v)
  // Local circular approximation to the 21 mm shoulder in car/wheels.
  if (gap > 0) {
    const effective = mix(radius, 0.021, across * across)
    return Math.max(0, rise * rim - (gap * gap) / (2 * effective))
  }
  return rise * mix(rim, 1, clamp((inset * inv - span) / (border * inv)))
}

// Exclude the two reflecting basins and the bridge to the front door.
export function pavedDrive(x: number, z: number) {
  if (!nearGarden(x, z)) return false
  const p = local(x, z)
  return p.z < 0 && !porchSurface(p.x, p.z) && settRise(p.x, p.z) > 0
}

// The rims stop continuous movement, but a car exit or map tap can land
// inside one. Include the island, which has no dry connection to the deck.
export function gardenWater(x: number, z: number) {
  if (!nearGarden(x, z)) return false
  const p = local(x, z)
  if (p.z >= 14 && p.z <= 27 && p.x < -1 && p.x > -28)
    return inside(p.x, p.z, mainPool) || inside(p.x, p.z, smallPool)

  return porchSurface(p.x, p.z) === 'water'
}

export function blockedGardenExit(x: number, z: number) {
  if (gardenWater(x, z)) return true
  // Keep the door clear of the two recessed beds, even beside the trunks.
  if (!nearGarden(x, z)) return false
  const p = local(x, z)
  return pockets.some((bed) => Math.hypot(p.x - bed.x, p.z - bed.z) <= bed.r + 0.31)
}

const timber = { y: level, sound: 'bridge' } as const
const loggia = { y: level + 0.035, sound: 'asphalt' } as const
const entry = { y: level + 0.148, sound: 'bridge' } as const

// Only contact and footsteps need this overlay. Treating it as a crossing
// in the session would allow the player to walk through garden furniture.
export function gardenFloor(x: number, z: number, streets: Streets) {
  if (!nearGarden(x, z)) return
  const step = canalFloor(x, z, streets)
  if (step) return step
  const p = local(x, z)
  if (p.z < 0 && porchSurface(p.x, p.z) === 'bridge') return entry
  const rise = stoneRise(p.x, p.z)
  if (rise) return { y: streets.surface(x, z) + rise, sound: 'setts' as const }
  if (p.z < 9.65) return
  if (p.z <= 13.93 && p.x >= -21.02 && p.x <= -7.68) return loggia
  if (inside(p.x, p.z, deck) && !inside(p.x, p.z, mainPool) && !inside(p.x, p.z, smallPool)) return timber
}

export function contactHeight(streets: Streets, x: number, z: number) {
  return (
    gardenFloor(x, z, streets)?.y ??
    approachHeight(streets, x, z) ??
    landingHeight(streets, x, z) ??
    streets.surface(x, z)
  )
}
