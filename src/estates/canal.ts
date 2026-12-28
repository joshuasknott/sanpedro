import { ShapeUtils, Vector2 } from 'three'
import type { V } from '../world/batch.ts'
import { clip } from '../world/clip.ts'
import type { Streets } from '../world/town.ts'
import { canalPoint, canalWalk, drop, levels, recliners, stage, ux, uz } from './canal-site.ts'
import { finish, type Work } from './finishes.ts'
import type { Pool } from './pools.ts'
import { lounger } from './solarium.ts'

// The house walk follows grade. Split it on a local two-metre grid so
// both diverging arms meet the ground. The planks stay level and only
// need cutting across their length where the timber grain repeats.
function surface(streets: Streets, m: Work, boundary: number[][], timber: boolean) {
  const vertices = boundary.map(([u, v]) => new Vector2(u, v))
  const length = timber ? 3.64 : 2.4
  const point = (i: number): V => [vertices[i].x, 0, vertices[i].y]
  const height = (x: number, z: number) => (streets.index ? streets.surface(x, z) : streets.height(x, z) + 0.135)
  for (const [a, b, c] of ShapeUtils.triangulateShape(vertices, [])) {
    const face = [point(c), point(b), point(a)]
    const xs = face.map((p) => Math.floor(p[0] / 2.4))
    const zs = face.map((p) => Math.floor(p[2] / length))
    for (let j = Math.min(...zs); j <= Math.max(...zs); j++) {
      const z = j * length
      const left = Math.min(...xs),
        end = Math.max(...xs) + 1
      const span = timber ? end - left : 1
      for (let i = left; i < end; i += span) {
        const l = i * 2.4,
          r = (i + span) * 2.4
        const cut = clip(face, [l, z, r, z, r, z + length, l, z + length])
        if (cut.length < 3) continue
        const indices = cut.map(([u, , v]) => {
          const [x, w] = canalPoint(u, v)
          if (timber)
            return m.vertex(
              [x, stage, w],
              j % 2 ? 0x896952 : 0x8d6b55,
              u / 2.08,
              (finish.timber + (8 + (112 * (v - z)) / length) / 128) / 11,
            )
          return m.vertex(
            [x, height(x, w) + 0.027, w],
            0xe4dccf,
            u / 2.4,
            (finish.pavers + (16 + 40 * (v - z)) / 128) / 11,
          )
        })
        for (let k = 2; k < indices.length; k++) m.triangle(indices[0], indices[k - 1], indices[k])
      }
    }
  }
}

function deck(streets: Streets, pool: Pool, m: Work) {
  // Tuck the sawn edges 1 cm under the real mitred stone coping. Split
  // each tier of steps at its own intersection with the tapered channel.
  const rim = pool.ring.map((p) => {
    const x = p.x + (pool.width - 0.01) * p.nx + 1449.7
    const z = p.z + (pool.width - 0.01) * p.nz - 965.59
    return [x * ux + z * uz, z * ux - x * uz]
  })
  function end(i: number, j: number, v: number) {
    const [u0, v0] = rim[i],
      [u1, v1] = rim[j]
    return [u0 + ((u1 - u0) * (v - v0)) / (v1 - v0), v]
  }
  const contours = levels.map((loop) => [
    ...loop.slice(0, 3),
    end(16, 17, loop[2][1]),
    end(23, 22, loop[3][1]),
    ...loop.slice(3),
  ])
  const top = contours[0]
  surface(
    streets,
    m,
    [...top.slice(0, 4), ...rim.slice(0, 16).reverse(), ...rim.slice(24).reverse(), ...top.slice(4)],
    true,
  )
  const p = ([u, v]: number[], y: number): V => {
    const [x, z] = canalPoint(u, v)
    return [x, y, z]
  }
  for (const [i, loop] of contours.entries()) {
    const y = stage - i * drop
    const prev = contours[i - 1]
    for (let j = 0; j < loop.length; j++) {
      if (j === 3) continue
      const k = (j + 1) % loop.length
      const a = loop[j],
        b = loop[k]
      const run = Math.hypot(b[0] - a[0], b[1] - a[1])
      const toe = y - (i === contours.length - 1 ? 0.36 : drop)
      m.course(p(b, toe), p(a, toe), p(a, y), p(b, y), 0x725443, finish.timber, run / 2.08, j * 0.31, 12, 61, 0.56)
      if (!prev) continue
      // Each mitred tread is two lengthwise boards. Interpolate across
      // the step instead of stretching a diagonal seam between its ends.
      // Shade only the small inside return next to the preceding riser.
      const plank = (corner: number, t: number, light: number) => {
        const start = prev[corner],
          end = loop[corner]
        const pos = p([start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t], y)
        return m.vertex(
          pos,
          0x96745e,
          (j * 3 + i * 2 + t * 2 + 0.02) / 16,
          (finish.timber + (corner === j ? 8 : 120) / 128) / 11,
          light,
        )
      }
      let x = plank(j, 0, 0.56),
        z = plank(k, 0, 0.56)
      for (const [t, light] of [
        [0.23, 0.94],
        [1, 1.03],
      ]) {
        const next = plank(j, t, light),
          far = plank(k, t, light)
        m.triangle(x, z, far)
        m.triangle(x, far, next)
        x = next
        z = far
      }
    }
  }
  surface(streets, m, canalWalk, false)
}

export function canal(streets: Streets, pool: Pool, m: Work, fine: boolean) {
  const first = pool.ring[0]
  if (first.x !== -1442.83 || first.z !== 965.01) return
  if (!fine) deck(streets, pool, m)
  for (const [i, [u, v, a, pitch]] of recliners.entries()) {
    const c = Math.cos(a),
      s = Math.sin(a)
    const at = (run: number, side: number, h: number): V => {
      const [x, z] = canalPoint(u + run * c - side * s, v + run * s + side * c)
      return [x, stage + h, z]
    }
    lounger(m, fine, u, pitch, i !== 1, i === 2, at, () => 0)
  }
}
