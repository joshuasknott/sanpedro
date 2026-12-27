import { clamp, Grid } from '../math.ts'
import profile from './tables.json' with { type: 'json' }

// © OpenStreetMap contributors, ODbL 1.0. The centres are traffic_calming=table
// nodes. Directions bisect the adjacent way segments. The rise, ramp lengths
// and clearances to the gutter are modelled, not measured at the sites.
export const { tables, rise, ramp, halfLength, taper } = profile
export type Table = (typeof tables)[number]
export const foot = halfLength + ramp

const grid = new Grid<Table>(12)
let west = Infinity,
  east = -Infinity,
  north = Infinity,
  south = -Infinity
for (const t of tables) {
  const r = Math.hypot(foot, t.halfWidth)
  grid.add(t.x, t.z, t, r)
  west = Math.min(west, t.x - r)
  east = Math.max(east, t.x + r)
  north = Math.min(north, t.z - r)
  south = Math.max(south, t.z + r)
}

// The compiler cuts the asphalt at the foot, crown and four corner seams.
// Taking the lower of the two slopes keeps each of those panels planar.
export function tableHeight(x: number, z: number) {
  if (x < west || x > east || z < north || z > south) return 0
  for (const t of grid.at(x, z)) {
    const u = x - t.x,
      v = z - t.z
    const along = Math.abs(u * t.dx + v * t.dz)
    const across = Math.abs(v * t.dx - u * t.dz)
    if (along < foot && across < t.halfWidth) {
      return rise * clamp(Math.min((foot - along) / ramp, (t.halfWidth - across) / taper))
    }
  }
  return 0
}
