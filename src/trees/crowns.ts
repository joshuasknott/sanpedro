import { random } from '../math.ts'
import type { V } from '../world/batch.ts'

export const species = [
  'date',
  'fan',
  'pine',
  'gum',
  'carob',
  'orange',
  'oleander',
  'bougainvillea',
  'hedge',
] as const
export type Species = (typeof species)[number]
export type Palm = 'date' | 'fan'
export const palms = {
  date: { height: 7.45, lean: 0.31, radius: 0.39, spread: 4.95, count: 42 },
  fan: { height: 10.1, lean: 0.46, radius: 0.255, spread: 3.5, count: 35 },
}

export interface Frond {
  age: number
  brightness: number
  // Arc length along the rachis and signed distance from its midrib.
  point: (t: number, across: number) => V
}

/** The same crown is sampled for the folded blades, simpler middle tier and
 * the distant side and overhead silhouettes. All coordinates are in metres. */
function crown(kind: Palm) {
  const fan = kind === 'fan'
  const { count } = palms[kind]
  const rand = random(fan ? 2048 : 781)
  const result: Frond[] = []
  for (let i = 0; i < count; i++) {
    const age = (i + rand() * 0.6) / count
    const yaw = 2.399963 * i + (rand() - 0.5) * 0.43
    const dx = Math.cos(yaw),
      dz = Math.sin(yaw)
    const inclination = (fan ? 1.43 - age * 2.26 : 1.52 - age ** 1.13 * 1.56) + (rand() - 0.5) * (fan ? 0.55 : 0.37)
    const sin = Math.sin(inclination),
      cos = Math.cos(inclination)
    const curl = 0.4 + 1.03 * age ** 0.8 + rand() * 0.39
    const length = 2.9 + 1.54 * Math.sin(age * 2.2) + (rand() - 0.5) * 0.54
    const width = (fan ? 0.72 : 0.59) + rand() * 0.21
    const sweep = (rand() - 0.5) * 1.34,
      roll = (rand() - 0.5) * 0.78
    const stem = 0.99 + rand() * 0.39 + 0.12 * age
    const brightness = (fan ? 1.03 : 0.93) + rand() * 0.32 - age ** 4 * 0.23
    const point = (t: number, s: number): V => {
      let radial, y, lateral
      if (fan) {
        // A stiff, narrow petiole opens out into a pleated, almost circular
        // fan. The free ends of the outer folds hang below its central rib.
        // Younger fans are still tightly gathered around the spear. On
        // old fronds the gaps between the longer stalks show through.
        const angle = s * (0.88 + 0.47 * age + 0.12 * Math.sin(yaw))
        const axis = stem + t * length * 0.306 * Math.cos(angle)
        const folds = (0.051 * Math.cos(4 * Math.PI * s + yaw) - 0.25 * s * s) * t
        radial = axis * cos - folds * sin
        y =
          axis * sin +
          folds * cos -
          (0.36 + 0.51 * age + 0.21 * s * s + 0.14 * Math.sin(5 * s + yaw)) * t ** 3 +
          roll * s * t
        lateral = Math.sin(angle) * width * 1.28 * t * (1 - 0.13 * t ** 4) + sweep * t * t * 0.35
      } else {
        // Integrate the tangent of a bending rachis. Older fronds curl back
        // underneath the crown instead of lying in horizontal starbursts.
        const a = inclination - curl * t
        radial = (length / curl) * (sin - Math.sin(a))
        y = (length / curl) * (Math.cos(a) - cos)
        const scale = width * (0.74 + 0.26 * Math.sin(t * Math.PI))
        const fold = scale * (roll * s * (2 * t - 1) - Math.abs(s) * (0.21 + 0.35 * t))
        y += fold * Math.cos(a)
        radial -= fold * Math.sin(a)
        lateral = scale * s + sweep * t * t
      }
      return [dx * radial - dz * lateral, y + (0.5 - age) * 0.56, dz * radial + dx * lateral]
    }
    result.push({ age, brightness, point })
  }
  return result
}

export const crowns = { date: crown('date'), fan: crown('fan') }

// Radius, half-height and top of the central bough in crown coordinates.
// The same proportions place the sprays on the distant silhouette.
export const leaders = {
  pine: [0.71, 0.69, 1],
  gum: [0.55, 0.61, 0.8],
  carob: [0.7, 0.69, 1],
  orange: [0.7, 0.69, 1],
} as const
export type Broadleaf = keyof typeof leaders

// Fork locations as fractions of the original envelope. Pine boughs run
// out into shelves, gum has a high leader with hanging side sprays, and
// the low garden trees carry their weight closer to the trunk.
export const limbs = {
  // azimuth, reach, rise, half width, half height
  pine: [
    [0.04, 0.62, -0.19, 0.48, 0.46],
    [2.24, 0.67, 0.24, 0.53, 0.53],
    [4.05, 0.61, -0.17, 0.55, 0.5],
    [5.29, 0.46, 0.28, 0.5, 0.47],
  ],
  gum: [
    [0.07, 0.63, -0.16, 0.43, 0.4],
    [2.6, 0.6, 0.12, 0.45, 0.48],
    [4.3, 0.72, -0.17, 0.48, 0.43],
    [1.24, 0.52, -0.04, 0.37, 0.48],
  ],
  carob: [
    [0.55, 0.6, -0.22, 0.51, 0.57],
    [2.2, 0.49, 0.16, 0.54, 0.6],
    [3.76, 0.6, -0.13, 0.48, 0.6],
    [5.39, 0.45, 0.02, 0.58, 0.69],
  ],
  orange: [
    [0.15, 0.48, -0.17, 0.56, 0.6],
    [1.66, 0.43, 0.07, 0.55, 0.68],
    [3.18, 0.47, -0.05, 0.55, 0.67],
    [4.94, 0.47, -0.1, 0.58, 0.6],
  ],
}
