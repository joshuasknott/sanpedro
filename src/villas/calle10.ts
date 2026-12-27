import { edges } from '../math.ts'
import type { Batch } from '../world/batch.ts'
import type { Villa } from './plan.ts'

// The stepped block opposite Pueblo, identified by its mapped east corner.
export function isCalle10(p: number[]) {
  return p.length === 104 && p[0] === -1244.83 && p[1] === 1704.76
}

// Local metres along the block and towards the garden. Catastro shows two
// adjoining five-storey parts, a narrow stair-step strip and a central return.
// The rest of the roof stays open, as seen in the PNOA orthophoto.
const ux = 0.719987,
  uz = -0.693988
const point = (u: number, d: number) => [-1275 + ux * u - uz * d, 1737 + uz * u + ux * d]

// prettier-ignore
const setback = [
  [-2.61, -2.67], [4.8, -2.8], [4.82, -2.09], [8.58, -2.21], [8.52, -4.15], [16.33, -4.42],
  [16.29, -5.57], [23.71, -5.82], [23.66, -7.2], [31.58, -7.47], [31.54, -8.78], [38.84, -9.09],
  [39.29, -11.2], [28.54, -10.78], [28.59, -9.35], [21.02, -9.12], [21.05, -7.8], [13.5, -7.56],
  [13.53, -6.18], [5.66, -5.94], [5.7, -4.69], [-6.59, -4.15], [-6.61, -4.53], [-11.49, -4.38],
  [-11.55, -6.14], [-19.55, -5.88], [-19.6, -7.71], [-27.08, -7.47], [-27.13, -9.33], [-34.76, -9.09],
  [-34.8, -10.69], [-42.99, -10.43], [-42.94, -8.87], [-37.42, -9.06], [-37.37, -7.22], [-29.74, -7.49],
  [-29.69, -5.77], [-22.05, -6.04], [-21.99, -4.26], [-14.29, -4.53], [-14.22, -2.22], [-6.89, -2.54],
  [-6.89, 4.74], [-2.67, 4.8],
].flatMap(([u, d]) => point(u, d))

export function calle10Setback(v: Villa, solid: Batch) {
  const y = v.top + v.floor
  edges(setback, (x, z, xx, zz) => {
    solid.quad([x, v.top, z], [xx, v.top, zz], [xx, y, zz], [x, y, z], v.lime, 1, 1, 0, 0, 0.64, 1)
  })
  return setback
}

// Left edge, wall and outer lip of each garden bay. Fit the surveyed
// projections to the existing wall steps, including the two angled ends.
// prettier-ignore
const bays = [
  [-42.54, 3.9, 6.36], [-38.4, 4.92, 7.21], [-34.62, 5.31, 7.37], [-30.85, 6.79, 8.56],
  [-26.97, 7.85, 9.7], [-23.29, 7.86, 10.15], [-19.6, 8.8, 10.94], [-15.62, 8.8, 11.55],
  [-11.64, 10.12, 12.34], [-7.81, 11.25, 13.59], [-3.8, 12.14, 14.9], [-0.01, 11.27, 13.97],
  [3.75, 11.27, 13.91], [7.52, 11.28, 13.4], [11.28, 10.14, 13.1], [15.43, 8.85, 11.59],
  [19.44, 7.92, 10.86], [23.14, 7.92, 10.35], [26.85, 6.88, 9.25], [30.94, 5.4, 8.49],
  [34.53, 5.02, 7.73], [38.12, 4.02, 6.68],
]

export function calle10Balconies(v: Villa, solid: Batch) {
  const end = 42.33
  for (const [i, [left, wall, front]] of bays.entries()) {
    const right = bays[i + 1]?.[0] ?? end
    const centre = (left + right) / 2
    const [x, z] = point(centre, (front + wall - 0.12) / 2)
    const [u, w] = point(centre, front - 0.12)
    for (let level = 1; level <= v.floors; level++) {
      const y = v.base + level * v.floor
      solid.box(x, y - 0.13, z, right - left - 0.02, 0.22, front - wall + 0.12, v.lime, ux, uz, true)
      if (level < v.floors) solid.box(u, y + 0.45, w, right - left - 0.1, 0.96, 0.17, v.lime, ux, uz)
    }
  }
  // One shared cheek per step. Keep the whole ground-level approach clear.
  const bottom = v.base + v.floor - 0.23
  for (let i = 0; i <= bays.length; i++) {
    const a = bays[i - 1] ?? bays[i],
      b = bays[i] ?? a
    const back = Math.min(a[1], b[1]) - 0.1
    const front = Math.max(a[2], b[2]) + 0.03
    const [x, z] = point(bays[i]?.[0] ?? end, (back + front) / 2)
    solid.box(x, (bottom + v.top) / 2, z, 0.17, v.top - bottom, front - back, v.lime, ux, uz, true)
  }
}
