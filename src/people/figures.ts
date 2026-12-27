import { random, TAU } from '../math.ts'
import {
  arm,
  chest,
  colours,
  crank,
  cream,
  dark,
  frame,
  front,
  gold,
  hair,
  head,
  hip,
  leg,
  metal,
  Model,
  paint,
  pants,
  rear,
  shirt,
  shoe,
  skin,
  trim,
} from './mesh.ts'
import type { V } from './mesh.ts'
import type { Traveller } from './routes.ts'
import { addUmbrella } from './umbrella.ts'

export type Rainwear = 'coat' | 'umbrella'

// Summer outfits. Related pieces share a dye, other colours are independent.
export const linen = 0,
  blouse = 1,
  stripe = 2,
  straw = 3,
  singlet = 4,
  vest = 5,
  rider = 6,
  golf = 7
export function wardrobe(a: Traveller) {
  const pt = a.path.nodes[a.path.nodes.length >> 1]
  const fairway = pt.x < -1350 && pt.z > 1350 && pt.z < 2000 && !a.path.verge
  return outfit(a.mode, a.seed, fairway)
}

export function outfit(mode: Traveller['mode'], seed: number, fairway: boolean) {
  const r = random(Math.floor(seed * 1e8))
  const choose = (...colours: number[]) => colours[Math.floor(r() * colours.length)]
  const style =
    mode === 'ride'
      ? rider
      : mode === 'jog'
        ? choose(singlet, vest)
        : fairway
          ? golf
          : choose(linen, blouse, stripe, straw)
  const slim = style === blouse || style === straw || style === vest
  const scale = (slim ? 0.913 : 0.979) + 0.092 * r()
  const girth = style === rider ? 1 : 0.92 + 0.19 * r()
  const athletic = mode !== 'walk'
  const top = athletic
    ? choose(0xb94e44, 0xf4f0e7, 0x387486, 0xe49c39, 0x393f4a, 0x698e85, 0x515a7a)
    : choose(0xe9e2d2, 0xa2bfcb, 0xd6a482, 0xede7d9, 0x49677a, 0x9c5443, 0x8c9983, 0xe4c3b4, 0xeeeade)
  return {
    style,
    scale,
    girth,
    palette: colours(
      choose(0xc9885f, 0xd69c76, 0x9a5a3a, 0xb87952, 0xeaaf87, 0x71412f, 0xc78458, 0xe7b18e),
      choose(0x35261f, 0x50372a, 0x241917, 0x6a4a34, 0x302523, 0xba975f, 0x3f3028, 0x968b7f),
      top,
      athletic
        ? choose(0x242634, 0x293541, 0x292831, 0x3b3a44)
        : choose(0x42596f, 0xc2ab88, 0x39445a, 0x747967, 0x9bacae, 0xd4c5ac, 0x596a7b),
      style === straw ? 0xdaba80 : choose(0x39475b, 0x804235, 0x486866, 0x343942, 0x9a6c4d),
      choose(0x564b44, 0x31343c, 0xdad4c0, 0xeadfca, 0x474f5c),
      0xeeeade,
      0x28272b,
      0x9c9d9a,
      0xd7a967,
      choose(0x385968, 0x973d35, 0xbb995a, 0x34343c, 0x537f78),
    ),
    // Roll after the summer wardrobe so its seeded colours stay unchanged.
    umbrella: mode === 'walk' && r() >= 0.35,
  }
}

