import { clamp, distance, heading } from '../math.ts'
import type { Point } from '../math.ts'
import type { Input } from '../game/physics.ts'
import type { Streets } from '../world/town.ts'
import type { Cue } from '../sound/events.ts'
import { sampleSea } from '../world/waves.ts'
import { Flight } from './flight.ts'
import type { Station, Water } from './types.ts'

// Clear sand beside the two beach walks. The lateral throw cone leaves
// the boat on the beach and the stone groynes outside the playing area.
export function stations(streets: Streets) {
  return [-1457, -1099].map((x, i): Station => {
    const z = streets.shore(x) - 4.2
    const slope = (streets.shore(x + 8) - streets.shore(x - 8)) / 16
    return { x, z, y: streets.surface(x, z), yaw: heading(-slope, 1), name: i ? 'Calle 12' : 'Playa de Guadalmina' }
  })
}
export function nearby(sites: Station[], walker: Point) {
  return sites.find((p) => distance(p, walker) < 34)
}

type Source = symbol | 'slide' | 'button'
export class Skimming {
  readonly site: Station
  readonly water: Water
  readonly cues: Cue[]
  phase: 'ready' | 'charge' | 'cast' | 'flight' | 'result' = 'ready'
  power = 0
  yaw: number
  target = 0.8
  best = false
  throws = 0
  swing: number | null = null
  flight?: Flight
  elapsed = 0
  private previous?: boolean
  private source?: Source
  private pressed?: number
  private second = false
  private direction = 0
  private aiming?: symbol
  constructor(site: Station, streets: Streets, cues: Cue[]) {
    this.site = site
    this.yaw = site.yaw
    this.water = sampleSea(streets)
    this.cues = cues
  }
  get secondTap() {
    return this.phase === 'charge' && this.source === undefined
  }
  get canAim() {
    return this.phase === 'ready' || this.phase === 'charge'
  }
  pan(delta: number) {
    if (this.canAim) this.yaw = this.site.yaw + clamp(this.yaw + delta - this.site.yaw, -0.32, 0.32)
  }
  hold(direction: number, id: symbol) {
    if (direction || this.aiming === id) {
      this.direction = direction
      this.aiming = direction ? id : undefined
    }
  }
  private stage(phase: Skimming['phase']) {
    this.phase = phase
    this.elapsed = 0
  }
  cancelSwing(id?: Source) {
    if (this.phase !== 'charge' || (id !== undefined && this.source !== id)) return
    this.stage('ready')
    this.source = undefined
    this.power = 0
  }
  interrupt() {
    this.previous = undefined
    this.direction = 0
    this.aiming = undefined
    this.cancelSwing()
  }
  press(id: Source = 'button', at?: number) {
    if (this.phase === 'result') {
      this.flight = undefined
      this.power = 0
      this.swing = null
      this.best = false
      this.stage('ready')
      this.target = [0.8, 0.72, 0.84, 0.76, 0.88][this.throws % 5]
      return
    }
    if (this.phase === 'ready') {
      this.stage('charge')
      this.source = id
      this.pressed = at
      this.second = false
    } else if (this.phase === 'charge' && !this.source) {
      this.source = id
      this.second = true
    }
  }
  release(id: Source = 'button', at?: number) {
    if (this.phase !== 'charge' || this.source !== id) return
    this.source = undefined
    const held = at !== undefined && this.pressed !== undefined ? at - this.pressed : this.elapsed * 1000
    if (this.second || held + 1e-6 >= 240) {
      this.stage('cast')
      this.swing = -0.18
    }
  }
  step(dt: number, time: number, input: Input) {
    if (this.previous === undefined) this.previous = input.slideAt === undefined
    if (input.slide !== this.previous) {
      this.previous = input.slide
      if (input.slide) this.press('slide', input.slideAt)
      else if (input.slideCancelled) this.cancelSwing('slide')
      else this.release('slide', input.slideAt)
    }
    this.elapsed += dt
    this.pan((this.direction || input.steer) * dt * 0.57)
    if (this.phase === 'charge') {
      this.power = 1 - Math.abs(((this.elapsed / 1.08) % 2) - 1)
    }
    if (this.swing !== null) this.swing += dt
    if (this.phase === 'cast' && (this.swing ?? -1) >= 0) {
      this.flight = new Flight(this.site, this.yaw, this.power, this.target)
      this.throws++
      this.cues.push('toss')
      this.stage('flight')
    }
    if (this.phase === 'flight') {
      const f = this.flight!
      const previous = f.count
      f.advance(dt, time, this.water)
      if (f.sunk) {
        this.stage('result')
        this.cues.push('sink')
      } else if (f.count > previous) this.cues.push(previous ? 'skim' : 'plip')
    }
  }
}
