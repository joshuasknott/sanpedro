// Calle 8, across the private sett lane (OSM way 576772582). The gate
// casts a distinctive three-arch shadow on IGN PNOA at 320526,4037467.
export const gate = { x: -1348.25, z: 1590.13, ux: 0.85, uz: -Math.sqrt(1 - 0.85 ** 2) }

export function puebloClearance(x: number, z: number, margin = 0): boolean {
  const dx = x - gate.x,
    dz = z - gate.z
  if (Math.abs(dx) > 29 + margin || Math.abs(dz) > 29 + margin) return false
  const along = dz * gate.ux - dx * gate.uz
  const across = dx * gate.ux + dz * gate.uz
  return along >= -6.7 - margin && along <= 27 + margin && Math.abs(across) <= 4.15 + margin
}
