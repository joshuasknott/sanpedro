import { arc, Batch, between, mix, sides, sum } from '../car/geometry.ts'
import type { V } from '../car/geometry.ts'

const tan = 0xc98964,
  shadow = 0xa56247,
  linen = 0xb4ced7,
  seam = 0x819fae
const frame = 0x211f1e,
  umber = 0x33231f

// Horizontal contours from bottom to top. Independent front/back depths
// let the jaw taper, the neck incline and the shirt follow the seat rake.
type Ring = [y: number, halfWidth: number, front: number, back: number, color: number]
function loft(b: Batch, sides: number, rows: Ring[], power = 1) {
  const last = rows.length - 1
  b.grid(
    sides,
    last,
    (u, v) => {
      const [y, width, front, back] = rows[Math.round(v * last)]
      const [c, s] = arc(u, power)
      return [s * width, y, mix(front, back, (1 - c) / 2)]
    },
    true,
    (_, v) => rows[Math.round(v * last)][4],
    true,
  )
}

function contour(rows: Ring[], y: number): V {
  const i = rows.findIndex((r, i) => r[0] >= y || i === rows.length - 1)
  const a = rows[i - 1],
    b = rows[i],
    t = (y - a[0]) / (b[0] - a[0])
  return [mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3], b[3], t)]
}

