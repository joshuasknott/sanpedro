import { ease, type Point } from '../math.ts'
import { cos, local, sin } from './site.ts'
import type { GardenVisit } from './visit.ts'

// The lintels span the driveway even with the sliding leaves fully open.
// Ease into a low, short chase shot as the car turns into either portal.
// Use distance rather than elapsed time so reversing follows the same arc.
export function portalChase(visit: GardenVisit, car: Point, sn: number, cs: number) {
  if (car.x < -1480 || car.x > -1400 || car.z < 940 || car.z > 1020) return 0
  const p = local(car.x, car.z)
  const u = sn * cos + cs * sin,
    v = cs * cos - sn * sin
  for (const gate of visit.gates) {
    const x = p.x - gate.x,
      z = p.z - gate.z
    const across = Math.abs(x * gate.dx + z * gate.dz - gate.length / 2) - gate.length / 2
    if (across >= 3) continue
    const facing = u * gate.dz - v * gate.dx
    // Leave cars passing along the street alone. Positive distance means
    // the car has crossed, but the camera may still be under the lintel.
    const d = (z * gate.dx - x * gate.dz) * Math.sign(facing)
    if (d <= -7 || d >= 18) continue
    return ease((Math.abs(facing) - 0.15) / 0.42) * ease(1 - across / 3) * ease((d + 7) / 8) * ease((18 - d) / 11.5)
  }
  return 0
}
