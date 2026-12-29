import { clamp, distance, mix, turn } from '../math.ts'
import type { Pose } from '../math.ts'
import type { Race } from './events.ts'
import type { FinishReplay } from './replay.ts'
import type { Duel } from './duel.ts'
import type { Pace } from './pace.ts'
import type { Journal } from './save.ts'
import type { Route } from './route.ts'
import { medal } from './events.ts'
import { challengePace, type Challenge } from './challenge.ts'

const sampleHz = 10
type RivalPose = Pose & { speed: number; steer: number; braking: boolean }

export class Trial {
  readonly event: Race
  challenge?: Challenge
  readonly route: Route
  duel?: Duel
  replay?: FinishReplay
  victory = false
  private rival: number[] = []
  private pace?: Pace
  private ratio = 1
  private reference?: number[]
  rivalName = ''
  readonly splits: number[] = []
  readonly trace: number[] = []
  time = -3
  progress = 0
  index = 0
  gap = 0
  deviation = 0
  hits = 0
  finished = false
  best = false
  medal = 0
  starsEarned = 0
  perfect = true
  constructor(event: Race, save: Journal, pace?: Pace, challenge?: Challenge) {
    if (challenge?.id === event.id) this.challenge = challenge
    this.event = event
    this.route = event.route
    this.pace = pace
    this.chooseRival(save)
  }

  chooseRival(save: Journal) {
    const mode = save.options.rival,
      id = this.event.id
    this.rival = !this.duel && mode === 'Auto' ? save.loadGhost(id) : []
    this.gap = 0
    this.reference = undefined
    this.rivalName = ''
    if (this.duel) return
    if (this.challenge) {
      this.rival = []
      this.reference = this.challenge.splits
      this.rivalName = 'Challenge'
      return
    }
    if (mode === 'Solo') return
    if (this.rival.length) {
      this.reference = save.records[id]?.splits
      this.rivalName = 'Personal best'
    } else if (this.pace) {
      this.rivalName = mode === 'Auto' ? 'Silver' : mode
      const medalTime = this.event.targets[this.rivalName === 'Gold' ? 0 : this.rivalName === 'Silver' ? 1 : 2]
      this.ratio = this.pace.time / medalTime
      this.reference = this.pace.splits.map((t) => t / this.ratio)
    }
  }

  get next() {
    return this.event.gates[this.index] ?? this.route.length
  }
  get last() {
    return this.event.gates[this.index - 1] ?? 0
  }

  update(dt: number, car: Pose, save: Journal) {
    if (this.finished) return
    const before = this.time
    this.time += dt
    if (this.time < 0) return Math.ceil(before) === Math.ceil(this.time) ? undefined : 'tick'
    if (!this.duel && this.trace.length <= this.time * sampleHz * 3 && this.trace.length < 120000) {
      this.trace.push(Math.round(car.x * 20), Math.round(car.z * 20), Math.round(car.yaw * 1000))
    }
    const near = this.route.closest(car, Math.max(0, this.last - 15), Math.min(this.route.length, this.next + 16))
    this.progress = near.s
    this.deviation = near.distance
    const gate = this.route.at(this.next)
    const dx = car.x - gate.x,
      dz = car.z - gate.z
    const forward = -Math.sin(gate.yaw) * dx - Math.cos(gate.yaw) * dz
    const lateral = Math.abs(Math.cos(gate.yaw) * dx - Math.sin(gate.yaw) * dz)
    // Crossing the line matters. Approaching the gate on a parallel road does not.
    if (
      Math.abs(near.s - this.next) < 8 &&
      Math.cos(car.yaw - gate.yaw) > 0.08 &&
      forward >= -0.3 &&
      forward < 6 &&
      lateral < gate.road.width * 0.5 + 3.5 &&
      distance(car, gate) <= Math.max(8, gate.road.width)
    ) {
      this.gap = this.time - (this.reference?.[this.index] ?? this.time)
      this.index++
      this.splits.push(this.time)
      this.progress = Math.max(this.progress, this.last)
      if (this.index === this.event.gates.length) {
        this.finished = true
        if (this.duel) {
          // Contact races have their own win times. A tow or bump from the
          // rival must never set a time-trial record or replace a clean ghost.
          this.victory = !this.duel.finish || this.time <= this.duel.finish + 1e-8
          const id = this.event.id
          save.persist(() => {
            const prior = save.wins[id]
            this.best = this.victory && (!prior || this.time < prior - 1e-8)
            if (this.best) save.wins[id] = this.time
            return this.best
          })
          return 'finish'
        }
        this.medal = medal(this.event, this.time)
        const id = this.event.id
        save.persist(() => {
          const previous = save.records[id]
          this.best = !previous || this.time < previous.time - 1e-8
          if (!this.best) return false
          this.starsEarned = this.medal - medal(this.event, previous?.time ?? 0)
          save.records[id] = { time: this.time, splits: this.splits }
          return true
        })
        if (this.best) save.saveGhost(id, this.time, this.trace)
        return 'finish'
      }
      return 'gate'
    }
    if (before < 0) return 'go'
  }

  ghost(): RivalPose | undefined {
    if (!this.rivalName) return
    if (!this.rival.length && this.pace) {
      const marker = this.challenge
        ? challengePace(this.time, this.challenge, this.pace.splits)
        : { seconds: this.time * this.ratio, ratio: this.ratio }
      if (!marker || marker.seconds > this.pace.time + 1e-8) return
      const pose = this.pace.sample(marker.seconds)
      pose.speed *= marker.ratio
      return pose
    }
    const f = Math.max(0, this.time * sampleHz)
    const i = Math.floor(f),
      t = clamp(f - i),
      r = this.rival,
      a = i * 3
    if (a + 5 >= r.length) return
    const speed = Math.hypot(r[a + 3] - r[a], r[a + 4] - r[a + 1]) * 0.05 * sampleHz
    return {
      speed,
      steer: 0,
      braking: false,
      x: mix(r[a], r[a + 3], t) * 0.05,
      z: mix(r[a + 1], r[a + 4], t) * 0.05,
      yaw: r[a + 2] * 0.001 + turn((r[a + 5] - r[a + 2]) * 0.001) * t,
    }
  }
}
