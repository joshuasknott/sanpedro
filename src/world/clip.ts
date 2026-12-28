import { mix } from '../math.ts'
import type { V } from './batch.ts'

// Intersect one clockwise ground facet with a convex paving panel.
// Carry its original height through every cut, including the kerb seam.
export function clip(face: V[], ring: number[]) {
  for (let i = 0; i < ring.length && face.length >= 3; i += 2) {
    const x = ring[i],
      z = ring[i + 1],
      dx = ring[(i + 2) % ring.length] - x,
      dz = ring[(i + 3) % ring.length] - z
    let a = face[face.length - 1]
    let d = dx * (a[2] - z) - dz * (a[0] - x)
    const clipped: V[] = []
    for (const b of face) {
      const e = dx * (b[2] - z) - dz * (b[0] - x)
      if (d * e < 0) {
        const t = d / (d - e)
        clipped.push([mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)])
      }
      if (e >= 0) clipped.push(b)
      a = b
      d = e
    }
    face = clipped
  }
  return face
}
