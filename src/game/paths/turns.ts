import { distance, type Point } from '../../math.ts'

// Measure the change of direction across several metres on each side of
// a corner. A jog in a paving line should not read as two rapid turns.
export function walkingTurn(from: Point, path: readonly Point[]) {
  if (path.length < 3) return
  let ahead = distance(from, path[1])
  for (let i = 1; i < path.length - 1 && ahead <= 22; i++) {
    const corner = path[i]
    let j = i - 1,
      k = i + 1
    while (j > 0 && distance(path[j], corner) < 3.5) j--
    while (k < path.length - 1 && distance(corner, path[k]) < 3.5) k++
    const a = path[j],
      b = path[k]
    const ax = corner.x - a.x,
      az = corner.z - a.z,
      bx = b.x - corner.x,
      bz = b.z - corner.z
    const before = Math.hypot(ax, az),
      after = Math.hypot(bx, bz)
    if (before > 0.9 && after > 1.6 && ax * bx + az * bz < before * after * 0.61) {
      return { left: ax * bz - az * bx < 0, metres: Math.max(1, Math.round(ahead)) }
    }
    ahead += distance(corner, path[i + 1])
  }
}
