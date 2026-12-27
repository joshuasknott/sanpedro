import { clamp } from '../../math.ts'

// The short wooden footbridge in Linda Vista (OSM way 614282759). This
// sits inland of the mouth, separate from the proposed coastal boardwalk.
export const chopoBridge = [-290.3, 1146.29, -286.28, 1137.11] as const

export function overChopo(x: number, z: number) {
  const [ax, az, bx, bz] = chopoBridge
  const dx = bx - ax,
    dz = bz - az
  const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))
  return (x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2 < 0.8 ** 2
}
