import * as THREE from 'three'

// Profiles run from bottom to top in the local frame of a joint. The shared
// rings over the elbows, knees and waist blend the two adjacent bone frames.
type Ring = [y: number, depth: number, width: number, x?: number, shade?: number, z?: number]
type Shape = (p: THREE.Vector3, angle: number, row: number) => void
type Joint = number | ((y: number) => [number, number, number])
const { sin, cos, PI } = Math

export class Tailor {
  private positions: number[] = []
  private colours: number[] = []
  private triangles: number[] = []
  private joints: number[] = []
  private weights: number[] = []
  private joint: Joint = 0

  bind(joint: Joint) {
    this.joint = joint
  }

  loft(colour: number, profile: Ring[], sides = 16, shape?: Shape) {
    const start = this.positions.length / 3
    const tint = new THREE.Color(colour)
    const p = new THREE.Vector3()
    profile.forEach(([y, rx, rz, x = 0, shade = 1, z = 0], row) => {
      const [a, b, weight] = typeof this.joint === 'number' ? [this.joint, 0, 0] : this.joint(y)
      for (let i = 0; i < sides; ++i) {
        const angle = (i * 2 * PI) / sides
        p.set(x + rx * cos(angle), y, z + rz * sin(angle))
        shape?.(p, angle, row)
        this.positions.push(p.x, p.y, p.z)
        this.colours.push(tint.r * shade, tint.g * shade, tint.b * shade)
        this.joints.push(a, b, 0, 0)
        this.weights.push(1 - weight, weight, 0, 0)
        if (row) {
          const u = start + (row - 1) * sides + i
          const v = start + (row - 1) * sides + ((i + 1) % sides)
          this.triangles.push(u, u + sides, v, v, u + sides, v + sides)
        }
      }
    })
    const end = start + sides * (profile.length - 1)
    for (let j = 1; j < sides - 1; ++j) {
      this.triangles.push(start, start + j, start + j + 1, end, end + j + 1, end + j)
    }
  }

  oval(
    colour: number,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    sides = 10,
    shape?: Shape,
  ) {
    const profile: Ring[] = []
    const steps = Math.ceil(sides / 2)
    for (let i = 0; i <= steps; ++i) {
      const t = PI * (i / steps - 0.5)
      profile.push([y + ry * sin(t), rx * cos(t), rz * cos(t), x, 0.94 + 0.06 * sin(t), z])
    }
    this.loft(colour, profile, sides, shape)
  }

  cord(colour: number, radius: number, from: THREE.Vector3Tuple, to: THREE.Vector3Tuple, sides = 7) {
    const a = new THREE.Vector3(...from)
    const d = new THREE.Vector3(...to).sub(a)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())
    this.loft(
      colour,
      [
        [0, radius, radius],
        [d.length(), radius, radius],
      ],
      sides,
      (p) => {
        p.applyQuaternion(q).add(a)
      },
    )
  }

  geometry(skin = false) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3))
    if (skin) {
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.joints, 4))
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.weights, 4))
    }
    g.setIndex(this.triangles)
    g.computeVertexNormals()
    return g
  }
}

const navy = 0x102a3a,
  teal = 0x126266,
  trim = 0x8cd2c6,
  cream = 0xfcfaf1
const skin = 0xc17c54,
  tan = 0x975638,
  hair = 0x35241f,
  leather = 0x49342b
const chinos = 0xcbbda3,
  shadow = 0x998971,
  white = 0xf2f0e9

