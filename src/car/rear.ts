import { deck, fascia, flank, screenFoot, tail } from './body.ts'
import { aft, arc, clamp, mix, sides, smooth, up } from './geometry.ts'
import { frontPlate } from './front.ts'
import type { Batch, Coachwork, Tint, V } from './geometry.ts'

// Blend into the tangent of the rear quarter and taper the lamp at the return.
function lens(t: number, y: number, lift: number) {
  const x = Math.abs(t),
    side = Math.sign(t)
  if (x < 0.878) return fascia(1, t, y, lift)
  const wrap = smooth(0.929, 0.997, x)
  const h = mix(y, 0.661 + (y - 0.64) * 0.52, wrap)
  if (x >= 0.942) return flank(side, tail - (0.313 * (x - 0.942)) / 0.051, h, lift)
  const u = (x - 0.878) / 0.064
  const bend = mix(0.878, 1, smooth(0, 1, u)) + 0.064 * u * (1 - u) ** 2
  return fascia(1, side * bend, h, lift)
}

function band(
  batch: Batch,
  left: number,
  right: number,
  centre: number,
  height: number,
  offset: number,
  color: Tint,
  n = 20,
  m = 2,
  radius = 0.008,
  bow = 0,
) {
  batch.grid(
    n,
    m,
    (u, v) => {
      const t = mix(left, right, 0.5 - 0.5 * Math.cos(Math.PI * u))
      const x = Math.min(t - left, right - t)
      const corner = (1 - Math.sqrt(1 - clamp(1 - x / radius) ** 2)) * Math.min(radius, height * 0.45)
      const y = centre + (v - 0.5) * (height - corner * 2) - 0.018 * t ** 4
      return centre < 0.55 ? fascia(1, t, y, offset) : lens(t, y, offset + bow * Math.sin(Math.PI * v))
    },
    aft,
    color,
  )
}

function lamps(b: Coachwork) {
  const smoked = 0x31090d,
    seal = 0x16151a
  band(b.trim, -0.993, 0.993, 0.659, 0.185, 0.004, seal, 64, 3, 0.017)
  band(b.optics, -0.99, 0.99, 0.66, 0.164, 0.007, 0x1e1017, 64, 3, 0.018)
  band(
    b.covers,
    -0.989,
    0.989,
    0.66,
    0.165,
    0.019,
    (u) => (Math.abs(Math.abs(Math.cos(Math.PI * u)) - 0.48) < 0.065 ? 0x989996 : 0x801926),
    64,
    5,
    0.018,
    0.009,
  )
  band(b.optics, -0.517, 0.517, 0.659, 0.138, 0.008, smoked, 20)
  band(b.tail, -0.977, 0.977, 0.716, 0.02, 0.013, 0x9b0811, 46, 1)
  for (let j = 0; j < 3; j++) {
    band(b.optics, -0.4, 0.4, 0.615 + j * 0.031, 0.01, 0.011, 0x65121a, 16, 1)
  }
  for (const side of sides) {
    const lamp = (
      batch: Batch,
      a: number,
      z: number,
      y: number,
      h: number,
      d: number,
      color: Tint,
      n = 16,
      m = 1,
    ) => band(batch, side < 0 ? -z : a, side < 0 ? -a : z, y, h, d, color, n, m)
    lamp(b.optics, 0.42, 0.976, 0.646, 0.115, 0.01, 0x5f0712, 22, 2)
    lamp(b.tail, 0.424, 0.963, 0.598, 0.014, 0.014, 0x98030b)
    lamp(b.tail, 0.966, 0.979, 0.66, 0.113, 0.014, 0x930811, 5, 3)
    lamp(b.optics, 0.429, 0.533, 0.642, 0.06, 0.013, seal, 6)
    lamp(b.reverse, 0.439, 0.523, 0.642, 0.045, 0.016, (u) => (Math.round(u * 10) % 2 ? 0xa19e95 : 0xede2d9), 10, 2)
    for (let j = 0; j < 3; j++) {
      const left = 0.544 + j * 0.113
      lamp(
        b.brake,
        left,
        left + 0.105,
        0.656,
        0.085,
        0.014,
        (_, v) => [0x420409, 0x9a0610, 0x580108, 0x9b0a10, 0x590009][Math.round(v * 4)],
        6,
        4,
      )
      for (const y of [0.636, 0.655, 0.674]) {
        lamp(b.optics, left + 0.003, left + 0.099, y, 0.003, 0.0155, 0xb12226, 5)
      }
    }
    b.optics.indicator(side, (lens) =>
      lamp(lens, 0.887, 0.961, 0.657, 0.083, 0.015, (u) => (Math.round(u * 18) % 2 ? 0xab3407 : 0xf18d25), 18, 3),
    )
    lamp(b.trim, 0.736, 0.918, 0.425, 0.044, 0.005, seal, 10, 2)
    lamp(b.optics, 0.745, 0.909, 0.425, 0.03, 0.008, 0x8b0812, 10, 2)
  }
}

