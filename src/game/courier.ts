import { clamp, distance } from '../math.ts'
import type { Point, Pose } from '../math.ts'

export interface CourierStop extends Point {
  name: string
}

export interface CourierRound {
  id: string
  title: string
  region: string
  summary: string
  difficulty: 'Easy' | 'Sport' | 'Expert'
  start: Pose
  stops: CourierStop[]
  limit: number
}

// Targets sit on the road centre line so either lane can make a delivery.
// At a 15 m/s cruise, clean runs with full stops take about 106, 148 and 388 s.
export const rounds: CourierRound[] = [
  {
    id: 'breakfast',
    title: 'Breakfast by the sea',
    region: 'Guadalmina Baja',
    summary: 'Bring warm bread to the villas and the last basket to the beach road.',
    difficulty: 'Easy',
    limit: 195,
    start: { x: -1386.1, z: 858.82, yaw: 2.367 },
    stops: [
      { name: 'Calle 8', x: -1591.97, z: 1187.68 },
      { name: 'Calle 9', x: -1419.04, z: 1719.96 },
      { name: 'Calle 9A · Playa', x: -1514.86, z: 1987.02 },
    ],
  },
  {
    id: 'flowers',
    title: 'Old town flowers',
    region: 'San Pedro · Casco Antiguo',
    summary: 'Deliver bouquets through the one-way streets around the church square.',
    difficulty: 'Sport',
    limit: 240,
    start: { x: -19.51, z: -38.1, yaw: 0.2093 },
    stops: [
      { name: 'Calle Sevilla', x: -45.22, z: -390.32 },
      { name: 'Calle Revilla · Iglesia', x: -158.44, z: -733.65 },
      { name: 'Calle Toledo', x: -265.36, z: -526.53 },
      { name: 'Calle Palencia', x: -468.87, z: -282.75 },
    ],
  },
  {
    id: 'wedding',
    title: 'The wedding run',
    region: 'San Pedro · Guadalmina · Isdabe',
    summary: 'Take wedding favours along the paseo, past the chapel and across the Río Guadalmina.',
    difficulty: 'Expert',
    limit: 480,
    start: { x: 762.39, z: 248.5, yaw: 2.2361 },
    stops: [
      { name: 'Avenida Carlos Cano', x: 215.31, z: 675.98 },
      { name: 'Calle Lyon', x: -489.96, z: 483.85 },
      { name: 'Calle 4 · La capilla', x: -1440.32, z: 908.67 },
      { name: 'Av. de los Andaluces', x: -1956.16, z: 1500.28 },
      { name: 'Calle León', x: -1751.79, z: 2180.15 },
    ],
  },
]

export const deliveryRadius = 8
const dwell = 0.65
const epsilon = 1e-9 // Include the exact final physics tick at a deadline.

type CourierEvent = 'impact' | 'delivery' | 'finish' | 'timeout'

export class Courier {
  readonly round: CourierRound
  remaining: number
  delivered = 0
  condition = 100
  hits = 0
  streak = 0
  score = 0
  lastAward = 0
  private stopped = 0
  private clean = true

  constructor(round: CourierRound) {
    this.round = round
    this.remaining = round.limit
  }

  get target() {
    return this.round.stops[Math.min(this.delivered, this.round.stops.length - 1)]
  }
  get hold() {
    return this.stopped / dwell
  }
  get finished() {
    return this.remaining === 0 || this.delivered === this.round.stops.length
  }
  get rating() {
    if (this.delivered < this.round.stops.length) return 0
    if (this.condition < 75) return 1
    return this.condition >= 90 && this.remaining + epsilon >= this.round.limit * 0.2 ? 3 : 2
  }

  update(dt: number, car: Point & { speed: number; impact: number }): CourierEvent | undefined {
    if (this.finished || dt <= 0) return
    const elapsed = Math.min(dt, this.remaining)
    this.remaining -= elapsed
    if (this.remaining < epsilon) this.remaining = 0

    // Vehicle emits one impact pulse per hit, measured in normal speed (m/s).
    if (car.impact > 0) {
      this.hits++
      this.condition = Math.max(0, this.condition - clamp(Math.round(car.impact * 2), 6, 35))
      this.streak = 0
      this.clean = false
    }

    const parked = !car.impact && Math.abs(car.speed) < 1.6 && distance(car, this.target) <= deliveryRadius
    this.stopped = parked ? this.stopped + elapsed : 0
    if (this.stopped + epsilon >= dwell) {
      this.stopped = 0
      this.delivered++
      if (this.clean) this.streak++
      this.clean = true
      const timeBonus = Math.round((500 * this.remaining) / this.round.limit)
      this.lastAward = 500 + this.condition * 2 + Math.min(this.streak, 3) * 100 + timeBonus
      this.score += this.lastAward
      if (this.delivered === this.round.stops.length) return 'finish'
      if (this.remaining > 0) return 'delivery'
    }
    if (this.remaining === 0) return 'timeout'
    if (car.impact > 0) return 'impact'
  }
}
