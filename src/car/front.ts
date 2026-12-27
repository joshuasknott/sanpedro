import { deck, fascia, flank, nose, screenFoot } from './body.ts'
import { arc, clamp, mix, sides } from './geometry.ts'
import type { Batch, Coachwork, V } from './geometry.ts'

const forward: V = [0, 0, -1]

function lights(b: Coachwork, side: number) {
  // Compound, swept lamp buckets. Both projector cells are set back under a
  // common cover. Their reference coordinates are in the plane of the wing.
  const point = (x: number, y: number, d: number): V => {
    const s = -1.885 + y * 0.194 + 0.034 * x + 0.018 * x * x
    const p = deck(s, side * (0.633 + x * 0.17 + y * 0.016), d + 0.004)
    p[2] -= 0.67 * d
    return p
  }
  const normal: V = [side * 0.16, 0.69, -0.74]
  const lens = (u: number, r: number, d: number) => {
    const [x, y] = arc(u, 0.78)
    return point(x * r * (1 - 0.09 * y), y * r, d)
  }
  b.trim.grid(32, 6, (u, v) => lens(u, v, 0.003), normal, 0x111318, true)
  b.trim.tube((u) => lens(u, 1, 0.003), 32, 0.006, 0x17181c, 5, true)
  b.alloy.tube((u) => lens(u, 0.924, 0.008), 32, 0.0045, 0xb2b4b6, 5, true)
  for (const small of [false, true]) {
    const cell = (u: number, r: number, d: number) => {
      const [x, y] = arc(u)
      return point(
        (small ? 0.48 : -0.265) + x * r * (small ? 0.285 : 0.437),
        (small ? 0.073 : 0.018) + y * r * (small ? 0.454 : 0.691),
        d,
      )
    }
    const n = small ? 18 : 24
    b.alloy.grid(
      n,
      4,
      (u, v) => cell(u, mix(0.56, 1, v), 0.013 + 0.009 * Math.sin(Math.PI * v)),
      normal,
      (u, v) => (v === 0 ? 0x272d37 : v === 1 ? 0x686c76 : Math.round(u * n) % 2 ? 0xdfded9 : 0x8c9096),
      true,
    )
    b.head.grid(
      n,
      4,
      (u, v) => cell(u, v * 0.674, 0.03 - 0.014 * v * v),
      normal,
      (_, v) => (small ? 0xc4bfac : v < 0.51 ? 0x45556e : v < 0.8 ? 0x748aa5 : 0x202b39),
      true,
    )
    b.head.grid(n, 1, (u, v) => cell(u, 0.85 + 0.072 * v, 0.023), normal, 0xe1ddcc, true)
  }
  b.covers.grid(32, 5, (u, v) => lens(u, 0.98 * v, 0.009 + 0.035 * (1 - v * v)), normal, 0x586773, true)
}

function intake(b: Coachwork, side: number) {
  const centre = side === 0
  const throat = (u: number, v: number, d: number): V => {
    const t = centre ? u * (0.506 - 0.035 * v) : side * (0.744 + u * (0.149 + 0.017 * v) - 0.014 * v)
    const y = centre ? 0.294 + v * 0.085 + 0.016 * t * t : 0.292 + v * 0.07 - 0.006 * u
    return fascia(-1, t, y, d)
  }
  const n = centre ? 20 : 10
  const surface = (batch: Batch, scale: number, d: number, color: number) => {
    batch.grid(
      n,
      5,
      (u, v) => {
        const x = -Math.cos(Math.PI * u),
          cut = clamp((Math.abs(x) - 0.78) / 0.22)
        return throat(x * scale, scale * (2 * v - 1) * (0.66 + 0.34 * Math.sqrt(1 - cut * cut)), d)
      },
      forward,
      color,
    )
  }
  surface(b.trim, 1.034, 0.004, 0x292a2e)
  surface(b.trim, 0.946, 0.008, 0x0c0d11)
  for (const j of [-1, 0, 1]) {
    b.trim.grid(
      n,
      2,
      (u, v) => throat(mix(-0.925, 0.925, u), j * 0.47 + 0.14 * (v - 0.5), 0.015 + 0.004 * Math.sin(v * Math.PI)),
      forward,
      (_, v) => (v < 0.5 ? 0x1c1d20 : 0x505257),
    )
  }
  if (centre) {
    for (let i = -3; i <= 3; i++) {
      b.trim.grid(1, 4, (u, v) => throat(i * 0.25 + 0.012 * u, (v - 0.5) * 1.84, 0.012), forward, 0x2b2c30)
    }
  } else {
    const indicator = (u: number, v: number, d: number) => {
      const t = side * (0.746 + 0.181 * u)
      return fascia(-1, t, 0.443 - 0.008 * u + 0.033 * v, d)
    }
    b.trim.grid(12, 3, (u, v) => indicator(2 * u - 1, 2 * v - 1, 0.005), forward, 0x16181e)
    b.optics.grid(
      14,
      2,
      (u, v) => indicator(1.18 * u - 0.957, 1.51 * v - 0.755, 0.01),
      forward,
      (u) => (Math.round(u * 14) % 2 ? 0x898989 : 0xe7e1d5),
    )
    for (let i = 0; i < 7; i++) {
      b.head.grid(
        2,
        1,
        (u, v) => indicator(-0.925 + (i + 0.77 * u) * 0.162, 0.63 * (v - 0.5), 0.0115),
        forward,
        0xbcb9ad,
      )
    }
    b.optics.indicator(side, (lens) =>
      lens.grid(
        10,
        2,
        (u, v) => indicator(0.26 + 0.696 * u, 1.51 * v - 0.755, 0.009),
        forward,
        (u) => (Math.round(u * 10) % 2 ? 0xd95d16 : 0xffaf37),
      ),
    )
  }
}