function portrait(m: Model, style: number, rain?: Rainwear) {
  const helmet = style === rider,
    hat = style === straw,
    cap = style === golf || style === stripe
  if (m.far) {
    m.form(head, skin, [
      [-0.058, 0.055, 0.077, -0.02],
      [hat ? 0.104 : 0.067, 0.083, 0.096],
    ])
    m.form(head, hat ? trim : cap || helmet ? cream : hair, [
      [hat ? 0.091 : 0.061, hat ? 0.181 : 0.089, hat ? 0.18 : 0.103],
      [cap || helmet || hat ? 0.178 : 0.161, 0.066, 0.082, style === blouse ? 0.035 : 0.009],
    ])
    return
  }
  // Jaw, chin, sockets and forehead; ears set well behind the cheek plane.
  m.form(
    head,
    skin,
    [
      [-0.061, 0.033, 0.048, -0.038, 0.76],
      [-0.043, 0.052, 0.069, -0.021, 0.86],
      [-0.019, 0.061, 0.078, -0.017, 0.94],
      [0.003, 0.07, 0.084, -0.011],
      [0.032, 0.077, 0.094, -0.003],
      [0.05, 0.076, 0.09, -0.002, 0.81],
      [0.08, 0.078, 0.096, -0.003],
      [0.125, 0.072, 0.087, 0.004],
      [0.151, 0.047, 0.066, 0.01],
    ],
    m.near ? 14 : 8,
  )
  // Keep the temples behind the cheekbones. Sweep the crown to one
  // side, with a lower, shaded hairline at the nape.
  const tied = style === blouse || style === vest
  const part = style === linen ? -0.019 : tied ? 0.012 : 0
  m.form(
    head,
    hair,
    [
      [-0.032, 0.049, 0.044, 0.051, 0.53],
      [0.013, 0.076, 0.075, 0.036, 0.78],
      [0.073, 0.085, 0.097, 0.016, 0.91],
      [0.107, 0.085, 0.107, 0.001, 0.86, 0, part * 0.25],
      [0.148, 0.073, 0.091, 0.006, 1, 0, part * 0.45],
      [0.17, 0.045, 0.059, 0.011, 1, 0, part],
      [0.177, 0.018, 0.026, 0.009, 0.94, 0, part],
    ],
    m.near ? 12 : 7,
  )
  if (tied) {
    const bun = style === blouse
    m.form(
      head,
      hair,
      [
        [bun ? 0.013 : -0.064, 0.024, 0.025, bun ? 0.121 : 0.168, 0.65, 0, -0.011],
        [bun ? 0.045 : 0.004, 0.045, 0.041, 0.144, 0.9],
        [bun ? 0.076 : 0.089, 0.053, 0.048, 0.134, 1, 0, 0.008],
        [0.106, 0.039, 0.044, 0.117, 0.83],
        [0.124, 0.021, 0.022, 0.104, 0.56],
      ],
      m.near ? 9 : 6,
    )
  }
  if (m.near && part) {
    // A lock following the part breaks up the smooth edge above the brow.
    const side = Math.sign(part)
    m.form(
      head,
      hair,
      [
        [0.063, 0.007, 0.009, -0.043, 0.66, 0, side * 0.068],
        [0.092, 0.019, 0.025, -0.059, 0.87, 0, side * 0.057],
        [0.116, 0.036, 0.035, -0.075, 1, 0, side * 0.031],
        [0.148, 0.032, 0.035, -0.06, 0.91, 0, -side * 0.003],
        [0.166, 0.019, 0.019, -0.039, 0.8, 0, -side * 0.009],
      ],
      7,
    )
  }
  if (hat) {
    m.form(head, hair, [
      [-0.184, 0.084, 0.044, 0.097, 0.72],
      [-0.031, 0.094, 0.057, 0.079],
      [0.084, 0.078, 0.061, 0.066],
    ])
    m.form(
      head,
      trim,
      [
        [0.088, 0.193, 0.191, -0.003, 0.71],
        [0.1, 0.18, 0.185],
        [0.103, 0.104, 0.124],
        [0.186, 0.084, 0.099],
      ],
      m.near ? 18 : 9,
    )
    if (m.near)
      m.form(
        head,
        dark,
        [
          [0.106, 0.106, 0.125],
          [0.126, 0.101, 0.12],
        ],
        16,
      )
  }
  if (cap || helmet) {
    m.form(head, cream, [
      [0.069, 0.095, 0.113, 0.004, 0.72],
      [0.105, 0.099, 0.12, 0.008],
      [0.165, 0.081, 0.099, 0.012],
      [0.19, 0.035, 0.05, 0.023],
    ])
    if (cap) m.oval(head, cream, [0, 0.083, -0.117], 0.092, 0.008, 0.072, 10)
    if (helmet && m.near)
      for (const i of [-1, 1]) {
        m.oval(head, dark, [i * 0.04, 0.176, 0.01], 0.011, 0.01, 0.066)
        m.oval(head, dark, [i * 0.077, 0.143, 0.02], 0.011, 0.012, 0.072)
        m.tube(head, dark, [i * 0.089, 0.083, -0.005], [i * 0.064, -0.037, -0.015], 0.005)
        m.tube(head, dark, [i * 0.064, -0.037, -0.015], [0, -0.066, -0.022], 0.005)
      }
  }
  const shades = !rain && style !== linen && style !== vest
  if (!m.near) {
    if (shades)
      for (const i of [-1, 1])
        m.form(
          head,
          dark,
          [
            [0.031, 0.022, 0.008, -0.089, 1, 0, i * 0.034],
            [0.062, 0.032, 0.011, -0.09, 1, 0, i * 0.034],
          ],
          5,
        )
    return
  }
  m.form(
    head,
    skin,
    [
      [0.004, 0.014, 0.012, -0.096, 0.69],
      [0.014, 0.012, 0.021, -0.101],
      [0.06, 0.008, 0.008, -0.092],
    ],
    8,
  )
  // Curve the mouth and lids around the cheekbones.
  // Use the skin colour in shadow to avoid white dots at walking distance.
  for (const i of [-1, 1]) {
    m.tube(head, skin, [0, -0.018, -0.096], [i * 0.021, -0.015, -0.091], 0.0033, 0.0014, 5, 0.39)
    m.oval(head, skin, [i * 0.076, 0.023, -0.002], 0.012, 0.022, 0.014, 6, 0.8)
    if (shades) {
      m.oval(head, dark, [i * 0.036, 0.048, -0.092], 0.032, 0.02, 0.009, 8)
      m.tube(head, dark, [i * 0.065, 0.053, -0.09], [i * 0.084, 0.044, 0.014], 0.0034)
      m.tube(head, dark, [0, 0.053, -0.104], [i * 0.035, 0.052, -0.1], 0.003)
    } else {
      m.tube(head, hair, [i * 0.015, 0.064, -0.094], [i * 0.047, 0.067, -0.077], 0.0043, 0.0025, 5, 0.55)
      m.tube(head, skin, [i * 0.017, 0.046, -0.091], [i * 0.046, 0.047, -0.077], 0.0038, 0.003, 5, 0.32)
      m.tube(head, dark, [i * 0.028, 0.046, -0.087], [i * 0.035, 0.047, -0.084], 0.004, 0.0038, 5)
    }
    if (style === blouse || style === straw) m.oval(head, gold, [i * 0.08, 0.002, -0.001], 0.004, 0.006, 0.004, 6)
  }
}

