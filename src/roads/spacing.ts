import { Grid } from '../math.ts'
import type { Mark } from './paint.ts'

interface Patch {
  x0: number
  x1: number
  z0: number
  z1: number
  points: number[]
  cycle: boolean
}

function footprint(m: Mark): Patch {
  const { a, b } = m,
    h = m.width * 0.5
  const x0 = a.x + a.dz * h,
    z0 = a.z - a.dx * h
  const x1 = a.x - a.dz * h,
    z1 = a.z + a.dx * h
  const x2 = b.x - b.dz * h,
    z2 = b.z + b.dx * h
  const x3 = b.x + b.dz * h,
    z3 = b.z - b.dx * h
  return {
    x0: Math.min(x0, x1, x2, x3),
    z0: Math.min(z0, z1, z2, z3),
    x1: Math.max(x0, x1, x2, x3),
    z1: Math.max(z0, z1, z2, z3),
    points: [x0, z0, x1, z1, x2, z2, x3, z3],
    cycle: m.cycle,
  }
}

function separated(a: number[], b: number[]) {
  for (let i = 0; i < 8; i += 2) {
    const x = a[i],
      z = a[i + 1],
      dx = a[(i + 2) % 8] - x,
      dz = a[(i + 3) % 8] - z
    let outside = true
    for (let j = 0; j < 8; j += 2) {
      if (dx * (b[j + 1] - z) - dz * (b[j] - x) < -1e-8) {
        outside = false
        break
      }
    }
    if (outside) return true
  }
  return false
}

function overlaps(a: Patch, b: Patch) {
  if (a.cycle !== b.cycle || a.x0 >= b.x1 || b.x0 >= a.x1 || a.z0 >= b.z1 || b.z0 >= a.z1) return false
  return !separated(a.points, b.points) && !separated(b.points, a.points)
}

/** Close OSM axes can overlap once widened to the rendered carriageways.
 * Keep the earlier item in order of importance (crossings, controls, arrows,
 * lines). No drawn decal straddles or redraws another one. */
export function distinct(marks: Mark[]) {
  const grid = new Grid<Patch>(12)
  return marks.filter((m) => {
    const a = footprint(m),
      p = a.points
    // Mitre at a tight inside bend can fold a very short offset segment.
    for (let i = 0; i < 8; i += 2) {
      const j = (i + 2) % 8,
        k = (i + 4) % 8
      if ((p[j] - p[i]) * (p[k + 1] - p[i + 1]) - (p[j + 1] - p[i + 1]) * (p[k] - p[i]) >= 0) return false
    }
    for (let xx = Math.floor(a.x0 / 12); xx <= Math.floor(a.x1 / 12); xx++) {
      for (let zz = Math.floor(a.z0 / 12); zz <= Math.floor(a.z1 / 12); zz++) {
        for (const b of grid.at(xx * 12, zz * 12)) if (overlaps(a, b)) return false
      }
    }
    grid.add(a.x0, a.z0, a, 0, a.x1, a.z1)
    return true
  })
}
