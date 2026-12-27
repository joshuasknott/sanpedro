import type { Pose } from '../traffic/vehicles.ts'

// Metres along Calle 17 and into the park, from the path opposite the chapel.
const x0 = -1418.74,
  z0 = 863.98
const angle = Math.atan2(20.46, 34.98)
export const alongX = Math.cos(angle),
  alongZ = Math.sin(angle)
export const aisle = 13.55,
  pitch = 2.65,
  gate = -pitch / 2
export const skew = 0.15
export function parkingPoint(u: number, v: number) {
  return { x: x0 + u * alongX + v * alongZ, z: z0 + u * alongZ - v * alongX }
}

// The municipal photograph shows two rows of open-cell parking. The precise
// split and angle are inferred. Leave one bay-width clear on the gate axis.
export const parkingBays: Pose[] = []
for (const side of [-1, 1]) {
  const length = Math.hypot(1, skew)
  for (let i = 0; i < 12; i++) {
    if (i === 5) continue
    parkingBays.push({
      ...parkingPoint((i - 5.5) * pitch, aisle + side * 5.5),
      dx: (side * alongZ + skew * alongX) / length,
      dz: (-side * alongX + skew * alongZ) / length,
    })
  }
}

export function parkingClearance(x: number, z: number, pad = 0) {
  const dx = x - x0,
    dz = z - z0
  if (Math.abs(dx) > 34 + pad || Math.abs(dz) > 34 + pad) return false
  const u = dx * alongX + dz * alongZ,
    v = dx * alongZ - dz * alongX
  return (
    (Math.abs(u) <= 19.65 + pad && Math.abs(v - aisle) <= 10.15 + pad) ||
    (Math.abs(u) <= 26 + pad && Math.abs(v - aisle) <= 3.05 + pad) ||
    (Math.abs(Math.abs(u) - 19) <= 0.75 + pad && v >= 23.55 - pad && v <= 27.2 + pad)
  )
}