export function polo(m: Tailor, pelvis: number, chest: number) {
  m.bind(pelvis)
  m.loft(
    chinos,
    [
      [-0.101, 0.068, 0.117, -0.009, 0.66],
      [-0.059, 0.115, 0.153, -0.013, 0.89],
      [-0.012, 0.128, 0.169, -0.013],
      [0.042, 0.121, 0.166, -0.004],
      [0.083, 0.114, 0.155, 0, 0.78],
      [0.109, 0.11, 0.151],
    ],
    24,
  )
  m.loft(
    leather,
    [
      [0.071, 0.117, 0.159],
      [0.075, 0.119, 0.16],
      [0.105, 0.116, 0.154],
      [0.109, 0.113, 0.153],
    ],
    28,
  )
  for (const a of [-2.6, -1.6, -0.56, 0.56, 1.6, 2.6]) {
    m.cord(chinos, 0.008, [0.118 * cos(a), 0.065, 0.159 * sin(a)], [0.114 * cos(a), 0.116, 0.154 * sin(a)])
  }
  m.oval(0xada58e, 0.12, 0.089, 0, 0.006, 0.018, 0.032, 12)
  m.oval(leather, 0.125, 0.089, 0, 0.003, 0.012, 0.024)
  // Bias-cut cloth at the twist. Low amplitude diagonal folds break the outline.
  m.bind((y) => [pelvis, chest, THREE.MathUtils.smoothstep(y, 0.075, 0.34)])
  m.loft(
    teal,
    [
      [0.098, 0.111, 0.151, 0, 0.58],
      [0.119, 0.122, 0.16, 0, 0.87],
      [0.135, 0.131, 0.171],
      [0.151, 0.13, 0.169, -0.003, 0.88],
      [0.167, 0.134, 0.172, -0.004],
      [0.18, 0.128, 0.17],
      [0.224, 0.126, 0.169],
      [0.268, 0.13, 0.178],
      [0.319, 0.14, 0.192],
      [0.375, 0.15, 0.206, 0.003],
      [0.426, 0.147, 0.216, 0.001],
      [0.462, 0.133, 0.218, -0.005],
      [0.502, 0.107, 0.201, -0.011],
      [0.529, 0.093, 0.154, -0.012, 0.92],
      [0.536, 0.077, 0.097, -0.001, 0.66],
    ],
    32,
    (p, a, i) => {
      const crease = sin(7 * a + 14 * p.y) + 0.65 * sin(13 * a - 21 * p.y)
      const r = (i < 6 ? 0.004 : 0.0016) * crease
      p.x += r * cos(a)
      p.z += r * sin(a)
      if (i < 7) p.y += 0.01 * sin(3 * a + i * 0.36)
      if (i > 10) p.y -= 0.028 * sin(a) ** 4
    },
  )
  m.bind(chest)
  m.loft(
    skin,
    [
      [0.481, 0.075, 0.08, 0, 0.46],
      [0.542, 0.071, 0.068, 0.004, 0.68],
      [0.609, 0.062, 0.06, 0.023, 0.85],
      [0.65, 0.067, 0.06, 0.032],
    ],
    18,
  )
  m.loft(
    navy,
    [
      [0.508, 0.108, 0.114, -0.004],
      [0.519, 0.103, 0.11],
      [0.546, 0.085, 0.092],
      [0.563, 0.08, 0.084],
    ],
    24,
    (p, a) => {
      p.y -= 0.034 * Math.max(cos(a), 0) ** 2
    },
  )
  for (const side of [-1, 1]) {
    m.loft(
      0x11494e,
      [
        [0.443, 0.005, 0.002, 0.143, 1, side * 0.048],
        [0.481, 0.01, 0.034, 0.117, 1, side * 0.045],
        [0.522, 0.01, 0.027, 0.076, 1, side * 0.044],
        [0.535, 0.005, 0.013, 0.067, 1, side * 0.039],
      ],
      10,
    )
  }
  m.cord(0x155155, 0.013, [0.154, 0.373, 0], [0.132, 0.467, 0])
  for (let i = 0; i < 3; ++i) m.oval(cream, 0.165 - 0.005 * i, 0.393 + 0.026 * i, 0, 0.003, 0.005, 0.005, 8)
  m.cord(cream, 0.003, [0.129, 0.412, -0.118], [0.14, 0.422, -0.092])
  m.cord(trim, 0.003, [0.129, 0.403, -0.118], [0.14, 0.413, -0.092])
}

