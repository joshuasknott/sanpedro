import { clamp, ease, mix } from '../math.ts'
import type { Streets } from './town.ts'

// The sea mesh has tightly spaced rows along the beach and a finer x grid
// in front of Guadalmina. Physics uses exactly the triangles we draw.
const rows = [
  -19, -11, -7, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 21, 25, 29, 35, 41, 48, 56, 68, 80, 98,
  121, 150, 185, 225, 272, 330, 410, 500, 650, 820, 1050, 1450, 2200, 3500, 6000, 10000, 18000,
]
const xs = [-18000, -8000, -4400]
for (let x = -3680; x <= 1600; x += x >= -1860 && x < -940 ? 2 : 6) xs.push(x)
xs.push(2200, 4000, 8000, 18000)
export { rows as edges, xs as columns }
export function waterline(streets: Streets, x: number) {
  return streets.shore(x) - Math.max(0, x - 1590) * 0.57
}

// Same displacements as seaVS in swell.ts, in metres.
function vertex(x: number, z: number, edge: number, t: number) {
  const s = Math.sin((x * 0.61 + z * 0.793) * 0.247 + t * 1.43 + Math.sin(x * 0.063) * 0.29)
  const cr = Math.sin(-x * 0.2 + z * 0.54 + t * 1.81)
  const crest = Math.sin(edge * 0.56 + t * 1.86 + Math.sin(x * 0.215) * 0.58)
  const shallow = 1 - ease(clamp((edge - 6) / 22))
  const swash = Math.sin(edge * 0.385 + t * 1.31 + Math.sin(x * 0.061) * 1.06)
  const rake = Math.sin(edge * 0.31 + t * 1.18 + 1.91 * Math.sin(x * 0.133) + 0.48 * Math.sin(x * 0.72))
  return (
    0.143 +
    (0.13 * s + 0.049 * cr) * (1 - 0.7 * shallow) +
    shallow * (0.059 * crest + 0.043 * swash) +
    0.083 * rake * (1 - ease(clamp((edge - 1) / 9)))
  )
}

function cell(axis: number[], value: number) {
  let lo = 0,
    hi = axis.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1
    if (value < axis[mid]) hi = mid
    else lo = mid
  }
  return lo
}

export function sampleSea(streets: Streets) {
  const heights = new Map<number, number>()
  let now = -1
  function sample(i: number, j: number, z: number) {
    const key = i * rows.length + j
    let h = heights.get(key)
    if (h === undefined) {
      h = vertex(xs[i], z + rows[j], rows[j], now)
      heights.set(key, h)
    }
    return h
  }
  return (x: number, z: number, time: number) => {
    if (time !== now) {
      now = time
      if (heights.size) heights.clear()
    }
    const i = cell(xs, x)
    const z0 = waterline(streets, xs[i]),
      z1 = waterline(streets, xs[i + 1])
    const u = clamp((x - xs[i]) / (xs[i + 1] - xs[i]))
    const edge = z - mix(z0, z1, u)
    const j = cell(rows, edge)
    const v = clamp((edge - rows[j]) / (rows[j + 1] - rows[j]))
    if (u > v) return sample(i, j, z0) * (1 - u) + sample(i + 1, j, z1) * (u - v) + sample(i + 1, j + 1, z1) * v
    return sample(i, j, z0) * (1 - v) + sample(i, j + 1, z0) * (v - u) + sample(i + 1, j + 1, z1) * u
  }
}