function clothing(m: Model, style: number, rain?: Rainwear) {
  const slim = style === blouse || style === straw || style === vest
  const sport = style >= singlet && style <= rider
  const sleeve = style !== straw && style !== vest && style !== singlet
  const waist = slim ? 0.133 : sport ? 0.151 : 0.17
  const shoulder = slim ? 0.161 : 0.188
  const hem = sport ? 0.067 : style === golf ? 0.092 : 0.047
  m.form(
    hip,
    pants,
    m.far
      ? [
          [-0.07, 0.164, 0.111],
          [0.106, 0.146, 0.094],
        ]
      : [
          [-0.084, 0.134, 0.091, 0.018, 0.7],
          [-0.044, 0.173, 0.119, 0.014, 0.92],
          [0.025, 0.17, 0.108, 0.005],
          [0.12, waist, 0.098],
        ],
  )
  if (m.far) {
    m.form(chest, shirt, [
      [hem, 0.18, 0.132, 0, 1, -1],
      [0.455, shoulder, 0.111],
      [0.554, 0.105, 0.085],
    ])
  } else {
    // Build the folds into the shirt itself. Let the back hang lower,
    // gather the sides above the hips and keep the shoulder seam smooth.
    const sides = m.near ? 14 : 8
    const loose = style === linen || style === blouse || !!rain
    const flare = loose ? 0.192 : 0.179
    let previous = -1
    function section(y: number, w: number, d: number, z: number, shade: number, fold = 0, blend = 0) {
      let first = 0
      for (let i = 0; i < sides; i++) {
        const a = (i * TAU) / sides
        const back = Math.cos(a)
        const gather = Math.sin(5 * a + style + 6 * y) * fold
        const drop = fold * (0.011 * back + 0.007 * Math.cos(2 * a + 9 * y))
        const id = m.vertex(
          [(w + gather * 0.008) * Math.sin(a), y - drop, z + (d + gather * 0.007) * back],
          chest,
          shirt,
          shade + gather * 0.093,
          blend,
        )
        if (!i) first = id
        if (previous >= 0) {
          const next = (i + 1) % sides
          m.quad(previous + i, previous + next, first + next, id)
        }
      }
      previous = first
    }
    section(hem, flare - 0.014, 0.114, 0.003, 0.62, 0.9, -1)
    section(hem + 0.011, flare, 0.13, 0.004, 0.97, 1, -0.94)
    if (m.near) section(hem + 0.042, flare - 0.009, 0.124, 0.004, 1, 0.74, -0.58)
    section(0.157, waist + (loose ? 0.013 : 0), 0.112, 0.001, 0.89, 0.73, -0.19)
    section(0.203, waist + (loose ? 0.01 : 0), 0.111, 0.005, 1, 0.6)
    section(0.24, waist - 0.003, 0.103, 0.006, 0.94, loose ? 0.47 : 0)
    section(0.37, shoulder, 0.128, slim ? -0.014 : 0, 1)
    section(0.43, shoulder, 0.119, -0.006, 1)
    section(0.506, shoulder + 0.013, 0.097, 0.002, 1)
    section(0.536, shoulder - 0.003, 0.085, 0.003, 0.93)
    section(0.568, 0.059, 0.058, 0.001, 0.65)
  }
  m.form(
    chest,
    skin,
    [
      [0.53, 0.07, 0.067, 0, 0.69],
      [0.66, 0.061, 0.063, 0, 0.86],
    ],
    m.near ? 9 : 5,
  )
  if (m.near) {
    if (style === stripe || style === rider) {
      const bands = style === stripe ? [0.29, 0.322, 0.354, 0.386] : [0.31]
      for (const y of bands) {
        const t = (y - 0.24) / 0.13
        const w = 0.168 + 0.024 * t,
          d = 0.107 + 0.025 * t
        m.form(
          chest,
          trim,
          [
            [y, w, d, 0.006 * (1 - t)],
            [y + (style === stripe ? 0.012 : 0.048), w + 0.004, d + 0.004, 0.002],
          ],
          14,
        )
      }
    }
    if (style === linen || style === golf) {
      for (const i of [-1, 1])
        m.tube(chest, shirt, [i * 0.062, 0.557, -0.04], [i * 0.047, 0.484, -0.104], 0.027, 0.004, 7, 0.89)
      for (const y of [0.414, 0.445, 0.476])
        m.oval(chest, cream, [0, y, -0.135 + (y - 0.414) * 0.27], 0.004, 0.004, 0.003, 6)
    }
    if (style === blouse) {
      const strap: V[] = [
        [-0.15, 0.063, 0.089],
        [-0.079, 0.17, 0.104],
        [0, 0.285, 0.119],
        [0.064, 0.398, 0.111],
        [0.11, 0.487, 0.082],
        [0.133, 0.542, 0.047],
        [0.133, 0.542, -0.048],
        [0.079, 0.46, -0.108],
        [0.023, 0.37, -0.146],
        [-0.043, 0.239, -0.094],
        [-0.117, 0.12, -0.094],
        [-0.151, 0.063, -0.108],
      ]
      for (let i = 1; i < strap.length; i++) m.tube(chest, trim, strap[i - 1], strap[i], 0.012)
      m.form(hip, trim, [
        [-0.067, 0.068, 0.036, -0.106, 0.64, 0, -0.154],
        [-0.049, 0.084, 0.046, -0.106, 0.88, 0, -0.154],
        [0.034, 0.081, 0.045, -0.109, 0.74, 0, -0.154],
        [0.045, 0.083, 0.051, -0.11, 1, 0, -0.154],
        [0.087, 0.074, 0.034, -0.102, 0.97, 0, -0.154],
      ])
      m.oval(hip, gold, [-0.154, 0.039, -0.16], 0.012, 0.007, 0.005)
    }
    if (style === golf)
      m.form(
        hip,
        trim,
        [
          [0.065, 0.169, 0.112],
          [0.097, 0.167, 0.109],
        ],
        12,
      )
  }
  for (let i = 0; i < 2; i++) {
    const b = arm + 2 * i,
      outer = i ? 1 : -1
    const r = (slim ? 0.049 : 0.058) + (rain ? 0.011 : 0)
    // End the arm inside the sleeve instead of drawing a second shoulder.
    const shoulderRings: V[] =
      sleeve && !rain
        ? []
        : [
            [-0.074, r, r + 0.006],
            [0.018, r, r + 0.002],
            [0.048, 0.031, 0.032],
          ]
    m.form(
      b,
      rain ? shirt : skin,
      m.far
        ? [
            [-0.335, 0.042, 0.046],
            [0.03, r, r],
          ]
        : [
            [-0.312, 0.045, 0.045, 0.005, 0.95, 0.5],
            [-0.267, 0.045, 0.047, 0, 1, 0.16],
            [-0.174, r, r],
            ...shoulderRings,
          ],
      m.near ? 8 : m.far ? 4 : 6,
      0.312,
    )
    if (sleeve && !rain)
      m.form(
        b,
        shirt,
        m.far
          ? [
              [-0.17, r + 0.01, r + 0.01],
              [0.036, r, r],
            ]
          : [
              [-0.18, r + 0.008, r + 0.011, 0, 0.69],
              [-0.169, r + 0.014, r + 0.017],
              [-0.136, r + 0.009, r + 0.011, 0.004, 0.87],
              [-0.057, r + 0.018, r + 0.02],
              [0.029, r + 0.004, r + 0.011],
              [0.056, 0.032, 0.038],
            ],
      )
    const f = b + 1
    m.form(
      f,
      rain ? shirt : skin,
      m.far
        ? [
            [-0.362, 0.026, 0.03],
            [0.01, 0.042, 0.044],
          ]
        : [
            [-0.263, rain ? 0.036 : 0.027, rain ? 0.037 : 0.03, 0, 0.9],
            [-0.21, rain ? 0.039 : 0.028, rain ? 0.041 : 0.031],
            [-0.116, 0.039, 0.046],
            [-0.065, 0.044, 0.049, 0, 1, -0.07],
            [0, 0.045, 0.045, 0.005, 0.95, -0.5],
          ],
      m.near ? 8 : m.far ? 4 : 6,
      -0.312,
    )
    if (!m.far) {
      m.form(
        f,
        skin,
        sport || (rain === 'umbrella' && i === 1)
          ? [
              [-0.354, 0.024, 0.028, -0.014, 0.77],
              [-0.328, 0.039, 0.045, -0.006],
              [-0.303, 0.037, 0.044],
              [-0.249, 0.026, 0.031],
            ]
          : [
              [-0.396, 0.012, 0.024, -0.013, 0.77],
              [-0.358, 0.021, 0.038, -0.006],
              [-0.31, 0.03, 0.044],
              [-0.253, 0.025, 0.03],
            ],
        m.near ? 8 : 5,
      )
      if (m.near) {
        m.tube(f, skin, [-0.014 * outer, -0.281, -0.018], [-0.021 * outer, -0.337, -0.051], 0.017, 0.011, 6)
        if (i === 0) {
          m.form(f, dark, [
            [-0.258, 0.031, 0.035],
            [-0.235, 0.032, 0.035],
          ])
          m.oval(f, metal, [-0.032, -0.247, 0], 0.006, 0.017, 0.017)
        }
      }
    }
  }
}

