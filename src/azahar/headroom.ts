import { ease, type Point } from '../math.ts'
import { cos, level, local, sin } from './site.ts'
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

// The raised walking camera needs clearance along the whole boom. A
// lintel can hide the player even with the lens beyond its outer face.
export function portalFollow(visit: GardenVisit, walker: Point, sn: number, cs: number, radius: number) {
  if (walker.x < -1480 || walker.x > -1400 || walker.z < 940 || walker.z > 1020) return
  const p = local(walker.x, walker.z)
  const u = sn * cos + cs * sin,
    v = cs * cos - sn * sin
  for (const gate of visit.gates) {
    const x = p.x - gate.x,
      z = p.z - gate.z
    if (Math.hypot(x, z) > gate.length + radius + 4) continue
    const east = gate === visit.east
    const half = gate.length / 2
    let gap = 2
    const steps = Math.max(1, Math.ceil(radius / 0.16))
    for (let i = 0; i <= steps; i++) {
      const r = (radius * i) / steps
      const a = x + u * r,
        b = z + v * r
      const across = Math.abs(a * gate.dx + b * gate.dz - half) - half
      const out = (a * gate.dz - b * gate.dx) * (east ? 1 : -1)
      const depth = east ? Math.abs(out + 0.245) - 1.1 : Math.abs(out) - 0.35
      gap = Math.min(gap, Math.max(across - 0.65, depth))
      // The square inner returns extend past the rounded collision ends.
      if (across > -0.14 && across < 0.55 && out > -1.25 && out < 0.76) {
        radius = Math.max(0, r - 0.25)
        break
      }
    }
    // Leave the near plane below the soffit lights but above the car roof.
    if (gap < 2) return { radius, ceiling: level + (east ? 2.3 : 2), weight: ease(1 - gap / 2) }
  }
}
