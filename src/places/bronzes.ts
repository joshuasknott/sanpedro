import { TAU } from '../math.ts'
import { Place, frame, point, shape, type Masonry, type Sculpt } from './model.ts'
import type { V } from '../world/batch.ts'
import { basin } from './fountains.ts'
import { dedication } from './lettering.ts'
import { parterre } from './islands.ts'

const bronze = 0x5c5141,
  dark = 0x353933,
  verdigris = 0x4e635a
const polished = 0x93765a,
  shadow = 0x41403a

function portrait(m: Masonry, near: Masonry, p: Sculpt, hair: boolean) {
  m.rod(p(0, -0.23, -0.02), p(0, 0.018, 0), 0.089, bronze, 9, 0.083)
  shape(
    m,
    p,
    [
      [-0.131, 0.041, 0.049, 0.067],
      [-0.105, 0.079, 0.081, 0.038],
      [-0.044, 0.106, 0.11, 0.015],
      [0.048, 0.107, 0.117],
      [0.104, 0.095, 0.101, -0.007],
      [0.146, 0.055, 0.053, -0.015],
      [0.155, 0.014, 0.014, -0.015],
    ],
    bronze,
  )
  for (const side of [-1, 1]) {
    near.oval(p(side * 0.104, -0.013, -0.01), 0.025, 0.044, 0.021, bronze, 6, 4)
    near.rod(p(side * 0.014, 0.036, 0.119), p(side * 0.082, 0.026, 0.085), 0.015, bronze, 6, 0.009)
    near.oval(p(side * 0.043, 0.01, 0.108), 0.013, 0.008, 0.014, dark, 6, 4)
    if (!hair) near.rod(p(0, -0.05, 0.136), p(side * 0.071, -0.076, 0.099), 0.018, dark, 7, 0.011)
  }
  near.rod(p(0, 0.029, 0.111), p(0, -0.027, 0.138), 0.013, polished, 6, 0.024)
  near.oval(p(0, -0.03, 0.138), 0.026, 0.014, 0.018, bronze, 6, 4)
  near.rod(p(-0.034, -0.075, 0.118), p(0.034, -0.075, 0.118), 0.007, shadow)
  m.oval(p(0, hair ? 0.066 : 0.029, -0.053), 0.115, hair ? 0.131 : 0.113, 0.108, dark)
  if (hair) m.oval(p(0, 0.013, -0.175), 0.087, 0.081, 0.087, dark)
}

