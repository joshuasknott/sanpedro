import { inside } from '../math.ts'
import type { Streets } from '../world/town.ts'

// Calle 16, one plot north of Azahar. Local axes follow the long edge of
// the DGC pool. Paths, trees, dark surround and beds traced on IGN PNOA MA
// (July 2025, CC BY 4.0 scne.es). Heights and finishes inferred from grade.
const length = Math.hypot(8.04, 5.66)
export const ux = 8.04 / length,
  uz = -5.66 / length
export function canalPoint(u: number, v: number): [number, number] {
  return [-1449.7 + ux * u - uz * v, 965.59 + uz * u + ux * v]
}

// Top is 10 cm below the stone lip. Continue the three shallow nosings
// into the bank so that only the lower, southern end needs all three.
export const stage = 25.835
export const drop = 0.157
export const levels = [0, 1, 2, 3].map((i) => {
  const r = i * 0.33
  return [
    [-7.93 - r, -3.62 - 1.55 * r],
    [-5.63 - r * 0.4, -2.52 - r],
    [-2.72, -1.74 - r],
    [2.9, -1.74 - r],
    [4.42 + r * -0.3, -1.98 - r],
    [7.35 - r * 0.42, -3.65 - r],
    [9.35 - r * 0.25, -5.07 - r],
    [11.83 + r, -5.07 - r],
    [11.83 + r, 4.41 + 0.45 * r],
    [7.64 + r * 0.44, 8.1 + r],
    [-7.93 - r, 8.1 + r],
  ]
})
const rings = levels.map((ring) => ring.flatMap(([u, v]) => canalPoint(u, v)))
export const canalRim = rings[3]
const floors = levels.map((_, i) => ({ y: stage - drop * i, sound: 'bridge' as const }))

// Two paths fan out from a single landing, leaving the blue channel
// and the individual round trees clear. The outer turn meets the steps.
export const canalWalk = [
  [-1.47, -13.92],
  [1.64, -13.92],
  [1.64, -13.3],
  [2.53, -13.3],
  [9.45, -6.22],
  [9.72, -4.86],
  [8.36, -4.15],
  [8.06, -5.56],
  [6.85, -6.88],
  [2.04, -11.91],
  [-2.1, -11.91],
  [-7.52, -6.23],
  [-6.18, -3.86],
  [-7.39, -3.18],
  [-9.18, -6.36],
  [-2.76, -13.3],
  [-1.47, -13.3],
]
export const canalPath = canalWalk.flatMap(([u, v]) => canalPoint(u, v))

const basins = new WeakMap<Streets, number[]>()
export function canalFloor(x: number, z: number, streets: Streets) {
  if (x < -1464 || x > -1432 || z < 947 || z > 979) return
  const path = inside(x, z, canalPath)
  if (!path && !inside(x, z, canalRim)) return
  let water = basins.get(streets)
  if (!water) {
    water = streets.data.pools.find((r) => r[0] === -1443.06 && r[1] === 963.86)
    if (!water) return
    basins.set(streets, water)
  }
  if (inside(x, z, water)) return
  const ground = streets.surface(x, z) + (path ? 0.027 : 0)
  for (let i = 0; i < rings.length; i++)
    if (inside(x, z, rings[i])) {
      const floor = floors[i]
      if (floor.y > ground) return floor
      break
    }
  if (path) return { y: ground, sound: 'asphalt' as const }
}

export const recliners = [
  [9.7, 0.06, 0.38, 0.41],
  [9.55, 1.68, 0.25, 0.16],
  [8.82, 4.08, 0.42, 0.64],
  [-5.82, 6.46, 2.92, 0.24],
]
export const canalSolids = recliners.flatMap(([u, v, a]) =>
  [-0.65, 0, 0.65].map((d) => {
    const [x, z] = canalPoint(u + d * Math.cos(a), v + d * Math.sin(a))
    return { x, z, r: 0.39 }
  }),
)
