import type { Batch, V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { laneCenter } from './sites.ts'

// Metres from the arch. OpenStreetMap way 576772582 reaches its first
// bend at (-1331.27, 1620.18). Widen the walks to the surveyed frontages
// on either side, including the short alley between the western houses.
export function paveLane(streets: Streets, point: (u: number, h: number, d: number) => V, lane: Batch) {
  function section(d: number) {
    const center = laneCenter(d)
    // Oblique sections through the curve need more width to maintain
    // the same kerb-to-kerb distance perpendicular to the centre line.
    const slope = laneCenter(d + 0.5) - laneCenter(d - 0.5)
    const scale = Math.hypot(1, slope)
    const west = -4.55 - Math.max(0, d - 22) * 0.166 - Math.max(0, d - 34.7) * 0.64
    const east =
      4.44 + d * 0.024 - Math.max(0, d - 20) * 0.088 - Math.max(0, d - 31.5) * 0.28 - Math.max(0, d - 43.25) * 0.9
    const edge = (u: number, lift: number): V => {
      // The two Calle 8 pavement edges meet on a mitre just east of centre.
      const v = d === -5 ? Math.min(-5.14 - 0.055 * u, -5.05 - 0.268 * u) : d
      const [x, , z] = point(u, 0, v)
      const ramp = Math.max(0, Math.min(1, (v + 4.8) / 1.8, (46 - d) / 2))
      return [x, streets.surface(x, z) + 0.018 + lift * ramp, z]
    }
    const half = (s: number) => {
      const inner = center + 2.19 * scale * s
      return [
        edge(center + 0.014 * s, 0),
        edge(inner, 0),
        edge(inner, 0.061),
        edge(inner + 0.155 * scale * s, 0.061),
        edge(s < 0 ? west : east, 0.061),
      ]
    }
    return [half(-1), half(1)]
  }

  let prev = section(-5)
  for (let d = -4; d <= 46; d++) {
    const next = section(d)
    for (let i = 0; i < 2; i++) {
      const a = prev[i],
        b = next[i]
      // Shared stone sheet: three staggered units by six. The tight
      // repeats read as 19 x 13 cm setts with a pale centre joint.
      const tone = d % 5 === 0 ? 1.78 : 1.86
      const u = (d - 1) * 1.75
      lane.quad(a[0], b[0], b[1], a[1], 0xc6d7ef, 1.75, 2.82, u, 0, tone, tone * 0.83)
      lane.quad(a[1], b[1], b[2], a[2], 0xddd3c6, 0.57, 0.07, (d - 1) * 0.57, 0, 1.45, 2.75)
      lane.quad(a[2], b[2], b[3], a[3], 0xfffbef, 0.57, 0.145, (d - 1) * 0.57, 0.01, 3.4, 3.4)
      const width = Math.hypot(a[4][0] - a[3][0], a[4][2] - a[3][2])
      lane.quad(a[3], b[3], b[4], a[4], 0xffcc92, 0.9, width * 0.65, (d - 1) * 0.9, 0, 1.9, 1.22)
    }
    lane.quad(prev[0][0], next[0][0], next[1][0], prev[1][0], 0xdce6ef, 1, 0.025, d, 0, 2.2, 2.2)
    prev = next
  }
}
