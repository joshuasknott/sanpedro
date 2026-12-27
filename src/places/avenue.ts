import { TAU, random } from '../math.ts'
import type { V } from '../world/batch.ts'
import { Place, frame, point, polar, type Plan } from './model.ts'
import { basin, jet, lineSolids, row } from './fountains.ts'

const brass = 0x9c8361,
  iron = 0x3e443f,
  oxide = 0x685039
const marble = 0xe6dcc7,
  granite = 0x9f9c95

/** MoMaA's walk-through replacement for the deteriorated Barco Pesquero.
 * The split raised font recalls the fish and four lobes of Vega del Mar.
 * The middle of the timber walk is never included in the collision discs. */
export function baptismal(s: Place) {
  const at = frame(-59.18, -147.63, -0.205)
  const half: Plan[] = [
    [1.47, -9],
    [2.67, -7.97],
    [3.72, -6.55],
    [4.21, -5.1],
    [4.34, -3.44],
    [5.65, -2.75],
    [6.52, -1.58],
    [6.84, 0],
    [6.52, 1.58],
    [5.65, 2.75],
    [4.34, 3.44],
    [4.21, 5.1],
    [3.72, 6.55],
    [2.67, 7.97],
    [1.47, 9],
  ]
  for (const side of [-1, 1]) {
    const p = (u: number, v: number) => at(u * side, v)
    const y = basin(
      s,
      half.flatMap(([x, z]) => p(x, z)),
      0.254,
      0.33,
      0x439fa0,
      0xede4d0,
    )
    for (let k = -4; k <= 4; k++) {
      const v = k * 1.42,
        dx = 2.9 + 2.55 * Math.exp((-v * v) / 7)
      jet(s, y, p(2.05, v), p(dx, v), 1.73 - Math.abs(k) * 0.194, 0.044)
    }
    lineSolids(s, p(2.73, -5.76), p(2.73, 5.76), 1.29)
    s.solid(...p(4.27, 0), 2.42)
    s.solid(...p(2.18, -7.47), 0.71)
    s.solid(...p(2.18, 7.47), 0.71)
  }
  const q = (u: number, v: number, h: number) => s.surface(at(u, v), h)
  const boards = [0xb18a61, 0xaa8059, 0xb8916c, 0xac8359, 0xb58962]
  const count = 116
  for (let i = 0; i < count; i++) {
    const a = (i - count / 2) * 0.16,
      b = a + 0.16
    const h = 0.058,
      c = boards[(i * 17 + Math.floor(i / 4)) % boards.length]
    s.stone.quad(q(-1.48, a, h), q(1.48, a, h), q(1.48, b - 0.006, h), q(-1.48, b - 0.006, h), c)
    s.stone.quad(q(-1.48, b - 0.006, h), q(1.48, b - 0.006, h), q(1.48, b, h), q(-1.48, b, h), 0x5c4835)
    if (i < 6 || i >= count - 6) {
      for (const u of [-1.48, 1.48])
        s.stone.quad(q(u, a, h), q(u, b, h), q(u, b, -0.055), q(u, a, -0.055), 0x82603b)
    }
    for (const u of [-1.33, 1.33]) {
      s.near.quad(
        q(u, a + 0.07, h + 0.003),
        q(u + 0.019, a + 0.07, h + 0.003),
        q(u + 0.019, a + 0.089, h + 0.003),
        q(u, a + 0.089, h + 0.003),
        0x63584a,
      )
    }
  }
  for (const side of [-1, 1]) {
    const v = 9.28 * side
    s.stone.quad(
      q(-1.48, v, 0.058),
      q(1.48, v, 0.058),
      q(1.48, v + 0.43 * side, -0.018),
      q(-1.48, v + 0.43 * side, -0.018),
      0x8c7058,
    )
  }
}

function anchor(s: Place, x: number, z: number, y: number, yaw: number, scale: number) {
  const place = frame(x, z, yaw)
  const pt = (u: number, h: number, depth = 0) => point(place(u * scale, (depth - h * 0.17) * scale), y + h * scale)
  const { stone, near } = s
  const seed = random(Math.round(x * 1000))
  const rock = [0xada598, 0xc0b8ab, 0x8b8881, 0xb7ada0, 0x98938a]
  for (let i = 0; i < 10; i++) {
    const [a, b] = polar(x, z, i < 3 ? 0.55 : 1.34, i * 2.4)
    stone.oval([a, y + 0.12, b], 0.82, 0.39 + seed() * 0.57, 0.76, rock[i % 5], 7, 4)
  }
  stone.rod(pt(0, 0.42), pt(0, 3.64), 0.156 * scale, iron, 8, 0.103 * scale)
  stone.rod(pt(-1.11, 2.89, -0.13), pt(1.11, 2.89, 0.13), 0.091 * scale, oxide, 7)
  for (const side of [-1, 1]) {
    stone.oval(pt(1.11 * side, 2.89, 0.13 * side), 0.118, 0.119, 0.118, iron, 6, 4)
    const fluke = (i: number) => pt(side * Math.sin(i) * 1.51, 0.71 + (1 - Math.cos(i)) * 1.62)
    for (let i = 0; i < 6; i++) {
      stone.rod(fluke(i * 0.18), fluke((i + 1) * 0.18), 0.155 - 0.009 * i, iron, 7, 0.146 - 0.009 * i)
    }
    // Chisel-shaped forged palms, with a bent spine and two bevelled faces.
    const tip = pt(side * 1.61, 2.16),
      a = pt(side * 0.87, 1.47),
      b = pt(side * 1.67, 1.28)
    const nose = pt(side * 1.33, 1.59, 0.14),
      back = pt(side * 1.33, 1.59, -0.14)
    for (const [u, v] of [
      [tip, a],
      [a, b],
      [b, tip],
    ]) {
      stone.tri(u, v, nose, iron)
      stone.tri(v, u, back, 0x545447)
    }
  }
  const eye = (t: number) => pt(0.265 * Math.cos(t), 3.869 + 0.265 * Math.sin(t))
  for (let i = 0; i < 16; i++) stone.rod(eye((TAU * i) / 16), eye((TAU * (i + 1)) / 16), 0.061, iron, 5)
  for (const h of [1.12, 2.7, 3.08, 3.44]) near.rod(pt(0, h), pt(0, h + 0.064), 0.164 * scale, oxide, 8)
}

