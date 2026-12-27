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
    const inclination = 1.52 - Math.pow(age, 1.13) * (fan ? 2.49 : 1.56) + (rand() - 0.5) * 0.37
    const sin = Math.sin(inclination),
      cos = Math.cos(inclination)
    const curl = 0.44 + 1.08 * age ** 0.8 + rand() * 0.23
    const length = 2.95 + 1.54 * Math.sin(age * 2.2) + (rand() - 0.5) * 0.54
    const width = (fan ? 0.78 : 0.615) + rand() * 0.17
    const sweep = (rand() - 0.5) * 1.05,
      roll = (rand() - 0.5) * 0.54
    const stem = 0.94 + rand() * 0.64
    const brightness = 0.85 + rand() * 0.33 - age ** 4 * 0.18
    const point = (t: number, s: number): V => {
      let radial, y, lateral
      if (fan) {
        // A stiff, narrow petiole opens out into a pleated, almost circular
        // fan. The free ends of the outer folds hang below its central rib.
        const angle = s * 1.35
        const axis = stem + t * length * 0.37 * Math.cos(angle)
        const folds = (0.064 * Math.cos(4 * Math.PI * s) - 0.26 * s * s) * t
        radial = axis * cos - folds * sin
        y = axis * sin + folds * cos - (0.43 + 0.28 * age) * t ** 3 + roll * s * t
        lateral = Math.sin(angle) * width * 1.84 * t + sweep * t * t * 0.35
      } else {
        // Integrate the tangent of a bending rachis. Older fronds curl back
        // underneath the crown instead of lying in horizontal starbursts.
        const a = inclination - curl * t
        radial = (length / curl) * (sin - Math.sin(a))
        y = (length / curl) * (Math.cos(a) - cos)
        const scale = width * (0.74 + 0.26 * Math.sin(t * Math.PI))
        const fold = scale * (roll * s * (2 * t - 1) - Math.abs(s) * (0.18 + 0.23 * t))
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
