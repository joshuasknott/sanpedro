import { nearPolygon } from '../trees/siting.ts'
import { carPark } from './gravel.ts'
import seto from './seto.json' with { type: 'json' }
import { cornerPlot, golfPlot, northPlot, southPlot } from './sites.ts'

export function onRecentSite(x: number, z: number, margin = 0) {
  for (const [west, north, east, south, ring] of grounds) {
    if (x < west - margin || x > east + margin || z < north - margin || z > south + margin) continue
    if (nearPolygon(x, z, ring, margin)) return true
  }
  return false
}

const grounds = [cornerPlot, golfPlot, carPark, seto.plot, southPlot, northPlot].map((p) => {
  const xs = p.filter((_, i) => i % 2 === 0),
    zs = p.filter((_, i) => i % 2 === 1)
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), p] as const
})