// Way 323202265 was also tagged as a building. Two shallow pans, with a
// small step midway down the 40 m slope, keep the bottom end near eye level.
export function anchors(s: Place) {
  const p = frame(31.04, 285.72, -0.215)
  for (const sign of [-1, 1]) {
    const near = 0.01 * sign,
      far = 18.23 * sign
    const plan = [p(-7.55, near), p(7.55, near), p(7.55, far), p(-7.55, far)]
    const y = basin(s, plan.flat(), 0.177, 0.48, 0x69b3b2, marble)
    for (const side of [-1, 1]) {
      const a = p(side * 3.08, sign * (9.1 + 1.53 * side))
      anchor(s, ...a, y, side * 0.53 + (sign < 0 ? Math.PI : 0), side < 0 ? 0.91 : 1.03)
      row(s, y, p(6.59 * side, 2.23 * sign), p(6.59 * side, 15.9 * sign), 8, 1.42, -1.43 * side, 0.31 * side)
      lineSolids(s, p(3.8 * side, 3.65 * sign), p(3.8 * side, 14.64 * sign), 3.85)
    }
    for (let k = 0; k < 3; k++) {
      const v = sign * (2.08 + 1.12 * k)
      jet(s, y, p(0, v), p(0.09, v + 0.11), 2.63 - k * 0.38, 0.114)
    }
  }
}

/** Long, round-ended fountain on Glorieta Juan Alcántara Gómez.
 * The masts, collars, spreaders and stays are silhouettes against the sea. */
export function masts(s: Place) {
  const p = frame(126.58, 743.59, -0.322)
  const capsule = (straight: number, radius: number) => {
    const ring: Plan[] = []
    for (const side of [-1, 1]) {
      for (let i = 0; i <= 18; i++) {
        const a = (Math.PI * i) / 18
        ring.push(p(side * (straight + Math.sin(a) * radius), side * radius * Math.cos(a)))
      }
    }
    return ring
  }
  const y = basin(s, capsule(7.23, 7.36).flat(), 0.189, 0.38, 0x56a5b9, marble)
  lineSolids(s, p(-7.2, 0), p(7.2, 0), 7.22)
  const at = (u: number, h: number, depth = 0) => point(p(u, depth), y + h)
  const plinth = capsule(5.73, 2.22)
  const { stone, near } = s
  for (let i = 0; i < plinth.length; i++) {
    const a = plinth[i],
      b = plinth[(i + 1) % plinth.length]
    stone.quad(point(a, y - 0.09), point(b, y - 0.09), point(b, y + 0.31), point(a, y + 0.31), granite)
    stone.tri(at(0, 0.31), point(a, y + 0.31), point(b, y + 0.31), marble)
  }
  for (let i = -1; i <= 1; i++) {
    const u = 5.38 * i,
      h = i === 0 ? 10.85 : 8.3
    const [x, z] = p(u, 0)
    stone.cylinder(x, y + 0.305, z, 0.53, 0.43, 0.32, 12, granite)
    stone.cylinder(x, y + 0.617, z, 0.36, 0.36, 0.13, 10, brass)
    stone.cylinder(x, y + 0.745, z, 0.133, 0.073, h - 0.745, 9, 0xe7e9df)
    stone.oval(at(u, h), 0.118, 0.15, 0.118, brass, 7, 4)
    const mast = (z: number, t: number): V => at(u, h * t, z)
    for (const [level, width] of [
      [0.5, 1.36],
      [0.724, 0.89],
    ]) {
      stone.rod(mast(-width, level), mast(width, level), 0.062, 0xd0d7d2, 6)
      near.cylinder(x, y + h * level - 0.067, z, 0.163, 0.163, 0.135, 10, 0x8d9b97)
    }
    for (const sign of [-1, 1]) {
      const wire = [at(u, 0.31, 1.8 * sign), mast(sign * 1.36, 0.5), mast(sign * 0.89, 0.724), mast(0, 0.98)]
      for (let k = 1; k < wire.length; k++) stone.rod(wire[k - 1], wire[k], 0.024, 0x878f8b, 4)
      near.rod(at(u, 0.31, 1.8 * sign), at(u, 0.92, 1.74 * sign), 0.053, brass, 6)
    }
    if (i !== 0) stone.rod(at(u, h - 0.3), at(0, 10.45), 0.021, 0xa9b0ac, 4)
  }
  for (const sign of [-1, 1]) {
    row(s, y, p(-8.1, 6.24 * sign), p(8.1, 6.24 * sign), 11, 1.95, -0.88 * sign, -2.65 * sign)
    for (let k = -3; k <= 3; k++) {
      const t = 0.31 * k
      jet(
        s,
        y,
        p(sign * (7.23 + 6.16 * Math.cos(t)), 6.16 * Math.sin(t)),
        p(sign * (7.23 + 2.75 * Math.cos(t)), 2.75 * Math.sin(t)),
        1.86,
        0.045,
      )
    }
  }
}