export function portrait(m: Tailor) {
  // Origin between the ears. Shape the jaw under the cheekbones and recess
  // the eyes below the brow and the shadow of the visor.
  m.loft(
    skin,
    [
      [-0.103, 0.022, 0.028, 0.049, 0.6],
      [-0.094, 0.053, 0.047, 0.025, 0.74],
      [-0.075, 0.069, 0.059, 0.012, 0.85],
      [-0.049, 0.079, 0.068, 0.006],
      [-0.024, 0.086, 0.073, 0.003],
      [-0.006, 0.086, 0.074, 0.001, 0.88],
      [0.012, 0.085, 0.073, 0.001, 0.62],
      [0.027, 0.092, 0.074, 0, 0.75],
      [0.063, 0.09, 0.074],
      [0.09, 0.071, 0.063],
      [0.105, 0.043, 0.044],
    ],
    24,
  )
  m.loft(
    hair,
    [
      [-0.061, 0.024, 0.049, -0.046],
      [-0.034, 0.042, 0.067, -0.05],
      [0.006, 0.056, 0.078, -0.042],
      [0.044, 0.077, 0.08, -0.019],
      [0.069, 0.082, 0.078, -0.008],
    ],
    20,
  )
  m.loft(
    0xb46a48,
    [
      [-0.039, 0.007, 0.011, 0.087, 0.65],
      [-0.031, 0.012, 0.016, 0.094],
      [-0.024, 0.014, 0.012, 0.095],
      [0.003, 0.008, 0.008, 0.088],
      [0.021, 0.005, 0.009, 0.086],
    ],
    12,
  )
  m.oval(0x784331, 0.086, -0.057, 0, 0.003, 0.0025, 0.022, 12)
  m.oval(0xac6046, 0.085, -0.062, 0, 0.004, 0.004, 0.018, 12)
  for (const s of [-1, 1]) {
    m.oval(skin, -0.011, -0.013, 0.075 * s, 0.016, 0.027, 0.011, 12)
    m.oval(tan, -0.013, -0.011, 0.084 * s, 0.009, 0.015, 0.003)
    m.oval(hair, 0.007, 0.015, 0.073 * s, 0.013, 0.029, 0.005)
    m.oval(0x142831, 0.081, 0.003, s * 0.038, 0.01, 0.022, 0.036, 16, (p) => {
      p.x -= (Math.abs(p.z) - 0.038) * 0.54
    })
    m.cord(navy, 0.004, [0.08, 0.013, s * 0.047], [-0.016, 0.009, s * 0.079])
    m.cord(trim, 0.0017, [0.05, 0.014, s * 0.068], [0.029, 0.013, s * 0.074])
  }
  m.cord(navy, 0.004, [0.094, 0.011, -0.018], [0.094, 0.011, 0.018])
  // Sewn six-panel crown, piped edge and curved bill.
  m.loft(
    cream,
    [
      [0.027, 0.099, 0.082, -0.002, 0.78],
      [0.035, 0.104, 0.085, -0.002],
      [0.06, 0.104, 0.087],
      [0.094, 0.094, 0.079],
      [0.116, 0.067, 0.06, -0.004],
      [0.128, 0.038, 0.035, -0.006],
      [0.133, 0.009, 0.009, -0.008],
    ],
    30,
    (p, a, i) => {
      if (i > 1) p.y += 0.0014 * cos(6 * a)
    },
  )
  m.oval(navy, -0.008, 0.134, 0, 0.009, 0.005, 0.009)
  for (const [y, c] of [
    [0.037, navy],
    [0.041, cream],
  ]) {
    m.oval(c, 0.113, y, 0, 0.068, 0.004, 0.083, 24, (p) => {
      p.y -= 3 * p.z * p.z + 0.08 * (p.x - 0.093)
    })
  }
  for (const s of [-1, 1]) {
    m.cord(navy, 0.003, [0.102, 0.061, s * 0.019], [0.102, 0.08, 0])
    m.oval(navy, -0.102, 0.054, s * 0.017, 0.004, 0.003, 0.009, 8)
    m.oval(0xbdbab1, -0.035, 0.093, s * 0.074, 0.003, 0.003, 0.002, 8)
  }
}

