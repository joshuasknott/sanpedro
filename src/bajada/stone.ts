import { finish, type Work } from '../estates/finishes.ts'
import { random, TAU } from '../math.ts'
import type { Batch, V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { parapet, wall } from './sites.ts'

const stone = [0x8d8174, 0x827c70, 0x9f8f79, 0xb09d81, 0x796d60, 0x686870, 0xb5afa5, 0x998474]

// Give each stone an uneven outer rim, a bevel and a tilted face.
// The same rings can stand up in the mortar or lie loose on the shingle.
export function retaining(main: Work, detail: Batch, ground: Streets['surface']) {
  const rand = random(31027)
  function rock(frame: (x: number, y: number, depth: number) => V, loose = false) {
    const color = stone[Math.floor(rand() * stone.length)]
    const u = rand(),
      v = 0.12 + (rand() - 0.5) * 0.071
    const peak = detail.vertex(frame(0.13, -0.08, 1.1), color, u, v, 1.17)
    const start = rand() * 0.28
    const sides = loose ? 5 : 7
    for (let j = 0; j < sides; j++) {
      const angle = start + (TAU * (j + rand() * 0.36)) / sides
      const r = 0.9 + rand() * 0.19
      const x = r * Math.cos(angle),
        y = r * Math.sin(angle)
      const k = 0.66 + rand() * 0.23
      detail.vertex(frame(x, y, -0.22), color, u + x * 0.1, v + y * 0.074, 0.34)
      detail.vertex(frame(x * k, y * k, 0.54 + rand() * 0.39), color, u + x * 0.081, v + y * 0.059, 0.96)
    }
    for (let j = 0; j < sides; j++) {
      const a = peak + 1 + 2 * j,
        b = peak + 1 + 2 * ((j + 1) % sides)
      detail.triangle(a, b, b + 1)
      detail.triangle(a, b + 1, a + 1)
      detail.triangle(a + 1, b + 1, peak)
    }
  }

  const { length, at } = parapet
  const p = at(0),
    y = ground(p.x, p.z)
  const point = (s: number, h: number, d = 0): V => {
    const q = at(s, d)
    return [q.x, y + h, q.z]
  }
  // The short return ties the projecting stone rail into the garden wall.
  main.box(...point(0, 0.49, -0.4), 0.49, 1.34, 0.91, 0x938673, parapet.ux, parapet.uz)
  for (const d of [-0.26, 0.26]) {
    main.face(
      point(0, -0.2, d),
      point(length, -0.2, d),
      point(length, 1.13, d),
      point(0, 1.13, d),
      d > 0 ? 0x887b68 : 0xada18e,
      finish.lime,
      3,
      0,
      0.38,
      0.89,
    )
  }
  for (const s of [0, length]) {
    main.face(
      point(s, -0.2, -0.26),
      point(s, -0.2, 0.26),
      point(s, 1.13, 0.26),
      point(s, 1.13, -0.26),
      0x988a77,
      finish.stone,
      0.2,
      0,
      0.46,
    )
  }
  detail.quad(
    point(0, 1.13, 0.26),
    point(length, 1.13, 0.26),
    point(length, 1.13, -0.26),
    point(0, 1.13, -0.26),
    0xb6ac9a,
    5.8,
    0.21,
    0,
    0.018,
  )

  // Stagger the rubble courses, allowing small offcuts at the ends.
  for (let i = 0; i < 4; i++) {
    for (let s = 0; s < length - 0.05;) {
      let width = Math.min(length - s, 0.23 + rand() * 0.32)
      if (length - s - width < 0.19) width = length - s
      const h = 0.105 + i * 0.287 + rand() * 0.025
      const reach = 0.046 + rand() * 0.087
      rock((u, v, d) => point(s + width * (0.5 + u * 0.54), h + v * 0.162, 0.26 + d * reach))
      s += width
    }
  }

  // Longitudinal grain follows the turned rails and posts. Cap the exposed
  // ends with sun-bleached end grain, and darken the foot of each upright.
  function timber(s: number, h: number, len: number, radius: number, post: boolean) {
    const color = rand() < 0.5 ? 0x81614b : 0x735544
    const ring = (i: number, l: number) => {
      const a = (i * TAU) / 10
      const r = radius * Math.sin(a),
        d = radius * Math.cos(a)
      return post ? point(s + r, h + l, d) : point(s + l, h + r, d)
    }
    for (let i = 0; i < 10; i++) {
      detail.quad(
        ring(i, 0),
        ring(i + 1, 0),
        ring(i + 1, len),
        ring(i, len),
        color,
        0.1,
        0.098,
        i / 10,
        0.265,
        post ? 0.58 : 1,
      )
    }
    for (const l of post ? [len] : [0, len]) {
      const centre = detail.vertex(point(s + (post ? 0 : l), h + (post ? l : 0)), 0xae8c6e, 0.2, 0.12)
      for (let i = 0; i < 10; i++) {
        detail.vertex(
          ring(i, l),
          0x977055,
          0.2 + 0.04 * Math.sin((i * TAU) / 10),
          0.12 + 0.02 * Math.cos((i * TAU) / 10),
        )
        detail.triangle(centre, centre + i + 1, centre + 1 + ((i + 1) % 10))
      }
    }
  }
  for (let i = 0; i <= 5; i++) {
    const s = 0.14 + ((length - 0.28) * i) / 5
    timber(s, 1.09, 1.12 + rand() * 0.03, 0.082, true)
    for (const h of [1.55, 2.06]) {
      if (i < 5) timber(s, h, (length - 0.28) / 5, 0.06, false)
      main.box(...point(s, h, 0.082), 0.032, 0.032, 0.014, 0x4e453d, parapet.ux, parapet.uz)
    }
  }

  // A ragged apron of small gravel follows the actual beach triangles.
  // Keep the strip narrower than the setback from the access path.
  for (const line of [wall, parapet]) {
    const n = Math.ceil(line.length / 0.64)
    const foot = (i: number, d: number): V => {
      const p = line.at((line.length * i) / n, d)
      return [p.x, ground(p.x, p.z) + 0.015, p.z]
    }
    const step = line.length / n / 3.6
    for (let i = 0; i < n; i++) {
      const width = line === wall ? 1.29 : 0.79
      detail.quad(
        foot(i, 0.11),
        foot(i + 1, 0.11),
        foot(i + 1, width),
        foot(i, width),
        0xb6a289,
        step,
        0.112,
        i * step,
        0.38,
        0.39,
        1.28,
      )
    }
  }

  // Windrows at the toe of the masonry. Keep the largest fragments against
  // the wall and let the low chips break up the straight contact line.
  for (let i = 0; i < 146; i++) {
    const corner = i < 28
    const line = i < 85 ? parapet : wall
    const radius = corner ? 0.07 + rand() * 0.18 : 0.022 + rand() ** 3 * 0.097
    const spread = corner ? 0.46 : line === wall ? 0.86 : 0.38
    const p = line.at(corner ? rand() * 1.45 : rand() * line.length, 0.32 + rand() ** 2 * spread)
    const base = ground(p.x, p.z)
    rock((u, v, d) => [p.x + u * radius, base + d * radius * 0.61, p.z - v * radius * 0.75], true)
  }
}
