import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import type { Work } from './finishes.ts'

// Calle 4C. IGN PNOA MA July 2025 (scne.es, CC BY 4.0) and the
// DGC ground-floor returns. u runs from the middle of the east
// waterline towards the house. d follows the long edge to the south.
const length = Math.hypot(13.11, 5.15)
const c = 13.11 / length,
  s = -5.15 / length
const xy = (u: number, d: number) => [-1626.715 + u * c - d * s, 1196.435 + u * s + d * c]

// A 5–8 mm expansion joint outside the 58 cm coping. The house wings
// turn at different depths. Stop short of the walls on all three sides.
const edge = 0.585,
  end = 7.63,
  wall = 5.925,
  step = 3.78
const north = -7.396,
  south = 7.696
const returns = [
  { start: -9.236, stop: north, side: 2.704, steps: 2 },
  { start: south, stop: 9.573, side: 2.785, steps: 3 },
]
const foot = -3.91
export const porcelanaRings: number[][] = [
  [
    ...xy(edge, -end),
    ...xy(foot, -end),
    ...xy(foot, returns[0].start),
    ...xy(returns[0].side, returns[0].start),
    ...xy(returns[0].side, north),
    ...xy(wall, north),
    ...xy(wall, south),
    ...xy(returns[1].side, south),
    ...xy(returns[1].side, returns[1].stop),
    ...xy(foot, returns[1].stop),
    ...xy(foot, end),
    ...xy(edge, end),
  ],
]

const cream = 0xeee1ca,
  sand = 0xe7d7bf