function legs(m: Model, style: number, rain?: Rainwear) {
  const cropped = style === blouse && !rain
  const relaxed = style === linen || (style === blouse && rain)
  const trainer = style === singlet || style === vest || style === stripe
  const low = cropped || style === straw
  const trousers = style === linen || style === blouse || style === vest
  const shorts = style === straw || style === singlet ? -0.202 : style === rider ? -0.315 : -0.377
  for (let i = 0; i < 2; i++) {
    const b = leg + 3 * i,
      shin = b + 1,
      foot = b + 2
    const sides = m.near ? 10 : m.far ? 5 : 6
    const end = trousers ? 0.008 : shorts + 0.018
    m.form(
      b,
      trousers ? pants : skin,
      m.far
        ? [
            [-0.46, 0.057, 0.058],
            [end, 0.073, 0.084],
          ]
        : trousers
          ? [
              [-0.438, 0.057, 0.065, -0.009, 0.93, 0.5],
              [-0.389, 0.063, 0.065, -0.005, 0.96, 0.15],
              [-0.281, 0.077, 0.083],
              [-0.175, 0.086, 0.102, -0.003],
              [-0.061, 0.088, 0.109, 0.004],
              [end, 0.077, 0.091, 0.006, 0.7],
            ]
          : [
              [-0.438, 0.057, 0.065, -0.009, 0.93, 0.5],
              [-0.389, 0.063, 0.065, -0.005, 0.96, 0.15],
              [end, 0.079, 0.087, -0.003, 0.72],
            ],
      sides,
      0.438,
    )
    if (!trousers)
      m.form(
        b,
        pants,
        m.far
          ? [
              [shorts, 0.085, 0.092],
              [0.025, 0.084, 0.105],
            ]
          : [
              [shorts, 0.084, 0.094, -0.006, 0.75],
              [shorts + 0.012, 0.086, 0.097, -0.006],
              [shorts * 0.54, 0.09, 0.111],
              [-0.044, 0.087, 0.114, 0.005],
              [0.012, 0.077, 0.091, 0.006],
            ],
      )
    // A rolled crop, a loose break over the instep, or a fitted running leg.
    const bottom = relaxed ? 0.061 : cropped ? 0.055 : 0.034
    const cuff = cropped ? -0.315 : low ? -0.443 : -0.43
    m.form(
      shin,
      trousers ? pants : skin,
      m.far
        ? [
            [cuff, bottom, trousers ? bottom : 0.042],
            [0.018, 0.061, 0.062],
          ]
        : [
            [cuff, bottom, relaxed ? 0.064 : cropped ? 0.057 : 0.046, 0, 0.72],
            [cuff + 0.014, bottom + 0.004, trousers ? bottom + 0.007 : 0.045, 0.002],
            [cropped ? -0.286 : -0.376, bottom, relaxed ? 0.055 : cropped ? 0.053 : 0.043, 0.006, 0.89],
            [cropped ? -0.253 : -0.294, bottom + 0.004, relaxed || cropped ? 0.061 : 0.046, 0.009],
            [-0.177, relaxed ? 0.069 : 0.057, 0.067, 0.014],
            [-0.106, relaxed ? 0.066 : 0.059, 0.064, 0.01],
            [-0.046, 0.054, 0.055, 0, 0.95, -0.15],
            [0, 0.057, 0.065, -0.009, 0.93, -0.5],
          ],
      sides,
      -0.438,
    )
    if (cropped)
      m.form(
        shin,
        skin,
        [
          [-0.44, 0.033, 0.043],
          [-0.308, 0.041, 0.048, 0.006, 0.73],
        ],
        m.near ? 8 : 5,
      )
    if (m.near && (style === rider || style === golf || style === singlet)) {
      m.form(shin, cream, [
        [-0.405, 0.04, 0.047],
        [-0.301, 0.043, 0.048, 0.009],
      ])
    }
    m.form(
      foot,
      shoe,
      m.far
        ? [
            [-0.08, 0.056, 0.128, -0.063],
            [0.01, 0.047, 0.086, -0.024],
          ]
        : [
            [m.near ? -0.069 : -0.081, 0.05, 0.128, -0.061, 0.62],
            [-0.049, 0.056, 0.136, -0.061],
            [low ? -0.039 : -0.032, 0.055, 0.129, -0.062, 1, 0, i ? 0.004 : -0.004],
            [low ? -0.018 : -0.009, 0.051, low ? 0.079 : 0.095, low ? -0.014 : -0.029],
            [low ? -0.006 : trainer ? 0.03 : 0.019, 0.044, 0.052, 0.01, 0.82],
          ],
    )
    if (m.near) {
      m.form(
        foot,
        low ? dark : cream,
        [
          [-0.081, 0.054, 0.136, -0.062, 0.68],
          [trainer ? -0.054 : low ? -0.066 : -0.061, 0.057, 0.139, -0.062],
        ],
        12,
      )
      if (low) {
        m.tube(foot, shoe, [-0.041, -0.029, -0.113], [0.041, -0.029, -0.113], 0.009, 0.009, 5, 0.76)
      } else {
        for (let j = 0; j < 3; j++) {
          const y = (trainer ? 0.01 : 0.005) - j * 0.0085,
            z = -0.077 - j * 0.019
          m.tube(foot, cream, [-0.021, y, z], [0.021, y, z], 0.003, 0.003, 4)
        }
        if (trainer) m.tube(foot, trim, [0, -0.052, 0.07], [0, 0.024, 0.06], 0.012, 0.008)
      }
    }
  }
}