export function marquis(s: Place) {
  parterre(s)
  const x = -226.82,
    z = -736.68,
    angle = 2.022
  const p = frame(x, z, angle),
    h = s.floor(x, z)
  const { stone, near } = s
  const base = (u: number, y: number, v: number) => point(p(u, v), h + y)
  const box = (u: number, y: number, v: number, w: number, height: number, d: number, c: number) => {
    const a = base(u, y, v)
    stone.box(...a, w, height, d, c, Math.cos(angle), Math.sin(angle))
  }
  // Way 322836176. Stone drum, two setbacks, ashlar, dark inset plaque.
  stone.cylinder(x, h - 0.37, z, 2.14, 2.14, 0.585, 40, 0xa9a295)
  stone.cylinder(x, h + 0.214, z, 2.18, 2.14, 0.081, 40, 0xd3c8b2)
  box(0, 0.399, 0, 2.54, 0.21, 2.54, 0xbcb5a6)
  box(0, 0.568, 0, 2.18, 0.13, 2.18, 0x847f75)
  box(0, 0.681, 0, 1.94, 0.1, 1.94, 0xcec8b9)
  box(0, 1.374, 0, 1.71, 1.29, 1.71, 0xa7a398)
  box(0, 2.046, 0, 1.82, 0.058, 1.82, 0x716d63)
  box(0, 2.159, 0, 2.03, 0.17, 2.03, 0xc0b9a8)
  box(0, 2.289, 0, 1.64, 0.096, 1.64, 0x75756b)
  box(0, 2.378, 0, 1.16, 0.085, 1.04, shadow)
  box(0, 1.402, 0.866, 1.39, 0.66, 0.041, 0x47423b)
  dedication(near, ...base(0, 1.367, 0.889), angle)
  for (const u of [-0.614, 0.614])
    for (const y of [1.15, 1.64]) {
      near.oval(base(u, y, 0.891), 0.025, 0.025, 0.025, polished, 7, 4)
    }
  s.solid(x, z, 2.14)

  const a: Sculpt = (u, y, v) => base(1.217 * u, 2.414 + y * 1.217, v * 1.217)
  for (const f of [-1, 1]) {
    const foot = 0.179 * f,
      step = f * 0.118
    const leg: Sculpt = (x, h, z) => a(foot + x, h, step + z)
    shape(
      stone,
      leg,
      [
        [0, 0.099, 0.186, 0.053],
        [0.048, 0.099, 0.188, 0.053],
        [0.108, 0.09, 0.156, 0.04],
        [0.182, 0.081, 0.083],
        [0.361, 0.091, 0.104],
        [0.479, 0.096, 0.112],
      ],
      dark,
    )
    stone.rod(a(foot, 0.433, step), a(0.143 * f, 0.995, 0.038 * f), 0.116, bronze, 9, 0.16)
    near.rod(leg(0, 0.399, 0), leg(0, 0.444, 0), 0.124, polished, 9)
  }
  shape(
    stone,
    a,
    [
      [0.787, 0.269, 0.196],
      [0.94, 0.258, 0.185],
      [1.111, 0.202, 0.136],
      [1.28, 0.239, 0.159],
      [1.447, 0.264, 0.162],
      [1.526, 0.198, 0.125],
      [1.555, 0.109, 0.101],
    ],
    bronze,
  )
  shape(
    stone,
    a,
    [
      [1.076, 0.23, 0.154],
      [1.11, 0.225, 0.153],
      [1.156, 0.224, 0.15],
    ],
    verdigris,
  )
  shape(
    stone,
    a,
    [
      [1.51, 0.127, 0.117],
      [1.597, 0.106, 0.093],
    ],
    dark,
  )
  portrait(stone, near, (u, h, v) => a(u, 1.732 + h, v + 0.007), false)

  for (const f of [-1, 1]) {
    const shoulder = a(f * 0.232, 1.432, 0),
      elbow = a(f * 0.325, 1.155, -0.043)
    const hand = f < 0 ? a(-0.301, 0.839, 0.091) : a(0.176, 1.109, 0.219)
    stone.oval(shoulder, 0.132, 0.122, 0.136, bronze, 8, 5)
    stone.rod(shoulder, elbow, 0.122, bronze, 8, 0.094)
    stone.oval(elbow, 0.095, 0.105, 0.097, bronze, 8, 4)
    stone.rod(elbow, hand, 0.098, bronze, 8, 0.075)
    stone.oval(hand, 0.084, 0.113, 0.086, bronze, 8, 5)
    near.oval(a(f * 0.237, 1.519, 0), 0.133, 0.039, 0.122, polished, 8, 5)
    for (let k = 0; k < 5; k++) {
      const t = k / 4
      near.oval(a(f * (0.065 + 0.034 * t), 1.188 + t * 0.246, 0.151), 0.017, 0.017, 0.017, polished, 6, 4)
    }
  }
  for (let k = 0; k < 3; k++) {
    const u = 0.098 + 0.032 * k
    near.rod(a(u, 1.414, 0.135), a(u, 1.351, 0.156), 0.017, dark, 4)
    near.oval(a(u, 1.342, 0.162), 0.022, 0.026, 0.018, polished, 6, 4)
  }
  stone.rod(a(0.302, 0.007, 0.33), a(0.184, 1.176, 0.221), 0.024, dark, 7, 0.04)
  stone.rod(a(0.09, 1.021, 0.227), a(0.303, 1.021, 0.227), 0.024, polished)
  stone.oval(a(0.184, 1.182, 0.221), 0.055, 0.066, 0.055, polished, 7, 4)
}