export function porcelana(streets: Streets, work: Work, fine: boolean) {
  const grade = (u: number, d: number) => {
    const [x, z] = xy(u, d)
    return streets.surface(x, z)
  }
  // The high point of this particular pool is its NE mitre. Match
  // the 19 cm skirt and 18 mm outward fall without depending on which
  // pool chunk was built first, or importing the renderer in the masks.
  const rim = grade(0.58, -7.623) + 0.19 - 0.018
  const at = (u: number, d: number, h: number): V => {
    const [x, z] = xy(u, d)
    return [x, rim + h, z]
  }
  function flagstone(u: number, x: number, d: number, z: number, low: number, high: number, tint: number) {
    const n = Math.ceil((x - u) / 0.89),
      k = Math.ceil((z - d) / 0.687)
    const p = (i: number, j: number, lift = 0) =>
      at(u + ((x - u) * i) / n, d + ((z - d) * j) / k, low + ((high - low) * i) / n + lift)
    if (fine) {
      // Straight-cut joints in a single plane on each landing. Run
      // the narrow lines all the way across instead of boxing tiles.
      const color = tint === cream || tint === sand ? 0xbeac93 : 0x87b0ac
      for (let i = 1; i < n; i++)
        work.quad(p(i, 0, 0.002), p(i, k, 0.002), p(i + 0.011, k, 0.002), p(i + 0.011, 0, 0.002), color)
      for (let j = 1; j < k; j++)
        work.quad(p(0, j, 0.003), p(0, j + 0.014, 0.003), p(n, j + 0.014, 0.003), p(n, j, 0.003), color)
      return
    }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < k; j++) {
        const q = (i * 5 + j * 3 + i * j) % 13
        const tone = q < 3 ? tint - 0x060606 : q > 10 ? tint - 0x030404 : tint
        work.quad(p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), tone)
      }
  }
  // Close the end of each landing or the exposed cheek of a step.
  function skirt(u: number, d: number, x: number, z: number, a: number, b: number) {
    if (fine) return
    const bottom = Math.min(grade(u, d), grade(x, z)) - rim - 0.12
    work.quad(at(u, d, bottom), at(x, z, bottom), at(x, z, b), at(u, d, a), 0xbda98f)
  }
  function riser(u: number, d: number, z: number, low: number, high: number, blue = false) {
    const p = (j: number, y: number, offset = 0) => at(u - offset, j, y)
    const nose = blue ? 0.012 : 0.03
    if (!fine) {
      work.quad(p(d, low), p(z, low), p(z, high), p(d, high), blue ? 0x79a9a9 : 0xbba78f)
      return
    }
    work.quad(
      p(d, high - nose, nose),
      p(z, high - nose, nose),
      p(z, high, nose),
      p(d, high, nose),
      blue ? 0xbce1d9 : 0xf7ebd4,
    )
    for (const h of [high, high - nose])
      work.quad(p(d, h), p(z, h), p(z, h, nose), p(d, h, nose), h === high ? (blue ? 0xbadad4 : cream) : 0x796554)
    work.quad(
      p(d, high - nose, 0.002),
      p(z, high - nose, 0.002),
      p(z, high - nose * 1.45, 0.002),
      p(d, high - nose * 1.45, 0.002),
      blue ? 0x678d92 : 0x826e57,
    )
  }

  const pitch = (u: number) => (u - edge) * 0.012
  const ledge = pitch(step),
    upper = ledge + 0.107
  const left = -1.59,
    right = 1.37
  flagstone(edge, step, north, left, 0, ledge, cream)
  flagstone(edge, step, right, south, 0, ledge, cream)
  flagstone(step, wall, north, south, upper, upper + 0.018, sand)
  riser(step, north, south, ledge, upper)
  skirt(wall, north, wall, south, upper + 0.018, upper + 0.018)
  for (const { start, stop, side, steps } of returns) {
    const back = start < 0 ? start : stop
    const inner = start < 0 ? north : south
    const poolEnd = start < 0 ? -end : end
    flagstone(edge, side, start, stop, 0, pitch(side), cream)
    skirt(side, start, side, stop, pitch(side), pitch(side))
    skirt(edge, back, side, back, 0, pitch(side))
    skirt(side, inner, step, inner, pitch(side), ledge)
    skirt(step, inner, wall, inner, upper, upper + 0.018)
    // A level turn alongside each wing, then short treads down to
    // the lawn. The southern shoulder drops another ten centimetres.
    const a = Math.min(back, poolEnd),
      b = Math.max(back, poolEnd)
    const turn = start < 0 ? -0.48 : 0.34
    flagstone(turn, edge, a, b, 0, 0, sand)
    for (const d of [a, b]) skirt(turn, d, edge, d, 0, 0)
    let x = turn,
      h = 0
    for (let j = 0; j < steps; j++) {
      const u = x - 0.48,
        y = h - 0.098
      riser(x, a, b, y, h)
      flagstone(u, x, a, b, y, y, cream)
      for (const d of [a, b]) skirt(u, d, x, d, y, y)
      x = u
      h = y
    }
    const toe = Math.max(grade(foot, a), grade(foot, b)) - rim + 0.062
    flagstone(foot, x, a, b, toe, h, sand)
    for (const d of [a, b]) skirt(foot, d, x, d, toe, h)
    skirt(foot, a, foot, b, toe, toe)
  }
  // The cyan recess persists across the 2016–2025 flights. The
  // individual step depths are inferred. Keep its pale glazed surfaces
  // separate from the existing water mesh and collision boundary.
  const treads = [
    [edge, -0.068, 0x92c4c7],
    [1.98, -0.068, 0xa4cccd],
    [2.43, -0.041, 0xaed2d0],
    [2.88, -0.014, 0xb6d6d2],
    [3.33, 0.013, 0xc6ded5],
    [step, ledge, 0],
  ]
  for (let i = 1; i < treads.length; i++) {
    const [u, h, tint] = treads[i - 1],
      [x, y] = treads[i]
    flagstone(u, x, left, right, h, h, tint)
    if (i > 1) riser(x, left, right, h, y, true)
    if (!fine)
      for (const d of [left, right]) {
        work.quad(at(u, d, h), at(x, d, h), at(x, d, pitch(x)), at(u, d, pitch(u)), 0xc0d8ce)
      }
  }
  skirt(edge, -end, edge, left, 0, 0)
  skirt(edge, left, edge, right, -0.068, -0.068)
  skirt(edge, right, edge, end, 0, 0)
  if (fine) {
    // A thin shaded joint under the long nosing, and honed edge
    // strips along the glazed inset. Leave the step faces exposed.
    for (const [a, b] of [
      [north, left],
      [right, south],
    ]) {
      const q = (u: number, d: number) => at(u, d, pitch(u) + 0.004)
      work.quad(q(step - 0.064, a), q(step - 0.064, b), q(step - 0.03, b), q(step - 0.03, a), 0xb7a487)
      work.quad(q(edge, a), q(edge, b), q(edge + 0.024, b), q(edge + 0.024, a), 0xd1bfa2)
      const inside = a === north ? b : a
      const outside = inside + (a === north ? -0.087 : 0.087)
      work.quad(
        q(edge + 0.024, inside),
        q(step - 0.064, inside),
        q(step - 0.064, outside),
        q(edge + 0.024, outside),
        0xf8f0dc,
      )
    }
  }
}
