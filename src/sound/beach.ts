import { calle6aSand } from '../bajada/sand.ts'
import { clamp, ease, Grid } from '../math.ts'
import type { Streets } from '../world/town.ts'

// The coast group owns the visible decks, but the sound snapshot has no
// scene reference. Mirror the three timber runs from coast/guadalmina.ts
// in local metres, including the setback at the Calle 9A fork.
const boards = [
  [-1483.41, 2114.12, -1.101, 2.1, 26.65],
  [-1117.7, 1781.5, -0.532, 0, 36],
  [-1061, 1731.5, -0.595, 0, 34],
].map(([x, z, angle, start, end]) => ({ x, z, start, end, c: Math.cos(angle), s: Math.sin(angle) }))

export function boardwalk(x: number, z: number) {
  if (x < -1485 || x > -1039 || z < 1730 || z > 2129) return false
  for (const b of boards) {
    const dx = x - b.x,
      dz = z - b.z
    const along = dz * b.c - dx * b.s
    if (along >= b.start && along <= b.end && Math.abs(dx * b.c + dz * b.s) <= 1.5) return true
  }
  return false
}

type Leg = { x: number; z: number; dx: number; dz: number; length2: number }
const trails = new WeakMap<Streets, Grid<Leg>>()

// Render-only finish on kind 5. Index the same two OSM ways as bajada/sand
// and the Calle 9A spur in world/ground, only on the first coastal strike.
function indexTrails(streets: Streets) {
  const grid = new Grid<Leg>(32)
  for (const p of streets.data.paths) {
    if (p[0] !== 0) continue
    const coast = p[1] === -1610.52 && p[2] === 2251 && p.at(-2) === 53.15 && p.at(-1) === 873.71
    const spur = p[1] === -1483.41 && p[2] === 2114.12 && p.at(-2) === -1525.95 && p.at(-1) === 2048.33
    if (!coast && !spur) continue
    for (let i = 1; i + 3 < p.length; i += 2) {
      const x = p[i],
        z = p[i + 1],
        dx = p[i + 2] - x,
        dz = p[i + 3] - z
      const length2 = dx * dx + dz * dz
      if (length2) grid.add(x, z, { x, z, dx, dz, length2 }, 1.1, x + dx, z + dz)
    }
  }
  trails.set(streets, grid)
  return grid
}

// Undefined is paving, zero is the loose shoulder. Leave the hard apron
// around the one service-road crossing and the two tapered ends intact.
export function sandPacking(streets: Streets, x: number, z: number) {
  if (x < -1608.52 || x > 64 || z < 876.71 || z > 2253) return
  if ((x + 42.5) ** 2 + (z - 980.94) ** 2 < 4.9 ** 2) return
  const grid = trails.get(streets) ?? indexTrails(streets)
  let best = Infinity
  for (const leg of grid.at(x, z)) {
    const u = x - leg.x,
      v = z - leg.z
    const t = clamp((u * leg.dx + v * leg.dz) / leg.length2)
    best = Math.min(best, (u - t * leg.dx) ** 2 + (v - t * leg.dz) ** 2)
  }
  if (best <= 1.1 ** 2) return 1 - ease((Math.sqrt(best) - 0.28) / (0.87 - 0.28))
  if (calle6aSand(x, z)) return 0
}