// Local +X reads left to right from in front of the car. Tip the top back
// ten degrees to follow the bumper between the intake and the shut line.
const sin = Math.sin(Math.PI / 18),
  cos = Math.cos(Math.PI / 18)
export function frontPlate(x: number, y: number, lift: number): V {
  return [-x, 0.434 + y * cos + lift * sin, -2.201 + y * sin - lift * cos]
}

function plateFrame(b: Coachwork) {
  // A tapered plinth runs into the curved bumper. Four samples per corner
  // keep the long edges straight, with a small bevel around the face.
  const edge = (u: number, inset: number, lift: number) => {
    const i = Math.round(u * 16),
      corner = Math.floor(i / 4)
    const [x, y] = arc((corner + (i % 4) / 3) / 4)
    const r = 0.011 - inset
    return frontPlate(
      (corner === 0 || corner === 3 ? 0.256 : -0.256) + x * r,
      (corner < 2 ? 0.051 : -0.051) + y * r,
      lift,
    )
  }
  b.trim.grid(
    16,
    2,
    (u, v) => (v === 0 ? edge(u, 0.005, -0.035) : v === 0.5 ? edge(u, 0, -0.004) : edge(u, 0.003, -0.0006)),
    false,
    (_, v) => (v === 0.5 ? 0x36383c : 0x151619),
    true,
  )
  b.trim.grid(16, 1, (u, v) => (v ? frontPlate(0, 0, -0.0006) : edge(u, 0.003, -0.0006)), false, 0x18191d, true)
  for (const x of [-0.204, 0.246]) {
    b.alloy.oval(frontPlate(x, 0, 0), [0.004, 0.004, 0.002], 0xa6a8aa, 1, 8, 4)
  }
}

function bonnetBadge(b: Coachwork) {
  // A polished lip around dark enamel, inset from the leading bonnet seam.
  const point = (x: number, y: number, lift: number) => deck(-1.985 + y, -x, lift)
  const rim = (u: number, scale: number, lift: number) => {
    const [x, y] = arc(u, 0.8)
    return point(0.039 * x * scale, 0.041 * y * scale, lift)
  }
  b.alloy.grid(
    24,
    2,
    (u, v) => (v === 0 ? rim(u, 1, -0.001) : v === 0.5 ? rim(u, 0.97, 0.004) : rim(u, 0.89, 0.0045)),
    false,
    (_, v) => (v ? 0xeee7d9 : 0x363338),
    true,
  )
  b.optics.grid(24, 1, (u, v) => rim(u, 0.89 * (1 - v), 0.0045), false, 0x0b2132, true)
  // Sunset and three tapering reflections from public/sun.svg.
  b.optics.grid(
    13,
    1,
    (u, v) => {
      const [x, y] = arc((13 * u) / 24)
      return v ? point(0, 0.011, 0.0055) : point(x * 0.024, y * 0.024 - 0.002, 0.0055)
    },
    false,
    (u, v) => (!v && Math.abs(13 * u - 6) <= 3 ? 0xffbe4a : 0xff582d),
    true,
  )
  for (const [i, width] of [0.026, 0.021, 0.014].entries()) {
    b.optics.grid(
      1,
      1,
      (u, v) => point((2 * u - 1) * width + 0.003 * (v - 0.5), -0.009 - i * 0.007 + v * 0.004, 0.0055),
      false,
      0xff582d,
    )
  }
}

export function frontSection(b: Coachwork) {
  plateFrame(b)
  bonnetBadge(b)
  intake(b, 0)
  for (const side of sides) {
    lights(b, side)
    intake(b, side)
    b.trim.grid(
      8,
      3,
      (u, v) => {
        const offset = (0.013 + 0.014 * Math.sin(Math.PI * v)) * (1 - u)
        return flank(side, mix(nose, -1.675, u), 0.129 + 0.036 * v + 0.005 * u, offset)
      },
      [side, 0, 0],
      0x26272b,
    )
    // Rolled bonnet shut line following the valley inside the front wings.
    const corner = screenFoot(-1, side * 0.85)
    b.trim.tube(
      (t) => {
        const s = mix(-2.031, corner[2], t)
        const x = mix(0.371, Math.abs(corner[0]), t) - 0.067 * Math.sin(t * Math.PI)
        return deck(s, x * side, 0.0005)
      },
      24,
      0.0027,
      0x24191d,
    )
  }
  b.trim.tube((u) => deck(-2.031 - 0.018 * Math.sin(Math.PI * u), 0.371 * (u * 2 - 1)), 18, 0.0028, 0x24191d)
  b.trim.tube((u) => screenFoot(-1, (u * 2 - 1) * 0.85), 24, 0.003, 0x1b191c)
  b.trim.grid(
    46,
    1,
    (u, v) => {
      const t = Math.sin(Math.PI * (u - 0.5))
      return fascia(-1, t, 0.499 + 0.008 * v - 0.018 * t ** 2, 0.004)
    },
    forward,
    0x28191c,
  )
  b.trim.grid(
    44,
    3,
    (u, v) => {
      const t = Math.sin(Math.PI * (u - 0.5))
      return fascia(-1, t, 0.129 + 0.036 * v, 0.013 + 0.014 * Math.sin(Math.PI * v))
    },
    forward,
    0x26272b,
  )
}
