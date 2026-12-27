import { mix } from '../math.ts'
import type { Streets } from '../world/town.ts'
import { at, type Gate, type Palette } from './layout.ts'

// Back of the turning pavement at the Calles 4/5 roundabout.
export const cornerLip: [number, number][] = [
  [-1415.46, 902.65],
  [-1415.55, 901.51],
  [-1419, 899.98],
  [-1419.2, 899.88],
  [-1419.35, 899.98],
  [-1420, 900.48],
  [-1423.04, 902.67],
  [-1422.99, 903.26],
]

export function driveLip(streets: Streets, g: Gate, style: Palette) {
  // The face of each entrance meets the back of the pavement, never its kerb.
  const corner = style.frontage === 'ochre'
  let lip = corner ? 0 : 1.04
  for (const u of [0, g.span, -g.span]) {
    const [x, , z] = at(g, u, 0, 0)
    lip = Math.min(lip, (streets.nearest(x, z)?.edge ?? 2.5) - 1.76)
  }
  // The kerb bends inward between the two ends of the fairway apron.
  if (style.crossing === 'fairway') lip -= 0.04
  return lip
}

// Both the rendered paving and the ground-cover mask follow these cross sections.
export function apronRows(g: Gate, lay: (d: number, half: number) => void) {
  lay(-g.inset, g.half - 0.07)
  const n = Math.ceil((g.depth - g.inset) / 1.85)
  for (let i = 1; i <= n; i++) {
    const t = i / n
    lay(-mix(g.inset, g.depth, t), mix(g.half - 0.07, 1.56, Math.min(1, t * 2)))
  }
}
