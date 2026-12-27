// Calle 8, across the private sett lane (OSM way 576772582). The gate
// casts a distinctive three-arch shadow on IGN PNOA at 320526,4037467.
export const gate = { x: -1348.25, z: 1590.13, ux: 0.85, uz: -Math.sqrt(1 - 0.85 ** 2) }

// Across the gate axis, through the first turn of OSM way 576772582.
// Keep trees and their collision volumes clear of the same curved strip.
export function laneCenter(d: number) {
  if (d <= 18) return 0
  if (d <= 34.5) return -1.4 * ((d - 18) / 16.5) ** 2
  const t = d - 34.5
  return -1.4 - t * (0.17 + 0.0454 * t)
}

export function puebloClearance(x: number, z: number, margin = 0): boolean {
  const dx = x - gate.x,
    dz = z - gate.z
  if (Math.abs(dx) > 29 + margin || Math.abs(dz) > 49 + margin) return false
  const along = dz * gate.ux - dx * gate.uz
  if (along < -6.7 - margin || along > 46 + margin) return false
  const across = dx * gate.ux + dz * gate.uz
  const d = Math.min(along, 46)
  const width = 4.15 + Math.max(0, d - 34.5) * 0.19
  return Math.abs(across - laneCenter(d)) <= width + margin
}