function wheel(m: Model, bone: number) {
  const n = m.near ? 26 : m.far ? 11 : 16
  function tyre(radius: number, width: number, tint: number, sides: number) {
    const ids: number[] = []
    for (let i = 0; i < n; i++)
      for (let j = 0; j < sides; j++) {
        const a = (TAU * i) / n,
          b = (TAU * j) / sides,
          r = radius + width * Math.cos(b)
        ids.push(m.vertex([width * Math.sin(b), r * Math.cos(a), r * Math.sin(a)], bone, tint))
      }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < sides; j++) {
        const p = i * sides,
          q = ((i + 1) % n) * sides,
          k = (j + 1) % sides
        m.quad(ids[p + j], ids[q + j], ids[q + k], ids[p + k])
      }
  }
  tyre(0.322, 0.021, dark, m.near ? 7 : 4)
  if (m.near) {
    tyre(0.299, 0.008, metal, 4)
    m.tube(bone, metal, [-0.063, 0, 0], [0.063, 0, 0], 0.023)
    for (let i = 0; i < 16; i++) {
      const a = (TAU * i) / 16
      m.tube(
        bone,
        metal,
        [i % 2 ? -0.033 : 0.033, 0, 0],
        [0, 0.3 * Math.cos(a), 0.3 * Math.sin(a)],
        0.0018,
        0.0016,
        3,
      )
    }
  }
}

