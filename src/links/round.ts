import { clamp, distance, heading, turn } from '../math.ts'
import type { Point, Pose } from '../math.ts'
import type { Cue } from '../sound/events.ts'
import type { Input } from '../game/physics.ts'
import { pins } from '../golf/survey.ts'
import type { Sample } from './lie.ts'
import { clubs, simulate } from './flight.ts'

// Play a short loop on the four south par threes. Save the Mediterranean for last.
export const holes = [
  { number: 2, wind: { x: -1.3, z: 1.5 } },
  { number: 9, wind: { x: 1.8, z: 2.4 } },
  { number: 14, wind: { x: -3.8, z: -0.8 } },
  { number: 11, wind: { x: 2.9, z: -2.35 } },
].map((h) => {
  const [x, z, , , , a, b] = pins.find((p) => p[2] === 0 && p[3] === h.number)!
  return { ...h, pin: { x, z }, start: { x: a, z: b }, metres: Math.round(Math.hypot(x - a, z - b)) }
})

type Phase = 'address' | 'charge' | 'swing' | 'flight' | 'settle' | 'score' | 'complete'
// Each bound pointer control owns a unique symbol, even after pause and rebind.
type SwingInput = 'button' | 'slide' | symbol
type Path = ReturnType<typeof simulate>

export const golfStars = (score: number) => (score > 0 ? (score <= 12 ? 3 : score <= 15 ? 2 : 1) : 0)
export const names = ['Rough', 'Fairway', 'Tee', 'Green', 'Fringe', 'Bunker', 'Bank', 'Gravel', 'River', 'Water']
const maxStrokes = 6
const rest = 0.96

