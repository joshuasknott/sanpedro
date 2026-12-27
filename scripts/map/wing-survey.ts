// Runtime geometry for wing-survey.py. Read the final map and decode levels
// through plan() so a change of packing precision can't move a sampled roof.
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isAzahar } from '../../src/azahar/site.ts'
import { fronts } from '../../src/estates/fronts.ts'
import { frontage, hinge } from '../../src/estates/layout.ts'
import { pools } from '../../src/estates/pools.ts'
import { centroid, edges } from '../../src/math.ts'
import { plantings } from '../../src/trees/planting.ts'
import { courtFinish } from '../../src/villas/court-wings.ts'
import { at, estate, houseSurvey, plan } from '../../src/villas/plan.ts'
import type { Streets } from '../../src/world/town.ts'
import { loadMap } from './placements.ts'

export function* houses(streets: Streets) {
  for (const b of streets.data.buildings) {
    const [floors, style, ...p] = b
    const record = houseSurvey(p)
    if (!record || isAzahar(b) || floors > 3) continue
    const key = Math.round(-p[0] * 100) + ',' + Math.round(p[1] * 100)
    let area = 0,
      min = Infinity,
      max = -Infinity
    edges(p, (x, z, u, v) => {
      area += (u * z - x * v) / 2
      const y = streets.height(x, z)
      min = Math.min(min, y)
      max = Math.max(max, y)
    })
    const base = min + (max - min) * 0.43 + 0.12
    const lot = { ...centroid(p), p, floors, style, area, base }
    if (!estate(lot) || courtFinish(key)) continue
    const v = plan(lot, streets, false)
    if (v.pueblo || v.fork || v.neighbour || v.complex || v.annex) continue
    const doors = v.sides
      .filter((s) => s.w >= 2.35)
      .map((s) => {
        const u = ((Math.floor((s.bays - 1) / 2) + 0.5) * s.w) / s.bays
        const [x, , z] = at(s, u, 0, 0)
        const [a, , b] = at(s, u, 0, 0.4)
        return { id: s.id, x, z, nx: -s.uz, nz: s.ux, drop: base - streets.height(a, b) - 0.135 }
      })
    const porches = v.porches.map(({ side, left, right, depth }) => {
      const point = (u: number, d: number) => {
        const [x, , z] = at(side, u, 0, d)
        return [x, z]
      }
      return [point(left, 0), point(right, 0), point(right, depth), point(left, depth)]
    })
    const tiers = v.tiers?.map((t) => ({ p: t.p, start: t.start, lower: !!t.rim?.length }))
    yield { key, p, doors, porches, entry: v.entry.id, tiers, tone: record[0] }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { streets } = loadMap()
  const gates = [],
    walls = []
  for (const [i, row] of fronts.entries()) {
    const plot = frontage(i)
    if (!plot) continue
    const { gate, surveyed } = plot
    const points = []
    for (let j = 2; j < row.length; j += 2) points.push({ x: row[j], z: row[j + 1] })
    if (gate) {
      points.splice(row[0] + 1, 0, hinge(gate, -1), hinge(gate, 1))
      gates.push({
        x: gate.x + gate.uz * (gate.inset + 1),
        z: gate.z - gate.ux * (gate.inset + 1),
        seed: surveyed?.[0],
      })
    }
    walls.push(points.map(({ x, z }) => [x, z]))
  }
  const decks = pools(streets, []).map(({ ring, width }) =>
    ring.map((q) => [q.x + q.nx * width, q.z + q.nz * width]),
  )
  const { plants, solids } = plantings(streets)
  for (const { x, z, kind, width } of plants) {
    if (kind === 'hedge' || kind === 'oleander' || kind === 'bougainvillea') solids.push({ x, z, r: width })
  }
  const trees = solids.filter(({ x, z }) => x < -350 && x > -1900 && z > 630 && z < 2250)
  console.log(JSON.stringify({ houses: [...houses(streets)], gates, walls, decks, trees }))
}
