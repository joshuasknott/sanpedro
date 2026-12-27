import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import type { Work } from './finishes.ts'

// Calle 16, behind the courtyard villa. PNOA MA (IGN, CC BY 4.0) gives
// the NE axis and four banks of panels. Shift the frame a metre towards
// the pool to clear the orange crown. Heights and open supports inferred.
const x = -1384.9,
  z = 976.41
const ux = 0.67,
  uz = -Math.sqrt(1 - ux * ux)
const at = (u: number, d: number, y: number): V => [x + ux * u - uz * d, y, z + uz * u + ux * d]
const supports = [-5.09, -0.5, 5.09]

// Only the post shoes obstruct movement. Register them once, independently
// of the visible chunk, leaving a through route between the two rows.
export const solarCanopy = {
  x,
  z,
  posts: supports.flatMap((u) =>
    [-2.1, 2.1].map((d) => {
      const [x, , z] = at(u, d, 0)
      return { x, z, r: 0.22 }
    }),
  ),
}

export function poolShade(streets: Streets, m: Work) {
  const white = 0xf8f6ed,
    alloy = 0x9ca4a3
  const ground = solarCanopy.posts.map((p) => streets.surface(p.x, p.z))
  const lintel = Math.max(...ground) + 2.51
  for (const [i, p] of solarCanopy.posts.entries()) {
    const foot = ground[i]
    m.box(p.x, foot + 0.02, p.z, 0.32, 0.23, 0.32, 0xd1c3b0, ux, uz)
    m.box(p.x, foot + 0.18, p.z, 0.24, 0.1, 0.24, alloy, ux, uz)
    m.box(p.x, (foot + lintel) / 2, p.z, 0.19, lintel - foot, 0.19, white, ux, uz)
  }

  // Level cross beams project beyond the posts. Paired rails above them
  // carry the higher and lower edges of each shallow southeast pitch.
  const beam = (u: number, d: number, w: number, depth: number, h: number, base: number) => {
    const [x, y, z] = at(u, d, base + h / 2)
    m.box(x, y, z, w, h, depth, white, ux, uz, true)
  }
  for (const u of supports) beam(u, 0, 0.23, 5, 0.21, lintel)
  const seat = lintel + 0.21
  for (const d of [-1.17, 1.17]) {
    beam(0, d - 0.82, 11.2, 0.16, 0.28, seat)
    beam(0, d + 0.82, 11.2, 0.16, 0.14, seat)
    // Leave a break in the array above the middle cross beam.
    for (const [start, count] of [
      [-5.35, 4],
      [0.15, 5],
    ]) {
      const end = start + count * 1.04
      const p = (u: number, v: number, h = 0) => at(u, d + v, seat + 0.21 - v * (0.14 / 1.64) + h)
      const rim = (h: number): [V, V, V, V] => [p(start, 1, h), p(end, 1, h), p(end, -1, h), p(start, -1, h)]
      const bottom = rim(0),
        top = rim(0.065)
      m.quad(bottom[3], bottom[2], bottom[1], bottom[0], 0x747e82)
      m.quad(...top, alloy)
      for (let j = 0; j < 4; j++) {
        const k = (j + 1) % 4
        m.quad(bottom[j], bottom[k], top[k], top[j], alloy)
      }
      // The white backs and the joints between modules are visible from the lawn.
      for (let j = 0; j < count; j++) {
        const l = start + j * 1.04 + 0.022,
          r = l + 0.996
        m.quad(
          p(l, 0.97, 0.075),
          p(r, 0.97, 0.075),
          p(r, -0.97, 0.075),
          p(l, -0.97, 0.075),
          j % 2 ? 0x263747 : 0x2c4053,
        )
        m.quad(p(l, -0.97, -0.009), p(r, -0.97, -0.009), p(r, 0.97, -0.009), p(l, 0.97, -0.009), 0xc9ccca)
      }
    }
  }
}
