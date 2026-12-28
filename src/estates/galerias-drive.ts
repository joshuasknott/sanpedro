import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { finish, type Work } from './finishes.ts'
import { cosine, gallerySections, patioPoint, sine } from './galerias-site.ts'

// The old straight drive only reached halfway across this turning court.
// Widen behind the actual gate, with an unpaved pocket for the two palms
// and a continuous surface between the four solar bays.
export function galleryDrive(m: Work, streets: Streets, throat: V[]) {
  const p = (u: number, v: number, h = 0.044): V => {
    const [x, z] = patioPoint(u, v)
    return [x, streets.surface(x, z) + h, z]
  }
  const skirt = (a: V, b: V) => {
    m.quad([a[0], a[1] - 0.1, a[2]], [b[0], b[1] - 0.1, b[2]], b, a, 0xa99e8a)
  }
  const cream = 0xe2d8c8
  // Join all five surveyed sill points. The end of the old apron is
  // oblique to the palm court and its uphill corner sits 14 cm higher.
  // Texture coordinates in the property frame, not stretched along a
  // trapezoid. Wrap only by whole pairs of brick courses inside the
  // gutter, including where the paving turns beneath the canopy.
  function flag(a: V, b: V, c: V, d: V, u0: number) {
    const start = 9 + ((128 + u0 * 31) % 32)
    function vertex(p: V) {
      const x = p[0] + 1066.241,
        z = p[2] - 1236.818
      const u = x * cosine + z * sine,
        v = z * cosine - x * sine
      const uv = (finish.pavers + (start + 31 * (u - u0)) / 128) / 11
      const edge = Math.min(13.77 - u, v - 23.36, u + 4)
      const shade = 0.84 + 0.146 * Math.min(1, Math.max(0, edge) / 2)
      return m.vertex(p, cream, v / 4.2, uv, shade)
    }
    const i = vertex(a),
      j = vertex(b),
      k = vertex(c),
      l = vertex(d)
    m.triangle(i, j, k)
    m.triangle(i, k, l)
  }
  let prevU = -3.31
  let last = throat
  for (const [u, t, b] of gallerySections) {
    const next = [0, 0.25, 0.5, 0.75, 1].map((r) => p(u, t + (b - t) * r))
    for (let i = 0; i < 4; i++) {
      flag(last[i], last[i + 1], next[i + 1], next[i], prevU)
    }
    if (u <= 6.1) skirt(last[0], next[0])
    skirt(next[4], last[4])
    prevU = u
    last = next
  }
  // Complete the apron at the north end of the carport, under the first
  // bank of panels. The paving meets the cedar walk at v=23.52.
  const ends = gallerySections.slice(4).map(([u]) => u)
  for (const [t, b] of [
    [23.52, 25.59],
    [25.59, 27.67],
  ]) {
    for (let j = 1; j < ends.length; j++) {
      const l = ends[j - 1],
        r = ends[j]
      flag(p(l, t), p(l, b), p(r, b), p(r, t), l)
    }
    skirt(p(6.1, b), p(6.1, t))
    skirt(p(13.66, b), p(13.66, t))
  }
  for (let j = 1; j < 5; j++) skirt(last[j - 1], last[j])
}
