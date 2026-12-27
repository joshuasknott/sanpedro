import { finish, type Work } from '../estates/finishes.ts'
import { distance, mix } from '../math.ts'
import { Batch, type V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { corner, descent, drive, lawn, publicLane, span } from './sites.ts'

export function paving(work: Work, surface: Streets['surface']) {
  // Brick court behind the white bars, visible for the full approach.
  const count = Math.ceil(drive.length / 1.25)
  const brick = (i: number, j: number): V => {
    const p = drive.at((i * drive.length) / count, 1.27 + j * 1.07)
    return [p.x, surface(p.x, p.z) + 0.02, p.z]
  }
  for (let i = 0; i < count; i++)
    for (let j = 0; j < 4; j++)
      work.face(
        brick(i, j),
        brick(i + 1, j),
        brick(i + 1, j + 1),
        brick(i, j + 1),
        0xd3b18a,
        finish.pavers,
        0.5,
        i / 2,
        j === 0 ? 0.57 : 1,
      )

  // Sample both shoulders and the centre independently. The second leg
  // loses several metres of height on the way down to the shingle.
  const approach = span(publicLane[0], publicLane[1])
  const sections = [
    (d: number) => approach.at(0, d),
    (d: number) => drive.at(-2.76, 1.35 * d),
    (d: number) => drive.at(0, d),
    corner,
    (d: number) => descent.at(descent.length, d),
  ]
  for (let i = 1; i < sections.length; i++) {
    const from = sections[i - 1],
      to = sections[i]
    const length = distance(from(0), to(0))
    const n = Math.ceil(length / 0.64)
    function point(j: number, offset: number): V {
      const a = from(offset),
        b = to(offset)
      const x = mix(a.x, b.x, j / n),
        z = mix(a.z, b.z, j / n)
      return [x, surface(x, z) + 0.023, z]
    }
    for (let j = 0; j < n; j++) {
      for (const side of [-1, 1]) {
        const edge = side * 1.08
        work.face(
          point(j, edge),
          point(j + 1, edge),
          point(j + 1, 0),
          point(j, 0),
          0xcfc1a9,
          finish.lime,
          length / n / 2,
          (j * length) / n / 2,
          i > 2 ? 0.54 : 0.91,
          1,
        )
      }
    }
  }
}

export function turf(work: Work, surface: Streets['surface']) {
  const grass = new Batch()
  const hub = { x: -475, z: 1298 }
  // Radial subdivisions match at each common seam. The last edge shares
  // the archaeological fence, so only the grass returns along it.
  const rows = 20
  for (let i = 0; i < lawn.length; i++) {
    const edge = span(lawn[i], lawn[(i + 1) % lawn.length])
    const cols = Math.ceil(edge.length / 1.6)
    const vertex = (j: number, k: number) => {
      const p = edge.at((edge.length * j) / cols)
      const x = mix(hub.x, p.x, k / rows),
        z = mix(hub.z, p.z, k / rows)
      const tone = 0.93 + 0.07 * Math.sin(x * 0.6 + z * 0.34)
      return grass.vertex([x, surface(x, z) + 0.029, z], 0xd4f6b4, x * 0.22, z * 0.22, k === rows ? 0.59 : tone)
    }
    let prev = [vertex(0, 0)]
    for (let k = 1; k <= rows; k++) {
      const next = Array.from({ length: cols + 1 }, (_, j) => vertex(j, k))
      for (let j = 0; j < cols; j++) {
        if (k > 1) grass.triangle(prev[j], prev[j + 1], next[j + 1])
        grass.triangle(prev[k === 1 ? 0 : j], next[j + 1], next[j])
      }
      prev = next
    }
  }

  // The existing tapered tower has a 4.1 m foot. Run a pale sloping
  // apron under that shell and return the outer lip into the grass.
  const rim = (i: number, r: number, h: number): V => {
    const x = -456.9 + Math.cos((i * Math.PI) / 36) * r,
      z = 1309.7 + Math.sin((i * Math.PI) / 36) * r
    return [x, surface(x, z) + h, z]
  }
  for (let i = 0; i < 72; i++) {
    const a = rim(i, 5.83, 0.11),
      b = rim(i + 1, 5.83, 0.11)
    work.quad(a, b, rim(i + 1, 3.9, 0.12), rim(i, 3.9, 0.12), i % 3 ? 0xe4dccc : 0xdcd4c4)
    work.quad(a, b, rim(i + 1, 5.83, -0.06), rim(i, 5.83, -0.06), 0xb0a08b)
  }
  return grass
}