function engineCover(b: Coachwork) {
  const grille = (u: number, v: number, lift: number) => {
    const x = u * mix(0.455, 0.493, v)
    return deck(mix(1.623, 1.95, v) - 0.08 * u * u, x, lift)
  }
  b.trim.grid(22, 8, (u, v) => grille(2 * u - 1, v, 0.004), up, 0x0e1014)
  for (const side of sides) {
    b.trim.tube((t) => grille(side, t, 0.006), 8, 0.007, 0x212126)
    b.trim.tube((t) => grille(2 * t - 1, (side + 1) / 2, 0.006), 20, 0.007, 0x212126)
    b.trim.tube((t) => grille(side * 0.49, t, 0.012), 5, 0.0045, 0x24252a)
    b.trim.tube(
      (t) => {
        const u = mix(0.87, 1, t)
        const start = screenFoot(1, side * 0.833)
        return deck(mix(start[2], 2.016, t), side * 0.681 * u, 0.0005)
      },
      14,
      0.00275,
      0x21181a,
    )
  }
  for (let i = 0; i < 8; i++) {
    b.trim.grid(
      14,
      2,
      (u, v) => grille(u * 2 - 1, (0.24 + i + v * 0.414) / 8, 0.013 - 0.003 * v),
      up,
      (_, v) => (v === 0 ? 0x414248 : v === 1 ? 0x111217 : 0x25272b),
    )
  }
  // A single rolled ducktail with a tucked-under, high-mounted stop lamp.
  const lip = (u: number, s: number, rise: number) => {
    const x = u * 0.794
    const root = 1 - smooth(0.77, 1, Math.abs(u))
    return deck(s - 0.043 * u ** 2, x, root * rise + 0.001)
  }
  const section = [
    [1.958, 0],
    [2.012, 0.015],
    [2.073, 0.048],
    [2.113, 0.071],
    [2.125, 0.066],
    [2.124, 0.044],
    [2.09, 0.028],
    [2.055, -0.001],
  ]
  b.paint.grid(
    34,
    section.length - 1,
    (u, v) => {
      const [s, y] = section[Math.round(v * (section.length - 1))]
      return lip(u * 2 - 1, s, y)
    },
    true,
  )
  b.trim.grid(26, 1, (u, v) => lip((2 * u - 1) * 0.89, 2.109, mix(-0.001, 0.041, v)), aft, 0x1a1518)
  b.brake.grid(14, 2, (u, v) => lip((2 * u - 1) * 0.344, 2.117, mix(0.01, 0.029, v)), aft, 0x76070f)
}

// Single-stroke, condensed registration lettering. It stays sharp in close
// shots and also works in a headless Three scene, without fonts or a canvas.
const glyphs: Record<string, number[][]> = {
  '1': [
    [0.16, 0.22],
    [0.54, 0],
    [0.54, 1],
  ],
  '9': [
    [0.92, 0.38],
    [0.77, 0.54],
    [0.31, 0.54],
    [0.09, 0.41],
    [0.09, 0.13],
    [0.29, 0],
    [0.71, 0],
    [0.92, 0.14],
    [0.92, 0.85],
    [0.73, 1],
    [0.29, 1],
    [0.1, 0.87],
  ],
  '2': [
    [0.08, 0.22],
    [0.08, 0.14],
    [0.28, 0],
    [0.72, 0],
    [0.92, 0.14],
    [0.92, 0.34],
    [0.08, 0.88],
    [0.08, 1],
    [0.95, 1],
  ],
  R: [
    [0.08, 1],
    [0.08, 0],
    [0.7, 0],
    [0.91, 0.14],
    [0.91, 0.36],
    [0.7, 0.5],
    [0.08, 0.5],
    [0.45, 0.5],
    [0.96, 1],
  ],
  V: [
    [0.04, 0],
    [0.48, 1],
    [0.52, 1],
    [0.96, 0],
  ],
  E: [
    [1, 0],
    [0, 0],
    [0, 0.5],
    [0.77, 0.5],
    [0, 0.5],
    [0, 1],
    [1, 1],
  ],
}
export function registration(cabin: Batch, rival: boolean) {
  const text = rival ? '1991RVR' : '1992RVR'
  plate(cabin, text, (x, y, lift) => [x, 0.464 + y, 2.138 + lift], aft)
  plate(cabin, text, frontPlate, [0, 0, -1])
}