export function sleeve(m: Tailor, arm: number, forearm: number) {
  m.bind((y) => [forearm, arm, THREE.MathUtils.smoothstep(y, -0.066, 0.065)])
  m.loft(
    skin,
    [
      [-0.313, 0.009, 0.009],
      [-0.309, 0.018, 0.019],
      [-0.295, 0.026, 0.026],
      [-0.281, 0.029, 0.03],
      [-0.246, 0.031, 0.032],
      [-0.2, 0.035, 0.036],
      [-0.153, 0.043, 0.042],
      [-0.105, 0.049, 0.047],
      [-0.066, 0.048, 0.047],
      [-0.034, 0.043, 0.042],
      [0, 0.041, 0.042],
      [0.035, 0.046, 0.044],
      [0.078, 0.052, 0.049],
      [0.13, 0.057, 0.055, 0, 0.81],
      [0.19, 0.06, 0.057, 0, 0.58],
    ],
    16,
  )
  m.bind(arm)
  m.loft(
    teal,
    [
      [0.108, 0.061, 0.06, 0, 0.66],
      [0.129, 0.066, 0.064],
      [0.159, 0.069, 0.068],
      [0.181, 0.069, 0.07, 0, 0.91],
      [0.2, 0.074, 0.072],
      [0.239, 0.076, 0.077],
      [0.283, 0.08, 0.079],
      [0.314, 0.077, 0.074],
      [0.349, 0.062, 0.059],
      [0.371, 0.028, 0.031],
    ],
    20,
    (p, a) => {
      p.x += 0.0025 * cos(5 * a + 16 * p.y)
    },
  )
  m.loft(
    navy,
    [
      [0.105, 0.062, 0.061],
      [0.109, 0.064, 0.063],
      [0.128, 0.067, 0.065],
    ],
    20,
  )
  m.loft(
    trim,
    [
      [0.116, 0.066, 0.065],
      [0.12, 0.067, 0.066],
    ],
    20,
  )
}

export function trousers(m: Tailor, thigh: number, shin: number) {
  m.bind((y) => [shin, thigh, THREE.MathUtils.smoothstep(y, -0.087, 0.09)])
  m.loft(
    chinos,
    [
      [-0.412, 0.058, 0.055, 0, 0.7],
      [-0.398, 0.062, 0.057],
      [-0.386, 0.062, 0.057],
      [-0.366, 0.056, 0.055, 0, 0.85],
      [-0.348, 0.059, 0.056],
      [-0.308, 0.057, 0.055],
      [-0.235, 0.062, 0.057],
      [-0.163, 0.068, 0.062],
      [-0.104, 0.068, 0.062],
      [-0.066, 0.066, 0.062, 0, 0.9],
      [-0.045, 0.071, 0.064],
      [0, 0.068, 0.065],
      [0.038, 0.071, 0.066],
      [0.078, 0.074, 0.068],
      [0.136, 0.078, 0.074],
      [0.215, 0.088, 0.08],
      [0.294, 0.096, 0.085],
      [0.358, 0.104, 0.089],
      [0.417, 0.107, 0.088],
      [0.463, 0.089, 0.075, 0, 0.8],
    ],
    20,
    (p, a, i) => {
      if (i < 6 || (i >= 8 && i < 14)) {
        p.y += 0.011 * sin(2 * a + i * 0.55)
        p.x += 0.004 * cos(4 * a + i)
      }
      if (i > 14) p.x -= (i - 14) * 0.004
    },
  )
}