export class Round {
  readonly sample: Sample
  readonly cues: Cue[]
  readonly scores: number[] = []
  readonly focus: Pose = { x: 0, z: 0, yaw: 0 }
  readonly windless = { x: 0, z: 0 }
  index = 0
  strokes = 0
  phase: Phase = 'address'
  clock = 0
  elapsed = 0
  origin = { x: 0, z: 0 }
  ball = { x: 0, y: 0, z: 0 }
  yaw = 0
  power = 0
  mark = 0.9
  club = 0
  viewFromAbove = false
  frames: Path['frames'] = []
  frame = 0
  best = false
  reason = ''
  landed = false
  private shot?: Path
  private previous?: boolean
  private armed?: SwingInput
  private hitOnRelease = false
  private pressedAt?: number
  private turnSource?: symbol
  private shiftLast = 0
  private turning = 0
  private steerTime = 0
  private turnHold = 0
  private skip = false
  get hole() {
    return holes[this.index]
  }
  get remain() {
    return distance(this.ball, this.hole.pin)
  }
  get length() {
    return distance(this.origin, this.hole.pin)
  }
  get total() {
    return this.scores.reduce((a, b) => a + b, 0)
  }
  get tee() {
    return this.strokes === 0
  }
  get putter() {
    return this.club === clubs.length - 1
  }
  get ready() {
    return this.phase === 'address' || this.phase === 'charge'
  }
  get moving() {
    return this.phase === 'flight' || this.phase === 'settle'
  }
  get wind() {
    return this.hole.wind
  }
  get lie() {
    return this.sample(this.origin.x, this.origin.z)
  }
  get clubName() {
    return clubs[this.club].name
  }
  get swingTime() {
    return this.putter ? 0.46 : 0.82
  }
  get swing() {
    if (this.phase === 'swing') return clamp(this.elapsed / this.swingTime - 1, -1, 0)
    if (this.ready) return -1
    return this.phase === 'flight' ? clamp(this.elapsed / this.swingTime) : 1
  }
  get final() {
    return this.index === holes.length - 1
  }
  get status() {
    if (this.reason) return this.reason
    if (!this.shot?.holed) return 'Stroke limit'
    return ['', 'Hole in one', 'Birdie', 'Par', 'Bogey', 'Double bogey', 'Triple bogey'][this.strokes]
  }
  constructor(sample: Sample, cues: Cue[]) {
    // These 10 m relief samples contain the surrounding banks. Keep the
    // exact rendered height, but limit the playable break on the cut green.
    this.sample = (x, z) => {
      const lie = sample(x, z)
      if (lie.kind !== 3) return lie
      const scale = 0.033 / Math.max(0.033, Math.hypot(lie.dx, lie.dz))
      return { ...lie, dx: lie.dx * scale, dz: lie.dz * scale }
    }
    this.cues = cues
    this.setup(this.hole.start)
  }
  private stage(p: Phase) {
    this.phase = p
    this.armed = undefined
    this.hitOnRelease = false
    this.pressedAt = undefined
    this.elapsed = 0
    this.skip = false
  }
  private setup(start: Point) {
    this.origin = { x: start.x, z: start.z }
    this.yaw = heading(this.hole.pin.x - start.x, this.hole.pin.z - start.z)
    this.ball = { x: start.x, z: start.z, y: this.sample(start.x, start.z).y + (this.tee ? 0.038 : 0.022) }
    this.frame = 0
    this.frames = []
    this.shot = undefined
    this.reason = ''
    this.power = 0
    this.landed = false
    this.viewFromAbove = false
    this.stage('address')
    this.hold(0)
    this.turning = 0
    this.steerTime = 0
    this.refresh()
    const len = this.length
    const max = clubs.length - 1
    this.club = this.lie.kind === 3 && len <= clubs[max].range * 1.15 ? max : 0
    if (!this.putter) {
      for (let i = 0; i < max; i++) if (clubs[i].range >= len * (this.lie.kind === 5 ? 1.42 : 1.07)) this.club = i
    }
    this.estimate()
  }
  private refresh() {
    this.focus.x = this.ball.x
    this.focus.z = this.ball.z
    this.focus.yaw = this.yaw
  }
  private trajectory(power: number, forecast = false) {
    const shot = {
      start: this.origin,
      pin: this.hole.pin,
      yaw: this.yaw,
      power,
      club: this.club,
      wind: forecast ? this.windless : this.wind,
      tee: this.tee,
    }
    return simulate(shot, this.sample)
  }
  // A range mark based on an approximate calm shot. The player accounts for
  // crosswind, direction and the break of the green. No input correction in flight.
  private estimate() {
    const aim = heading(this.hole.pin.x - this.origin.x, this.hole.pin.z - this.origin.z)
    const saved = this.yaw
    this.yaw = aim
    let lo = 0.003,
      hi = 1
    const length = this.length
    for (let n = 0; n < 8; n++) {
      const p = (lo + hi) * 0.5
      const test = this.trajectory(p, true)
      const end = test.frames.at(-1)!
      const carry = -(end.x - this.origin.x) * Math.sin(aim) - (end.z - this.origin.z) * Math.cos(aim)
      if (test.holed) {
        lo = hi = p
        break
      }
      if (carry < length) lo = p
      else hi = p
    }
    this.mark = (lo + hi) * 0.5
    this.yaw = saved
  }
  shift(by: number) {
    if (this.phase !== 'address') return
    this.club = (this.club + by + clubs.length) % clubs.length
    this.estimate()
  }
  pan(dx: number) {
    if (this.phase !== 'address') return
    this.yaw = turn(this.yaw + dx)
    this.refresh()
  }
  hold(direction: number, source?: symbol) {
    if (!direction && source && source !== this.turnSource) return
    this.turnSource = direction ? source : undefined
    this.turnHold = direction
  }
  reset() {
    if (!this.ready) return
    this.previous = undefined
    this.stage('address')
    this.power = 0
    this.yaw = heading(this.hole.pin.x - this.origin.x, this.hole.pin.z - this.origin.z)
    this.refresh()
  }
  interrupt() {
    this.hold(0)
    this.previous = undefined
    this.cancelSwing()
  }
  cancelSwing(source?: SwingInput) {
    if (this.phase !== 'charge' || (source !== undefined && this.armed !== source)) return
    this.stage('address')
    this.power = 0
  }
  survey() {
    if (this.phase === 'address') this.viewFromAbove = !this.viewFromAbove
  }
  press(source: SwingInput = 'button', at?: number) {
    if (this.phase === 'score') {
      if (this.final) this.stage('complete')
      else {
        this.index++
        this.strokes = 0
        this.setup(this.hole.start)
      }
    } else if (this.phase === 'address') {
      this.viewFromAbove = false
      this.stage('charge')
      this.armed = source
      this.pressedAt = at
      this.power = 0
    } else if (this.phase === 'charge' && this.armed === undefined) {
      // Lock power on the second touch, but allow capture loss to cancel it.
      if (typeof source === 'symbol') {
        this.armed = source
        this.hitOnRelease = true
      } else this.strike(this.power)
    } else if (this.moving) this.skip = true
  }
  release(source: SwingInput = 'button', at?: number) {
    if (this.phase !== 'charge' || this.armed !== source) return
    this.armed = undefined
    // A quick tap arms a second tap. Holding then releasing also works.
    // Classify by the gesture, even if a frame straddled the 240 ms boundary.
    // Power still follows the simulation clock, including its safety clamp.
    const held = at !== undefined && this.pressedAt !== undefined ? at - this.pressedAt : this.elapsed * 1000
    if (this.hitOnRelease || held + 1e-6 >= 240) this.strike(this.power)
  }
  strike(power: number) {
    if (!this.ready) return
    this.viewFromAbove = false
    this.power = clamp(power, 0.003, 1)
    this.shot = this.trajectory(this.power)
    this.frames = this.shot.frames
    this.strokes++
    this.stage('swing')
  }
  private land() {
    const hit = this.shot!
    const { start, pin } = this.hole
    const p = this.ball
    const dx = pin.x - start.x,
      dz = pin.z - start.z
    const side = Math.abs((p.x - start.x) * dz - (p.z - start.z) * dx) / Math.hypot(dx, dz)
    const kind = this.sample(p.x, p.z).kind
    this.reason = ''
    if (hit.holed) {
      this.cues.push('cup')
    } else if (hit.hazard || kind >= 8 || kind < 0 || side > 38 || this.remain > this.hole.metres + 15) {
      this.reason = hit.hazard || kind >= 8 ? 'Water · one penalty stroke' : 'Out of bounds · one penalty stroke'
      this.strokes = Math.min(maxStrokes, this.strokes + 1)
    }
    this.stage('settle')
  }
  step(dt: number, input: Input) {
    this.clock += dt
    this.elapsed += dt
    const cycle = (input.gas > 0.5 ? 1 : 0) - (input.brake > 0.5 ? 1 : 0)
    if (!this.shiftLast && cycle) this.shift(-cycle)
    this.shiftLast = cycle
    // Ignore a button carried through a menu or pause. A fresh timestamped
    // press can legitimately arrive before the first physics step.
    if (this.previous === undefined) this.previous = input.slideAt === undefined
    if (input.slide !== this.previous) {
      this.previous = input.slide
      if (input.slide) this.press('slide', input.slideAt)
      else if (input.slideCancelled) this.cancelSwing('slide')
      else this.release('slide', input.slideAt)
    }
    if (this.phase === 'address') {
      const steer = this.turnHold || input.steer
      if (!steer || Math.sign(this.turning) !== Math.sign(steer)) this.steerTime = 0
      this.turning = steer
      if (steer) {
        this.steerTime += dt
        this.pan(steer * dt * (0.087 + clamp((this.steerTime - 0.3) * 1.2) * 0.84))
      }
    } else if (this.phase === 'charge') {
      if (this.hitOnRelease) return
      // Small putts use the entire timing window instead of a few milliseconds.
      const t = (this.elapsed / (this.putter ? 2.25 : 1.65)) % 2
      const p = 1 - Math.abs(1 - t)
      this.power = this.putter ? p * p : p
    } else if (this.phase === 'swing') {
      if (this.elapsed >= this.swingTime) {
        this.stage('flight')
        this.cues.push(this.putter ? 'putt' : 'strike')
      }
    } else if (this.phase === 'flight') {
      const i = this.skip
        ? this.frames.length - 1
        : Math.min(this.frames.length - 1, Math.floor(this.elapsed * 120))
      this.ball = this.frames[i]
      this.frame = i
      this.refresh()
      if (!this.landed && i >= this.shot!.firstBounce) {
        this.landed = true
        if (!this.putter) this.cues.push('turf')
      }
      if (i === this.frames.length - 1) this.land()
    } else if (this.phase === 'settle' && (this.skip || this.elapsed >= rest + (this.reason ? 0.87 : 0))) {
      if (this.shot!.holed || this.strokes >= maxStrokes) {
        if (!this.shot!.holed) this.reason = 'Stroke limit'
        this.scores.push(this.strokes)
        this.stage('score')
        this.cues.push(this.final ? 'finish' : 'collect')
      } else this.setup(this.reason ? this.origin : this.ball)
    }
  }
}
