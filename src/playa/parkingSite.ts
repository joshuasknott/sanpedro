import { inside } from '../math.ts'
import type { Car } from '../traffic/vehicles.ts'

// IGN PNOA Máxima Actualidad, 20 cm, EPSG:25830 · scne.es, CC BY 4.0.
// The line joins the two ends of the kerb behind the vehicles. The skew
// is metres of displacement along the kerb per metre out into the bay.
// Keep all distances in the ground plane, even on the fanned-out rows.
function row(
  x: number,
  z: number,
  a: number,
  b: number,
  count: number,
  skew: number,
  garden: 'wall' | 'lawn' | 'none' = 'none',
) {
  const length = Math.hypot(a - x, b - z),
    ux = (a - x) / length,
    uz = (b - z) / length
  const pitch = length / count
  function at(u: number, d: number) {
    return { x: x + (u + d * skew) * ux - d * uz, z: z + (u + d * skew) * uz + d * ux }
  }
  return { x, z, ux, uz, skew, count, length, pitch, garden, at }
}

export const bayDepth = 4.72
export const rows = [
  // Two courts behind the western flats.
  row(-1311.7, 1801.48, -1294.24, 1785.38, 9, 0.22),
  row(-1280.56, 1838.34, -1257.54, 1818.46, 11, 0.18),
  // The seaward row was empty on the flight. The inner row has a trio
  // of cars below the tree. Neither includes the adjoining access lane.
  row(-1188.0, 1758.47, -1167.32, 1738.49, 11, -0.43, 'wall'),
  row(-1223.28, 1712.49, -1200.91, 1690.97, 11, -0.46, 'lawn'),
  // Only the clearly striped groups under the canopy behind the long block.
  row(-1304.21, 1732.99, -1298.52, 1727.48, 3, -0.48),
  row(-1293.25, 1722.43, -1287.54, 1716.9, 3, -0.45),
  row(-1269.02, 1692.44, -1266.12, 1688.19, 2, -0.55),
]

// Identify the mapped parking polygons by a point inside each group,
// independent of the ordering of polygons in town.json.
const centres = rows.map((r) => r.at(r.length / 2, 2))
export function playaLot(p: number[]) {
  return centres.some(({ x, z }) => inside(x, z, p))
}

export function parkingClearance(x: number, z: number, pad = 0) {
  if (x < -1313 - pad || x > -1162 + pad || z < 1686 - pad || z > 1844 + pad) return false
  for (const r of rows) {
    const dx = x - r.x,
      dz = z - r.z
    const d = dz * r.ux - dx * r.uz
    if (d < -0.9 - pad || d > bayDepth + pad) continue
    const along = dx * r.ux + dz * r.uz
    const u = along - r.skew * Math.max(d, 0)
    const margin = 0.14 + pad * Math.hypot(1, r.skew)
    if (d < -0.27 - pad && (r.garden === 'none' || (r.garden === 'wall' && u + margin < 5))) continue
    if (u >= -margin && u <= r.length + margin) return true
  }
  return false
}

// Approximate car classes, paint and small variations of alignment. Use
// the traffic models for both rendering and the actual vehicle solids.
function car(
  group: number,
  bay: number,
  kind: number,
  paint: number,
  depth: number,
  turn: number,
  reverse = false,
): Car {
  const { at, ux, uz, pitch, skew } = rows[group]
  const k = skew + turn,
    sign = (reverse ? 1 : -1) / Math.hypot(1, k)
  return {
    pose: { ...at((bay + 0.5) * pitch, depth), dx: (ux * k - uz) * sign, dz: (uz * k + ux) * sign },
    kind,
    paint,
    taxi: false,
  }
}
export const playaCars = [
  car(0, 1, 0, 0xf2f1eb, 1.99, -0.11),
  car(0, 3, 1, 0x293441, 2.21, 0.041, true),
  car(0, 5, 0, 0xdddcd4, 1.98, -0.035),
  car(0, 6, 0, 0x252626, 2.09, 0.074),
  car(0, 8, 2, 0xeeeae2, 2.14, 0.026),
  car(1, 9, 1, 0xe9e9e6, 2.19, -0.13),
  car(3, 3, 0, 0xf0eee8, 2.03, 0.13, true),
  car(3, 4, 1, 0x8a9398, 2.06, -0.018),
  car(3, 6, 0, 0x46494a, 2.02, -0.043),
  car(4, 2, 0, 0xbec2c3, 2.07, -0.063),
  car(5, 0, 0, 0x383f43, 2.04, -0.061, true),
]