export function shoe(m: Tailor, s: number) {
  // Local origin at turf below ankle. The forefoot remains the pivot.
  const last: Shape = (p, a) => {
    p.z *= 0.89 + 0.15 * cos(a) + 0.08 * cos(2 * a)
    p.z -= s * 0.01 * Math.max(0, cos(a))
    if (p.x > 0.144) p.y += 2 * (p.x - 0.144) ** 2
  }
  m.loft(
    navy,
    [
      [0.001, 0.136, 0.055, 0.064],
      [0.009, 0.143, 0.062, 0.064],
      [0.017, 0.144, 0.063, 0.064],
    ],
    24,
    last,
  )
  for (const x of [-0.025, 0.012, 0.095, 0.128, 0.158]) {
    for (const side of [-1, 1]) {
      const z = side * (x < 0 || x > 0.15 ? 0.022 : 0.03)
      m.loft(
        0x598581,
        [
          [0, 0.009, 0.009, x, 0.8, z],
          [0.004, 0.012, 0.012, x, 1, z],
        ],
        6,
      )
    }
  }
  m.loft(
    white,
    [
      [0.014, 0.144, 0.064, 0.064, 0.82],
      [0.022, 0.145, 0.065, 0.064],
      [0.037, 0.142, 0.065, 0.064],
      [0.047, 0.136, 0.064, 0.064],
    ],
    24,
    last,
  )
  m.loft(
    cream,
    [
      [0.039, 0.138, 0.063, 0.064],
      [0.056, 0.135, 0.063, 0.064],
      [0.071, 0.121, 0.062, 0.058],
      [0.086, 0.098, 0.059, 0.036],
      [0.104, 0.078, 0.055, 0.013],
      [0.111, 0.063, 0.052, 0.002],
    ],
    24,
    last,
  )
  m.oval(navy, -0.005, 0.109, 0, 0.06, 0.012, 0.051, 16)
  m.oval(white, 0, 0.118, 0, 0.046, 0.044, 0.043, 14)
  for (const side of [-1, 1]) {
    m.cord(navy, 0.005, [0.002, 0.087, 0.046 * side], [0.056, 0.043, 0.057 * side])
    m.cord(shadow, 0.003, [0.023, 0.087, 0.047 * side], [0.074, 0.044, 0.057 * side])
  }
  for (let i = 0; i < 5; ++i) {
    const x = 0.053 + 0.013 * i,
      y = 0.105 - 0.006 * i
    m.cord(white, 0.003, [x, y, -0.024], [x + 0.004, y, 0.024])
  }
}

export function hands(m: Tailor) {
  // Both palms, the thumb pads and four individual curled fingers share
  // shaft space. The gloved lead hand sits above the bare trail hand.
  for (const s of [-1, 1]) {
    const y = -0.044 * s,
      colour = s < 0 ? white : skin
    m.oval(colour, -0.009, y, 0.018 * s, 0.033, 0.051, 0.024, 14)
    m.oval(colour, -0.024, y + 0.01, 0.015 * s, 0.028, 0.042, 0.026, 12)
    for (let i = 0; i < 4; ++i) {
      const h = y + 0.028 - i * 0.019
      m.oval(colour, 0.017, h, 0.01 * s, 0.015, 0.011, 0.021)
      m.oval(colour, 0.011, h, -0.013 * s, 0.015, 0.01, 0.012)
    }
    m.cord(colour, 0.012, [-0.021, y + 0.021, -0.006 * s], [0.001, y - 0.032, -0.022 * s], 10)
    m.oval(colour, 0.001, y - 0.031, -0.022 * s, 0.012, 0.014, 0.011)
  }
  m.oval(white, -0.026, 0.054, -0.022, 0.03, 0.026, 0.025, 12)
  m.oval(navy, -0.017, 0.049, -0.046, 0.011, 0.014, 0.003)
}
