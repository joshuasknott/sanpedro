import { at, houseSurvey, type Side } from '../villas/plan.ts'
import type { Streets } from '../world/town.ts'

// One continuous 1999 row. DGC INSPIRE Building/BuildingPart, 27 Dec
// 2026, CC BY 4.0. Split the two existing surveys between the projecting
// bays. A mark is the flat vertex offset plus a fraction of the next edge.
// Consecutive houses interpolate the same point, even at the bend.
const ground = [
  [184, 0],
  [178.485, 4.46],
  [174, 12],
  [166, 18],
  [158, 24.36],
  [150, 28.39],
  [142, 36],
  [134, 44],
  [126, 48.433],
  [116.602, 52.5],
  [110, 58],
  [102, 66],
  [94, 74],
  [88, 82],
]
const upper = [
  [0, 2],
  [204.485, 6.46],
  [196, 14],
  [184, 20],
  [172, 28],
  [160, 34.39],
  [148, 42],
  [140, 50],
  [132, 56],
  [122.602, 62.5],
  [116, 68],
  [108, 76],
  [104, 84],
  [102, 90],
]
// Recessed street faces opposite the garden. Threshold positions inferred
// from the porches and drive axes, independently graded on the 2.4 m fall.
const entries = [182, 174, 166, 158, 150, 142, 134, 126, 118, 116, 108, 100, 92]
export const floor = 3.27,
  doorWidth = 1.18,
  doorDepth = 0.42
const angle = (-29.4 * Math.PI) / 180
export const ux = Math.cos(angle),
  uz = Math.sin(angle)
export const across = (x: number, z: number) => x * ux + z * uz
export const depth = (x: number, z: number) => z * ux - x * uz

function edge(p: number[], a: number, b: number, id: number): Side {
  function point(mark: number) {
    const i = Math.floor(mark) % p.length,
      j = (i + 2) % p.length
    return [p[i] + (p[j] - p[i]) * (mark % 1), p[i + 1] + (p[j + 1] - p[i + 1]) * (mark % 1)]
  }
  const [x, z] = point(a),
    [xx, zz] = point(b),
    w = Math.hypot(xx - x, zz - z)
  return { id, x, z, w, ux: (xx - x) / w, uz: (zz - z) / w, bays: 1 }
}

function cut(p: number[], marks: number[][], i: number) {
  const [left, back] = marks[i],
    [right, end] = marks[i + 1]
  const sides: Side[] = []
  function follow(from: number, to: number) {
    let mark = from
    while (mark < to) {
      const id = Math.floor(mark),
        next = Math.min(to, id + 2)
      sides.push(edge(p, mark, next, id))
      mark = next
    }
  }
  // Negative edges join the previous (-1) and following (-2) house.
  sides.push(edge(p, left, back, i === 0 ? left : -1))
  follow(back, end)
  if (i === entries.length - 1) follow(end, right)
  else sides.push(edge(p, end, right, -2))
  follow(right, left || p.length)
  return sides
}

export function houses(p: number[], streets: Streets) {
  const offsets = houseSurvey(p)![1][1][2]
  const top = offsets.map((d, i) => (Math.round(p[i % 2] * 100) + 5 * d) / 100)
  return entries.map((id, i) => {
    const lower = cut(p, ground, i),
      upperWalls = cut(top, upper, i)
    const street = lower.find((s) => s.id === id)!
    const door =
      id === 118 ? street.w * 0.42 : id === 116 ? 3.211 : street.w / 2 + (i === 0 || i > 8 ? -0.86 : 0.86)
    const [x, , z] = at(street, door, 0, 0)
    // The rendered soil falls across the reveal as well as along the row.
    // Lift the whole house so the sill stays level with its interior floor.
    let grade = streets.surface(x, z)
    for (const u of [door - doorWidth / 2, door + doorWidth / 2]) {
      for (const d of [0, -doorDepth]) {
        const [px, , pz] = at(street, u, 0, d)
        grade = Math.max(grade, streets.surface(px, pz))
      }
    }
    const base = grade + 0.045
    const ridge = depth(x, z) + 6.1
    const paint = [0xedd6b8, 0xe9d1b0, 0xe7ceae, 0xeed9bc][i % 4]
    return { i, lower, upper: upperWalls, street, door, base, ridge, paint }
  })
}
export type House = ReturnType<typeof houses>[number]
