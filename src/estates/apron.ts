import { mix } from '../math.ts'
import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { galleryGate } from './galerias-site.ts'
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
  if (g.open) return 0.97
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
  if (g.open) {
    lay(-g.inset, g.half - g.post / 2 - 0.07)
    return
  }
  lay(-g.inset, g.half - 0.07)
  // The custom courts on Calles 8 and 14 begin at the inside jambs.
  if (galleryGate(g.x, g.z)) return
  if (Math.abs(g.x + 1386.285) < 0.01 && Math.abs(g.z - 1139.35) < 0.01) return
  const n = Math.ceil((g.depth - g.inset) / 1.85)
  for (let i = 1; i <= n; i++) {
    const t = i / n
    lay(-mix(g.inset, g.depth, t), mix(g.half - 0.07, 1.56, Math.min(1, t * 2)))
  }
}

export function apronFloor(streets: Streets, x: number, z: number) {
  return streets.index ? streets.surface(x, z) : streets.height(x, z) + 0.135
}

// Supply the same rails to the paving mesh and the contact surface.
// Taper to a nearly flush mouth, allowing for the pavement crown.
export function apronCourses(streets: Streets, g: Gate, style: Palette) {
  // The turning head on Calle 13 changes grade across the mouth and
  // halfway up the apron. Span each half with four narrow panels.
  const bend = g.open && g.x === -1042.42 && g.z === 1497.05
  function point(u: number, d: number, lift: number): V {
    const [x, , z] = at(g, u, 0, d)
    return [x, apronFloor(streets, x, z) + lift, z]
  }
  function course(d: number, half: number, lift: number) {
    const p = (u: number) => point(u, d, lift)
    if (bend) {
      const inner = Array.from({ length: 9 }, (_, i) => p((half - 0.12) * (i / 4 - 1)))
      return [p(-half), ...inner, p(half)]
    }
    return [p(-half), p(0.12 - half), p(0), p(half - 0.12), p(half)]
  }
  const lip = driveLip(streets, g, style)
  const mouth = g.span - 0.15
  const first = course(lip, mouth, 0)
  let rise = 0
  const stride = bend ? 1 : 2
  for (let i = stride; i < first.length; i += stride) {
    const a = first[i - stride],
      b = first[i]
    const mid = bend
      ? apronFloor(streets, (a[0] + b[0]) / 2, (a[2] + b[2]) / 2)
      : point(i === 2 ? -mouth / 2 : mouth / 2, lip, 0)[1]
    rise = Math.max(rise, mid - (a[1] + b[1]) / 2)
  }
  const lift = 0.007 + 1.5 * rise
  for (const p of first) p[1] += lift
  const rows = [first]
  apronRows(g, (d, half) => {
    if (bend) rows.push(course((lip + d) / 2, (mouth + half) / 2, (lift + 0.044) / 2))
    rows.push(course(d, half, 0.044))
  })
  return rows
}