/** La Lavandera, by Ana María Castillo, on the small circular axis of
 * Plaza José Agüera. A wet blue-tiled trough, cloth and a leaning pose. */
export function washerwoman(s: Place) {
  const x = -252.5,
    z = -749.56,
    angle = -1.112
  const p = frame(x, z, angle)
  const y = basin(
    s,
    [p(-1.56, -1.17), p(-1.56, 1.17), p(1.56, 1.17), p(1.56, -1.17)].flat(),
    0.241,
    0.177,
    0x247db1,
    0xe9dec8,
  )
  const at: Sculpt = (u, h, v) => point(p(u, v), y + h)
  const { stone, near } = s
  const block = (v: number, h: number, w: number, d: number, dy: number, c: number) =>
    stone.box(...at(0, h, v), w, dy, d, c, Math.cos(angle), Math.sin(angle))
  block(-0.193, 0.137, 1.64, 1.52, 0.36, 0xe9e1ce)
  block(-0.193, 0.345, 1.71, 1.573, 0.073, 0xfff5de)
  block(0.325, 0.688, 1.38, 0.466, 0.63, 0xc9c3b8)
  block(0.325, 1.033, 1.47, 0.545, 0.078, 0xe2dbc9)
  block(0.572, 0.777, 1.29, 0.031, 0.361, 0x39759c)
  const a: Sculpt = (u, h, v) => at(u, h + 0.371, v - 0.493)
  shape(
    stone,
    a,
    [
      [0, 0.357, 0.348],
      [0.221, 0.339, 0.306],
      [0.56, 0.294, 0.257],
      [0.788, 0.258, 0.227, -0.036],
      [0.965, 0.226, 0.208, -0.013],
      [1.085, 0.192, 0.172, 0.092],
    ],
    verdigris,
    0.115,
  )
  shape(
    stone,
    a,
    [
      [1.006, 0.217, 0.194, 0.043],
      [1.146, 0.201, 0.172, 0.146],
      [1.298, 0.253, 0.207, 0.274],
      [1.435, 0.257, 0.165, 0.386],
      [1.48, 0.125, 0.133, 0.45],
    ],
    bronze,
  )
  portrait(stone, near, (u, h, v) => a(u, h * 0.9 + 1.571 - v * 0.45, v + 0.55 + h * 0.45), true)
  for (const f of [-1, 1]) {
    const shoulder = a(0.221 * f, 1.378, 0.377),
      elbow = a(0.318 * f, 1.019, 0.662)
    const hand = a(0.187 * f, 0.769, 0.919 + 0.078 * f)
    stone.rod(shoulder, elbow, 0.115, bronze, 9, 0.079)
    stone.oval(shoulder, 0.131, 0.132, 0.143, bronze)
    stone.oval(elbow, 0.081, 0.094, 0.087, verdigris)
    stone.rod(elbow, hand, 0.082, verdigris, 9, 0.063)
    stone.oval(hand, 0.092, 0.059, 0.104, polished, 8, 5)
  }
  const cloth = (u: number, j: number) => {
    const wave = 0.027 * Math.sin(u * 39)
    return at(
      u,
      [1.096, 1.115, 1.074, 0.806, 0.394, 0.221][j] + (j < 2 ? wave * 0.4 : wave),
      [0.203, 0.626, 0.644, 0.635, 0.67, 0.757][j] + wave,
    )
  }
  for (let i = 0; i < 16; i++) {
    const a = (i - 8) * 0.041,
      b = a + 0.041
    for (let j = 0; j < 5; j++) stone.quad(cloth(a, j), cloth(b, j), cloth(b, j + 1), cloth(a, j + 1), 0x69776b)
  }
  s.solid(x, z, 1.48)
}