export function portrait() {
  const b = new Batch()
  // The lower cheek transitions into a close-cropped beard.
  const skull: Ring[] = [
    [-0.111, 0, -0.056, -0.056, umber],
    [-0.107, 0.028, -0.087, -0.018, 0x513831],
    [-0.098, 0.043, -0.093, 0.018, 0x604239],
    [-0.083, 0.056, -0.092, 0.035, 0x775044],
    [-0.07, 0.061, -0.095, 0.052, 0x946451],
    [-0.052, 0.065, -0.093, 0.071, 0xb57554],
    [-0.035, 0.07, -0.092, 0.087, tan],
    [-0.018, 0.074, -0.091, 0.098, 0xd79975],
    [0.001, 0.073, -0.085, 0.105, 0xbc7957],
    [0.018, 0.074, -0.095, 0.108, tan],
    [0.04, 0.074, -0.092, 0.104, 0xd69974],
    [0.063, 0.069, -0.085, 0.096, tan],
    [0.086, 0.055, -0.068, 0.08, shadow],
    [0.103, 0.033, -0.038, 0.05, shadow],
    [0.11, 0, 0.005, 0.005, shadow],
  ]
  loft(b, 24, skull, 0.84)
  // Nasal bridge and alae. Keep the mouth a soft line in the stubble.
  loft(b, 10, [
    [-0.048, 0, -0.091, -0.091, shadow],
    [-0.043, 0.012, -0.11, -0.081, shadow],
    [-0.036, 0.013, -0.118, -0.082, 0xd6916d],
    [-0.029, 0.01, -0.116, -0.081, 0xdca07b],
    [0.003, 0.008, -0.1, -0.079, tan],
    [0.021, 0, -0.09, -0.09, tan],
  ])
  b.oval([0, -0.07, -0.092], [0.02, 0.005, 0.005], 0xa96051, 1, 10, 4)
  b.tube(
    (t) => {
      const x = t * 2 - 1
      return [0.024 * x, -0.069 - 0.0006 * x * x, -0.0975 + 0.0045 * x * x]
    },
    8,
    0.0016,
    0x643833,
  )
  for (const s of sides) {
    b.oval([0.01 * s, -0.04, -0.099], [0.006, 0.005, 0.007], 0xbf7d59, 1, 8, 4)
    b.oval([0.073 * s, -0.016, 0.013], [0.013, 0.03, 0.018], tan, 0.88, 10, 6, ([x, y, z]) => [
      x,
      y,
      z + 0.22 * (y + 0.016),
    ])
    b.oval([0.084 * s, -0.014, 0.011], [0.003, 0.017, 0.009], shadow, 1, 8, 4)
    // Squared acetate sun lenses with a curved wrap towards the temples.
    const lens = (u: number, r: number): V => {
      const [a, h] = arc(u, 0.65)
      const x = 0.039 + 0.03 * a * r
      return [x * s, 0.001 + 0.022 * h * r + 0.003 * a * r, -0.107 + 4.5 * x * x - 0.003 * h * r]
    }
    b.grid(20, 2, lens, [0, 0, -1], (u) => (Math.sin(2 * Math.PI * u) > 0 ? 0x192227 : 0x493b33), true)
    b.grid(20, 1, lens, [0, 0, 1], 0x201f21, true)
    b.tube((u) => lens(u, 1), 20, 0.0027, frame, 5, true)
    b.tube(
      (t) => [0.069 * s + 0.01 * s * Math.sin(2 * t), 0.014 - 0.01 * t ** 3, -0.089 + 0.119 * t],
      6,
      0.0034,
      frame,
      5,
    )
    b.oval([0.072 * s, 0.014, -0.081], [0.0018, 0.002, 0.005], 0x9c8264, 1, 6, 4)
    b.tube(
      (t) => {
        const x = 0.014 + 0.045 * t,
          y = 0.026 + 0.004 * Math.sin(Math.PI * t) - 0.005 * t
        const [w, f, r] = contour(skull, y)
        return [s * x, y, mix(f, r, (1 - (1 - (x / w) ** (2 / 0.84)) ** (0.84 / 2)) / 2)]
      },
      7,
      0.0034,
      umber,
    )
    b.tube(
      (t) => [0.082 * s, -0.014 + 0.022 * Math.cos(4 * t), 0.012 - 0.013 * Math.sin(4 * t)],
      8,
      0.003,
      0xd99570,
      5,
    )
  }
  b.tube((t) => [0.026 * t - 0.013, 0.009 + 0.002 * Math.sin(Math.PI * t), -0.107], 5, 0.0028, frame, 5)

  // Short swept hair. Pull down the hairline at the nape and temples,
  // with the part offset to one side and a fuller wave above the brow.
  const cap = (u: number, v: number): V => {
    const [c, s] = arc(u, 0.84),
      front = Math.max(0, c),
      back = Math.max(0, -c)
    const line = 0.016 + 0.046 * front ** 2 - 0.078 * back ** 2 - 0.01 * Math.exp(-((s + 0.64) ** 2) / 0.024)
    const rise = Math.sin((v * Math.PI) / 2)
    const [w, f, r] = contour(skull, mix(line, 0.11, rise))
    const fold = Math.sin(Math.PI * v)
    const side = Math.cos((v * Math.PI) / 2)
    const depth = mix(f, r, (1 - c) / 2)
    return [
      s * (w + side * 0.006) - 0.005 * rise ** 3,
      mix(line, 0.12, rise) + 0.01 * front * s * fold,
      depth - 0.006 * c * side - 0.014 * front * fold,
    ]
  }
  b.grid(
    32,
    12,
    cap,
    true,
    (u, v) =>
      v < 0.15 ? 0x251b19 : v > 0.9 ? umber : [0x392722, 0x462f25, 0x382620, 0x2b201f][Math.round(32 * u) % 4],
    true,
  )
  // Shallow ridges fan back from the part, tapering into the crown.
  for (let i = 0; i < 13; i++) {
    const start = (i - 7) * 0.028
    b.grid(
      3,
      6,
      (u, v) => {
        const a = start + 0.072 * Math.sin(1.9 * v) + 0.016 * (u - 0.5)
        const [c, s] = arc(a)
        const lift = 0.003 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)
        return sum(cap(a, 0.025 + v * 0.74), [s, 0.5 + v, -c], lift)
      },
      true,
      (u) => (u < 0.5 ? 0x493026 : 0x37221d),
    )
  }
  // Tuck the hairline into the skin rather than leaving an open shell.
  b.grid(
    32,
    1,
    (u, v) => {
      const [x, y, z] = cap(u, 0)
      return [x * (0.84 + 0.16 * v), y + 0.004 * (1 - v), z * (0.81 + 0.19 * v)]
    },
    true,
    umber,
    true,
  )
  for (const s of sides) {
    b.oval([0.073 * s, 0.009, -0.016], [0.005, 0.025, 0.013], umber, 0.65, 8, 4)
  }
  return b
}

