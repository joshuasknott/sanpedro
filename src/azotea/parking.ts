import type { Car } from '../traffic/vehicles.ts'

// DGC lot 471, July 2025 IGN PNOA MA (CC BY 4.0 scne.es). The occupied
// drives and colours follow the aerial. Fit the cars to the modelled paving,
// including the white car at 3 which would overhang the drive crosswise.
// Body styles and reversing directions are estimates.
function parked(x: number, z: number, dx: number, dz: number, kind: number, paint: number): Car {
  const length = Math.hypot(dx, dz)
  return { pose: { x, z, dx: dx / length, dz: dz / length }, kind, paint, taxi: false }
}

// Drives 3, 7 and 8 counting from the chapel. Leave the approach to each sill open.
export const azoteaCars = [
  parked(-1379.36, 872.48, -0.61543, -0.78819, 2, 0xf1f0eb),
  parked(-1357.46, 843.59, 0.5932, 0.80506, 0, 0x99bbd2),
  parked(-1353.06, 834.35, -0.62247, -0.78264, 1, 0xc9cfd2),
]
