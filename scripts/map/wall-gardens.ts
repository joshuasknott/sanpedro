// Runtime input for wall-gardens.py. Match the effective wall palette
// after joinWalls, including separate pedestrian doors beside drives.
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fronts, profiles } from '../../src/estates/fronts.ts'
import { layout } from '../../src/estates/layout.ts'
import { masonry } from '../../src/estates/masonry.ts'
import { pools } from '../../src/estates/pools.ts'
import { distance } from '../../src/math.ts'
import { plantings } from '../../src/trees/planting.ts'
import doors from '../../src/villas/approaches.json' with { type: 'json' }
import { loadMap } from './placements.ts'
import { houses } from './wing-survey.ts'

export function wallBeds() {
  const survey = new Map(
    profiles.map(([seed], i) => {
      const row = fronts[i + fronts.length - profiles.length]
      return [row.slice(2).join(','), seed]
    }),
  )
  const edges = [],
    drives = [],
    gates = []
  for (const p of layout([])) {
    const { gate, points, entry } = p
    if (gate) {
      const { x, z, ux, uz, span, depth } = gate
      const corner = (u: number, d: number) => [x + ux * u + uz * d, z + uz * u - ux * d]
      // Keep the entire splay plus the paved interior lane free.
      gates.push(corner(0, gate.inset + 1))
      const w = Math.max(span, 2.4)
      drives.push([corner(-w, -0.5), corner(w, -0.5), corner(w, depth + 0.2), corner(-w, depth + 0.2)])
    }
    const style = p.wall?.style ?? p.style
    if (p.boundary || style.frontage || style.crossing || style.court) continue
    const seed = survey.get(points.flatMap((q) => [q.x, q.z]).join(','))
    if (seed === undefined) continue
    const trim = p.wall?.trim ?? masonry(p)
    const backing = (trim.screen ? 1 : 0) + (style.hedge ? 2 : 0)
    for (let j = 0; j < points.length - 1; j++) {
      if (j === entry) continue
      const a = points[j],
        b = points[j + 1],
        w = distance(a, b)
      if (w < 1.9) continue
      // sideDoor() uses the original plot style, even on a joined return.
      const wicket =
        gate && j === entry + 1 && !p.style.hedge && p.style.height >= 1.43 && gate.span >= 3.08 && w >= 5.5
      const start = wicket ? 3.75 : 0.44
      if (w - start > 1.45) edges.push({ a, b, start, seed, h: style.height, backing })
    }
  }
  return { edges, drives, gates }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { streets } = loadMap()
  const decks = pools(streets, []).map(({ ring, width }) =>
    ring.map((q) => [q.x + q.nx * width, q.z + q.nz * width]),
  )
  const homes = [...houses(streets)]
  const porches = homes.flatMap((h) => h.porches)
  const preferred: Record<string, number | undefined> = doors
  const entries = homes.map((h) => h.doors.find((d) => d.id === (preferred[h.key] ?? h.entry))).filter(Boolean)
  const { plants, solids } = plantings(streets)
  for (const { x, z, width, kind } of plants) {
    if (kind === 'hedge' || kind === 'oleander' || kind === 'bougainvillea') solids.push({ x, z, r: width })
  }
  const trees = solids.filter((p) => p.x < -350 && p.x > -1900 && p.z > 630 && p.z < 2250)
  console.log(JSON.stringify({ ...wallBeds(), decks, porches, entries, trees }))
}