export function seated() {
  const b = new Batch()
  // The legs disappear below the dashboard. Keep the knees underneath
  // the low rim and the trousers inside the raised seat bolsters.
  for (const s of sides) {
    b.oval([0.089 * s, 0.535, -0.058], [0.081, 0.058, 0.221], 0x353c44, 0.74, 10, 6, ([x, y, z]) => [
      x,
      y - 0.052 * Math.max(0, (-z - 0.108) / 0.17),
      z,
    ])
  }
  const shirt: Ring[] = [
    [0.53, 0, 0.08, 0.08, seam],
    [0.558, 0.141, -0.029, 0.175, seam],
    [0.597, 0.151, -0.047, 0.195, 0x98b4c0],
    [0.622, 0.149, -0.036, 0.199, seam],
    [0.65, 0.144, -0.039, 0.204, linen],
    [0.699, 0.139, -0.025, 0.214, 0x9bb8c5],
    [0.766, 0.149, -0.02, 0.23, linen],
    [0.828, 0.167, -0.016, 0.243, linen],
    [0.879, 0.182, 0.002, 0.248, 0xbcd5dc],
    [0.915, 0.177, 0.038, 0.243, linen],
    [0.941, 0.149, 0.073, 0.229, 0xc9dee5],
    [0.958, 0.08, 0.103, 0.213, linen],
    [0.964, 0, 0.148, 0.148, seam],
  ]
  loft(b, 24, shirt, 0.79)
  loft(b, 14, [
    [0.894, 0.07, 0.055, 0.219, shadow],
    [0.945, 0.064, 0.083, 0.215, shadow],
    [0.979, 0.054, 0.101, 0.206, 0xa2684e],
    [1.024, 0.052, 0.083, 0.207, shadow],
    [1.052, 0.047, 0.091, 0.208, tan],
  ])
  // Open shirt, folded collar leaves, placket and mother-of-pearl buttons.
  b.grid(
    6,
    4,
    (u, v) => [
      (u - 0.5) * (0.004 + 0.068 * v),
      0.877 + 0.072 * v,
      -0.001 + 0.077 * v ** 1.48 + 0.006 * (2 * u - 1) ** 2 * v,
    ],
    [0, 0, -1],
    shadow,
  )
  for (const s of sides) {
    b.grid(
      4,
      6,
      (u, v) => {
        const tip = between([s * 0.06, 0.873, 0.005], [s * 0.018, 0.916, 0.033], u)
        const ridge = between([s * 0.096, 0.951, 0.104], [s * 0.042, 0.966, 0.086], u)
        return sum(between(tip, ridge, v), [0, 0, -0.016], Math.sin(Math.PI * v))
      },
      [0, 0, -1],
      (u) => (u < 0.3 ? 0xd8e5e7 : linen),
    )
  }
  b.tube((t) => [0, 0.705 + 0.165 * t, -0.025 + 0.012 * t], 4, 0.003, seam)
  for (const [y, z] of [
    [0.76, -0.022],
    [0.826, -0.017],
    [0.87, -0.004],
  ]) {
    b.oval([0, y, z], [0.005, 0.005, 0.002], 0xe1dcc8, 1, 6, 3)
  }
  // Three-point webbing over the outboard shoulder to the tunnel.
  const belt: V[] = [
    [-0.341, 1.013, 0.321],
    [-0.181, 0.974, 0.166],
    [-0.143, 0.965, 0.11],
    [-0.121, 0.94, 0.051],
    [-0.103, 0.914, 0.022],
    [-0.083, 0.89, -0.001],
  ]
  for (let y = 0.87; y > 0.65; y -= 0.015) belt.push([0.017 - (y - 0.785), y, 0])
  belt.push([0.161, 0.615, -0.018], [0.184, 0.555, 0.028])
  const webbing = (u: number, v: number): V => {
    const i = Math.round(v * (belt.length - 1))
    const [x, y, z] = belt[i],
      edge = u - 0.5
    if (i === 0) return [x, y + 0.015 * edge, z - 0.034 * edge]
    if (i >= belt.length - 2) return [x + 0.046 * edge, y + 0.013 * edge, z + 0.04 * edge]
    if (i < 6) return [x + 0.045 * edge, y + 0.006 * edge, z - 0.014 * edge]
    // Wrap the webbing around the front contour at each height.
    const [width, f, r] = contour(shirt, y)
    const offset = x + 0.06 * edge
    const c = Math.max(0, 1 - Math.abs(offset / width) ** (2 / 0.79)) ** (0.79 / 2)
    return [offset, y, mix(f, r, (1 - c) / 2) - 0.008 - Math.max(0, (x - 0.105) * 0.9)]
  }
  b.grid(4, belt.length - 1, webbing, false, (u) => (u === 0 || u === 1 ? 0x48484b : 0x25272c))
  b.grid(4, 5, (u, v) => webbing(u, (5 * v) / (belt.length - 1)), true, 0x25272c)
  b.oval([-0.335, 1.013, 0.321], [0.009, 0.021, 0.02], frame, 0.65, 8, 4)
  return b
}

