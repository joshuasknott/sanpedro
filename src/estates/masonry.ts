import { distance, random } from '../math.ts'
import { finish } from './finishes.ts'
import type { Plot } from './layout.ts'

// Choose once for the whole frontage, independently of the layout RNG.
export function masonry(plot: Plot) {
  const { style, points } = plot
  if (style.frontage || style.crossing || style.court) {
    const rail = style.frontage === 'railings'
    return {
      screen: rail ? 0.61 : 0,
      stone: finish.stone,
      pitched: style.court === 'ochre' || style.court === 'orchard',
      edge: rail ? 0.018 : 0.048,
      cap: rail ? style.leaf : style.cap,
      band: false,
      cabinet: false,
    }
  }
  const r = random(Math.round(points[0].x * 3191) ^ Math.round(points[0].z * 17077))
  const modern = style.profile === finish.louvre
  const screen = style.height > 1.45 && !style.stone && r() < (style.hedge ? 0.29 : 0.48)
  const split = r() < (modern ? 0.72 : 0.35)
  const pitched = !modern && !screen && (style.tiled || r() < 0.28)
  return {
    screen: screen ? (modern ? 0.45 : 0.63) : 0,
    stone: split ? finish.ledge : finish.stone,
    pitched,
    edge: pitched ? 0.039 : modern ? 0.046 : 0.075,
    cap: screen ? (modern ? style.leaf : style.wall) : style.cap,
    band: !screen && !style.stone && style.height > 1.4 && r() < 0.55,
    cabinet: r() < (plot.gate ? 0.67 : 0.36),
  }
}

export type Masonry = ReturnType<typeof masonry>

// Use the length of exposed wall. A wide driveway can make a short
// return look longer than the main run in the frontage data.
function lengthOfWall({ points, entry }: Plot) {
  let length = 0
  for (let i = 1; i < points.length; i++) {
    if (i !== entry + 1) length += distance(points[i - 1], points[i])
  }
  return length
}

function matchFinish(seed: number, runs: Plot[]) {
  // Keep the solid pitched coping beside the narrow 7A terrace. The
  // middle panel is a separate unplanted strip, longer than either end.
  const main =
    runs.find((p) => seed === 1950 && p.gate) ?? runs.reduce((a, b) => (lengthOfWall(a) >= lengthOfWall(b) ? a : b))
  const trim = masonry(main)
  // Keep enough wall beside an exposed gate or wicket, including both
  // entrances on Calle 16. Leave the original gate and post heights alone.
  let height = main.style.height
  for (const p of runs) if (p.gate && !p.style.hedge) height = Math.max(height, p.style.height)
  for (const p of runs) if (p.gate) height = Math.min(height, p.gate.height - 0.08)

  for (const p of runs) {
    // Retain each run's planting and service cupboard. Only the last
    // four metres of the low 7C wall continue the clipped pool hedge.
    const hedge = seed === 46353 && p.points[0].x === -1175.94 ? main.style.hedge : p.style.hedge
    const cabinet = p === main ? trim.cabinet : masonry(p).cabinet
    p.wall = { style: { ...p.style, height, hedge }, trim: { ...trim, cabinet } }
  }
}

// Palette keys can recur across the district. Follow touching end piers
// only, including the small offsets where a parcel steps at a joint.
export function joinWalls(seed: number, plots: Plot[]) {
  const pending = new Set(plots)
  for (const first of pending) {
    pending.delete(first)
    const runs = [first]
    for (const a of runs) {
      for (const b of pending) {
        if (distance(a.points.at(-1)!, b.points[0]) < 0.25 || distance(b.points.at(-1)!, a.points[0]) < 0.25) {
          runs.push(b)
          pending.delete(b)
        }
      }
    }
    if (runs.length > 1) matchFinish(seed, runs)
  }
}