function plate(cabin: Batch, text: string, point: (x: number, y: number, lift: number) => V, normal: V) {
  const plane = (x: number, y: number, w: number, h: number, lift: number, color: number) =>
    cabin.grid(1, 1, (u, v) => point(x + w * (u - 0.5), y + h * (v - 0.5), lift), normal, color)
  plane(0, 0, 0.517, 0.111, 0, 0xeeeae0)
  plane(-0.236, 0, 0.043, 0.11, 0.001, 0x123682)
  function letter(c: string, x: number, y: number, w: number, h: number, ink: number, stroke: number) {
    const path = glyphs[c]
    for (let i = 1; i < path.length; i++) {
      const [a, d] = path[i - 1],
        [e, f] = path[i]
      const dx = (e - a) * w,
        dy = (d - f) * h
      const k = stroke / Math.hypot(dx, dy)
      cabin.grid(
        1,
        1,
        (u, v) => {
          const along = u + k * (u - 0.5),
            across = k * (v - 0.5)
          return point(x + a * w + dx * along - dy * across, y - d * h + dy * along + dx * across, 0.002)
        },
        normal,
        ink,
      )
    }
  }
  for (const [i, c] of [...text].entries()) {
    letter(c, -0.191 + i * 0.062 + (i >= 4 ? 0.017 : 0), 0.033, 0.043, 0.065, 0x101115, 0.01)
  }
  letter('E', -0.243, -0.01, 0.014, 0.021, 0xffffff, 0.004)
  for (let j = 0; j < 12; j++) {
    const [x, y] = arc(j / 12)
    plane(-0.236 + x * 0.014, 0.026 + y * 0.014, 0.003, 0.003, 0.002, 0xfed144)
  }
}

function plateMount(b: Coachwork) {
  b.trim.oval([0, 0.463, 2.113], [0.272, 0.066, 0.024], 0x151519, 0.24, 20, 10)
  for (const side of sides) {
    b.alloy.oval([0.244 * side, 0.464, 2.14], [0.0045, 0.0045, 0.002], 0x797a7d, 1, 6, 4)
    b.trim.oval([side * 0.16, 0.539, 2.131], [0.049, 0.011, 0.02], 0x1a1b1d, 0.53, 10, 4)
  }
}

function valance(b: Coachwork) {
  band(b.trim, -1, 1, 0.346, 0.009, 0.004, 0x27191d, 42, 1, 0.0001)
  b.trim.grid(
    40,
    7,
    (u, v) => {
      const t = (u * 2 - 1) * mix(0.906, 0.827, v)
      return fascia(1, t, mix(0.14, 0.29 - 0.024 * t * t, v), 0.007)
    },
    aft,
    (_, v) => (v < 0.7 ? 0x191b20 : 0x101015),
  )
  for (const side of sides) {
    // Rolled stainless tips with a recessed dark interior.
    const rim = [
      [0.075, 2.078],
      [0.075, 2.193],
      [0.072, 2.204],
      [0.064, 2.204],
      [0.061, 2.19],
      [0.059, 2.148],
      [0, 2.146],
    ]
    b.alloy.grid(
      26,
      rim.length - 1,
      (u, v) => {
        const [r, z] = rim[Math.round(v * (rim.length - 1))],
          [x, y] = arc(u, 0.84)
        return [side * 0.552 + x * r, 0.205 + y * r * 0.784, z - side * 0.012 * x + 0.008 * y]
      },
      false,
      (_, v) =>
        [0x45474c, 0x9b9da1, 0xe2e3e5, 0xbabcc0, 0x28292c, 0x090a0b, 0x020203][Math.round(v * (rim.length - 1))],
      true,
    )
    for (const x of [0.13, 0.315]) {
      b.trim.oval([x * side, 0.177, 2.142], [0.009, 0.073, 0.053], 0x24262b, 0.48, 8, 6, ([x, y, z]) => [
        x,
        y,
        z + (y - 0.19) * 0.17,
      ])
    }
  }
}

export function tailSection(b: Coachwork) {
  engineCover(b)
  lamps(b)
  plateMount(b)
  valance(b)
}