// Both arms share these surfaces. Their local Y axis runs down each bone.
export const upperLength = 0.269,
  foreLength = 0.231
export function armShapes() {
  const upper = new Batch(),
    fore = new Batch()
  function section(b: Batch, rings: [number, number, number][]) {
    loft(
      b,
      12,
      rings.map(([y, r, c]) => [y, r, -r, r, c]),
    )
  }
  section(upper, [
    [-0.061, 0, linen],
    [-0.05, 0.041, linen],
    [-0.023, 0.062, linen],
    [0.012, 0.07, linen],
    [0.063, 0.066, 0x9ebac7],
    [0.112, 0.062, linen],
    [0.129, 0.059, seam],
    [0.134, 0.061, linen],
    [0.156, 0.06, linen],
    [0.158, 0.052, seam],
    [0.15, 0, seam],
  ])
  section(upper, [
    [0.139, 0.046, shadow],
    [0.163, 0.046, 0xb47352],
    [0.198, 0.047, tan],
    [0.237, 0.039, tan],
    [upperLength, 0.035, 0xbd7c5a],
    [upperLength + 0.023, 0.026, shadow],
    [upperLength + 0.035, 0, shadow],
  ])
  section(fore, [
    [-0.031, 0, shadow],
    [-0.019, 0.03, 0xb47959],
    [0, 0.036, 0xbf7a58],
    [0.046, 0.044, tan],
    [0.087, 0.043, 0xd29571],
    [0.138, 0.036, tan],
    [0.197, 0.029, 0xbd7c5b],
    [foreLength, 0.026, tan],
    [foreLength + 0.016, 0.022, tan],
    [foreLength + 0.025, 0, tan],
  ])
  return [upper.build(), fore.build()]
}

// Wheel-local axes are radial, tangent (up on both sides), and towards
// the driver. Tilt and steering angle are applied to the two grips together.
export function wrist(s: number): V {
  return [0.182 * s, -0.045, 0.066]
}

export function grips() {
  const b = new Batch()
  for (const s of sides) {
    // Keep the palm over the near and outer quadrants of the leather.
    b.oval([0.184 * s, -0.006, 0.032], [0.026, 0.046, 0.021], tan, 0.76, 12, 6, ([x, y, z]) => [x, y, z - 0.38 * y])
    b.oval(wrist(s), [0.027, 0.027, 0.031], tan, 0.9, 10, 6, ([x, y, z]) => [x, y - 0.42 * (z - 0.066), z])
    for (let i = 0; i < 4; i++) {
      const y = 0.029 - i * 0.019,
        r = i === 3 ? 0.0085 : 0.0098
      // Each finger bends at the knuckle, then hooks under the rim.
      b.tube(
        (t) => {
          const a = -0.74 + (3.12 - 0.08 * i) * t
          return [s * (0.171 + 0.027 * Math.cos(a)), y - 0.005 * t, -0.026 * Math.sin(a)]
        },
        7,
        r,
        i % 2 === 0 ? 0xd69570 : tan,
        6,
      )
      b.oval([s * 0.194, y, 0.016], [0.014, r * 1.1, 0.016], tan, 1, 6, 4)
    }
    b.tube(
      (t) => [s * (0.177 - 0.032 * Math.sin(t * 1.86)), -0.019 + 0.06 * t, 0.041 - 0.031 * t],
      6,
      0.012,
      tan,
      8,
    )
    b.oval([s * 0.146, 0.041, 0.01], [0.011, 0.014, 0.012], 0xd89a74, 1, 8, 4)
  }
  return b
}