function bicycle(m: Model) {
  wheel(m, front)
  wheel(m, rear)
  const bottom: V = [0, 0.296, -0.03],
    seat: V = [0, 0.81, 0.123],
    fork: V = [0, 0.785, -0.402]
  const tube = (a: V, b: V, r: number, tint = paint) => m.tube(frame, tint, a, b, r, r, m.near ? 8 : 4)
  tube(bottom, seat, 0.025)
  tube(seat, fork, 0.022)
  tube(bottom, [0, 0.67, -0.43], 0.03)
  tube([0, 0.66, -0.44], [0, 0.956, -0.361], 0.022)
  tube([0, 0.956, -0.361], [0, 1.034, -0.449], 0.014, dark)
  tube([-0.29, 1.034, -0.449], [0.29, 1.034, -0.449], 0.013, dark)
  tube(seat, [0, 0.926, 0.158], 0.016, metal)
  m.oval(frame, dark, [0, 0.919, 0.119], 0.078, 0.024, 0.126, m.near ? 10 : 5)
  for (const d of [-1, 1]) {
    const axle: V = [d * 0.056, 0.343, 0.528]
    tube(bottom, axle, 0.013)
    tube(axle, seat, 0.013)
    tube([0, 0.678, -0.437], [d * 0.054, 0.343, -0.528], 0.018)
    tube([d * 0.174, 1.034, -0.449], [d * 0.297, 1.034, -0.449], 0.021, dark)
    if (!m.far) {
      m.tube(crank, metal, [d * 0.064, 0, 0], [d * 0.082, d * 0.165, 0], 0.012)
      m.tube(crank, dark, [d * 0.08, d * 0.165, 0], [d * 0.146, d * 0.165, 0], 0.017)
    }
  }
  if (m.near) {
    m.tube(crank, dark, [0.045, 0, 0], [0.058, 0, 0], 0.094, 0.094, 20)
    tube([0.057, 0.39, -0.03], [0.057, 0.39, 0.528], 0.005, dark)
    tube([0.057, 0.202, -0.03], [0.057, 0.301, 0.528], 0.005, dark)
    tube([0.051, 0.343, 0.528], [0.067, 0.343, 0.528], 0.047, metal)
    tube([0, 0.442, -0.067], [0, 0.65, -0.008], 0.037, cream)
    tube([0, 0.646, -0.009], [0, 0.674, -0.002], 0.023, dark)
    for (const d of [-1, 1]) {
      tube([d * 0.18, 1.034, -0.449], [d * 0.26, 1.023, -0.516], 0.007, metal)
      tube([d * 0.133, 1.036, -0.449], [d * 0.078, 0.922, -0.492], 0.004, dark)
      tube([d * 0.078, 0.922, -0.492], [0, 0.721, -0.428], 0.004, dark)
    }
  }
}

