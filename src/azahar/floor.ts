import { clamp, inside } from '../math.ts'
import type { Streets } from '../world/town.ts'
import { deck, mainPool, pockets, smallPool } from './basins.ts'
import { level, local } from './site.ts'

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

function lift(u: number, v: number) {
  const inset = Math.min(u - pavingX(-41.69, v), pavingX(5.905, v) - u)
  return 0.008 + 0.029 * clamp(inset / 1.04)
}

const setts = [
  ...court.flatMap(([x, z]) => [pavingX(x, z), z]),
  ...court
    .slice()
    .reverse()
    .flatMap(([x, , z]) => [pavingX(x, z), z]),
]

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

function nearGarden(x: number, z: number) {
  return x >= -1464 && x <= -1400 && z >= 960 && z <= 1026
}

// Use the polygon from the paving mesh, including both tapered aprons.
// Exclude the two reflecting basins and the bridge to the front door.
export function pavedDrive(x: number, z: number) {
  if (!nearGarden(x, z)) return false
  const p = local(x, z)
  return p.z < 0 && !porchSurface(p.x, p.z) && inside(p.x, p.z, setts)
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
  const p = local(x, z)
  if (p.z < 0) {
    if (porchSurface(p.x, p.z) === 'bridge') return entry
    if (inside(p.x, p.z, setts)) return { y: streets.surface(x, z) + lift(p.x, p.z), sound: 'asphalt' as const }
    return
  }
  if (p.z < 9.65) return
  if (p.z <= 13.93 && p.x >= -21.02 && p.x <= -7.68) return loggia
  if (inside(p.x, p.z, deck) && !inside(p.x, p.z, mainPool) && !inside(p.x, p.z, smallPool)) return timber
}

export function contactHeight(streets: Streets, x: number, z: number) {
  return gardenFloor(x, z, streets)?.y ?? streets.surface(x, z)
}
