import { finish, type Work } from '../estates/finishes.ts'
import { mix } from '../math.ts'
import { SIZE, sprayTile } from '../trees/atlas.ts'
import type { Batch, V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import type { span } from './sites.ts'

function between(a: V, b: V, t: number): V {
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
}

export function privet(
  main: Work,
  leaves: Batch,
  line: ReturnType<typeof span>,
  ground: Streets['surface'],
  rand: () => number,
) {
  const n = Math.ceil(line.length / 0.56)
  const step = line.length / n
  const { ux, uz } = line

  // The soil skirt follows the paving edge even on the steeper beach approach.
  // Pull the woody core in behind the tips, rounding both shoulders of the cut.
  function section(s: number) {
    const axis = line.at(s)
    const y = ground(axis.x, axis.z)
    const top = y + 1.96 + 0.09 * Math.sin(s * 0.67) + rand() * 0.12
    function side(sign: number) {
      const edge = 0.39 + rand() * 0.03
      const p = line.at(s, sign * edge)
      const base = ground(p.x, p.z)
      function point(depth: number, height: number): V {
        const q = line.at(s, sign * depth)
        return [q.x, height, q.z]
      }
      return [
        point(0.41, base - 0.14),
        point(edge, base + 0.036),
        point(0.2 + rand() * 0.05, base + 0.1 + rand() * 0.06),
        point(0.29 + rand() * 0.05, base + 0.29 + rand() * 0.13),
        point(0.28 + rand() * 0.06, y + 1 + rand() * 0.12),
        point(0.26 + rand() * 0.07, top - 0.21 - rand() * 0.1),
        point(0.14 + rand() * 0.06, top - rand() * 0.05),
      ]
    }
    return [side(1), side(-1)]
  }

  // A small carob canopy crop has the broadleaf silhouette we need. Fold
  // each tuft into the core at one edge so it reads in profile down the lane.
  function tuft(p: V, dx: number, dz: number, light: number) {
    const width = 0.21 + rand() * 0.095
    const height = 0.17 + rand() * 0.09
    const yaw = (rand() < 0.5 ? -1 : 1) * (0.05 + rand() * 0.05)
    const cant = (rand() - 0.5) * 0.15
    const lean = (rand() - 0.4) * 0.1
    const depth = 0.04 + rand() * 0.03
    function tip(u: number, v: number): V {
      const out = depth + u * yaw + v * lean
      return [p[0] + dx * u * width - dz * out, p[1] + v * height + u * cant, p[2] + dz * u * width + dx * out]
    }
    const [x, y, w, h] = sprayTile('carob', 1 + Math.floor(3 * rand()))
    const flip = rand() < 0.5
    const tint = rand() < 0.5 ? 0xd8e6bc : 0xe9e4c4
    const sun = Math.min(1.2, light * (0.8 + rand() * 0.34))
    leaves.quad(
      tip(-1, -1),
      tip(1, -1),
      tip(1, 1),
      tip(-1, 1),
      tint,
      (flip ? -w : w) / SIZE,
      h / SIZE,
      (flip ? x + w : x) / SIZE,
      1 - (y + h) / SIZE,
      0.51 * sun,
      sun,
    )
  }

  const tones = [0x604631, 0x815e40, 0x534d2a, 0x495c32, 0x536a39, 0x5c753d]
  const rows = [0, 0, 1, 3, 3, 1]
  const texels = [22, 23, 28, 90, 83, 34]
  function panel(a: V[], b: V[], along: number, dx: number, dz: number, columns: number) {
    for (let j = 0; j < tones.length; j++) {
      main.course(
        a[j],
        b[j],
        b[j + 1],
        a[j + 1],
        tones[j],
        finish.privet,
        step / 2.1,
        along / 2.1,
        6,
        texels[j],
        j < 3 ? 0.46 : 0.86,
      )
      // Distribute shoots over each actual sloping panel. The last row
      // emerges through the shoulder and breaks the line against the sky.
      for (let row = 0; row < rows[j]; row++) {
        for (let i = 0; i < columns; i++) {
          const u = (i + rand()) / columns
          const v = (row + rand()) / rows[j]
          const low = between(a[j], b[j], u)
          const high = between(a[j + 1], b[j + 1], u)
          tuft(between(low, high, v), dx, dz, 0.42 + 0.19 * (j - 2 + v))
        }
      }
    }
  }

  let prev = section(0)
  panel(prev[1], prev[0], 0, -uz, ux, 3)
  for (let i = 1; i <= n; i++) {
    const next = section(i * step)
    const s = (i - 1) * step
    panel(prev[0], next[0], s, ux, uz, 2)
    panel(prev[1], next[1], s, -ux, -uz, 1)
    main.face(prev[0][6], next[0][6], next[1][6], prev[1][6], 0x637e44, finish.privet, step / 2.1, s / 2.1)
    prev = next
  }
  panel(prev[0], prev[1], 0, uz, -ux, 3)
}