// Canvas daypack on the striped shirt. Keep it in the torso batch, with
// the pocket, shoulder webbing and zipper pull only in the close model.
function daypack(m: Model) {
  m.form(
    chest,
    paint,
    [
      [0.134, 0.108, 0.057, 0.161, 0.77],
      [0.181, 0.143, 0.083, 0.17],
      [0.412, 0.134, 0.081, 0.177],
      [0.496, 0.104, 0.063, 0.148],
      [0.517, 0.068, 0.044, 0.138],
    ],
    m.near ? 10 : 6,
  )
  if (!m.near) return
  m.form(chest, trim, [
    [0.17, 0.09, 0.026, 0.225, 0.75],
    [0.193, 0.11, 0.041, 0.236],
    [0.288, 0.105, 0.037, 0.235],
    [0.296, 0.09, 0.034, 0.231],
  ])
  m.tube(chest, metal, [0.048, 0.288, 0.27], [0.045, 0.258, 0.279], 0.004, 0.006)
  for (const side of [-1, 1]) {
    const strap: V[] = [
      [0.09, 0.443, 0.149],
      [0.121, 0.547, 0.061],
      [0.124, 0.542, -0.054],
      [0.126, 0.45, -0.102],
      [0.13, 0.374, -0.105],
      [0.16, 0.255, -0.058],
      [0.17, 0.203, 0.031],
      [0.104, 0.181, 0.164],
    ]
    for (const point of strap) point[0] *= side
    for (let i = 1; i < strap.length; i++) m.tube(chest, paint, strap[i - 1], strap[i], 0.016)
  }
}

function golfBag(m: Model) {
  // A small carry bag, slung behind the shoulders along the Guadalmina paths.
  m.tube(chest, trim, [-0.205, 0.04, 0.188], [0.19, 0.642, 0.178], 0.094, 0.104, m.near ? 12 : 6)
  m.tube(chest, cream, [0.172, 0.614, 0.178], [0.195, 0.65, 0.178], 0.106, 0.106)
  if (m.far) return
  m.tube(chest, trim, [0.121, 0.55, 0.157], [0.132, 0.54, -0.051], 0.016)
  m.tube(chest, trim, [0.132, 0.54, -0.051], [0.101, 0.385, -0.112], 0.016)
  m.tube(chest, trim, [0.101, 0.385, -0.112], [0.121, 0.256, -0.073], 0.016)
  m.tube(chest, trim, [0.121, 0.256, -0.073], [0.17, 0.196, 0.009], 0.016)
  m.tube(chest, trim, [0.17, 0.196, 0.009], [0.109, 0.207, 0.187], 0.016)
  for (let i = 0; i < 5; i++) {
    const top: V = [0.239 + 0.042 * (i % 3), 0.753 + 0.037 * i, 0.119 + 0.03 * i]
    m.tube(chest, metal, [0.159 + 0.015 * i, 0.59, 0.129 + 0.025 * i], top, 0.006)
    m.tube(chest, i === 4 ? dark : metal, top, [top[0] + 0.047, top[1] - 0.018, top[2]], 0.012, 0.024)
  }
}
export function figure(style: number, level: number, rain?: Rainwear) {
  const m = new Model(level)
  clothing(m, style, rain)
  legs(m, style, rain)
  portrait(m, style, rain)
  if (style === rider) bicycle(m)
  if (style === golf) golfBag(m)
  if (style === stripe) daypack(m)
  if (rain === 'umbrella') addUmbrella(m)
  return m.finish()
}
