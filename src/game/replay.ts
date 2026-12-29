import { clamp, mix, turn } from '../math.ts'
import { fixedDt, Vehicle } from './physics.ts'
import type { Collision } from './collision.ts'

// Retain only the finish, at the original physics tick rate. A long race costs
// the same as a short one (about 125 KiB per car). Nothing goes into the save.
const capacity = Math.round(14 / fixedDt) + 1
const channels = [
  'x',
  'z',
  'yaw',
  'vx',
  'vz',
  'speed',
  'side',
  'accel',
  'rate',
  'slip',
  'steer',
  'throttle',
  'gear',
  'rpm',
  'impact',
  'distance',
  'edge',
] as const
const stride = channels.length + 2
const defaultOrbit = () => ({ angle: -0.66, elevation: 0.16, radius: 6.6 })

class Recording {
  private samples = new Float32Array(capacity * stride)
  readonly model: Vehicle
  // Signed travel along the wheel axis includes reverse but not lateral
  // slip. Sampling it with the pose keeps the rims in phase during a seek.
  private total = 0
  roll = 0

  constructor(physics: Collision) {
    // Replay models are read by the camera, suspension and audio only. Calling
    // Vehicle.step here would change the trajectory after a duel contact.
    this.model = new Vehicle(physics)
  }

  write(frame: number, car: Vehicle) {
    let i = frame * stride
    for (const k of channels) this.samples[i++] = car[k]
    this.total += car.speed * fixedDt
    this.samples[i++] = this.total
    this.samples[i] = +car.boosting + 2 * +car.braking + 4 * +car.offroad
  }

  read(frame: number) {
    let i = frame * stride
    for (const k of channels) this.model[k] = this.samples[i++]
    this.roll = this.samples[i++]
    const flags = this.samples[i]
    this.model.boosting = !!(flags & 1)
    this.model.braking = !!(flags & 2)
    this.model.offroad = !!(flags & 4)
  }
}

export class FinishReplay {
  private player: Recording
  private opponent?: Recording
  private next = 0
  private size = 0
  private cursor = 0
  paused = false
  slow = false
  camera = 0
  private custom = defaultOrbit()

  constructor(physics: Collision, duel: boolean) {
    this.player = new Recording(physics)
    if (duel) this.opponent = new Recording(physics)
  }

  get car() {
    return this.player.model
  }
  get rival() {
    return this.opponent?.model
  }
  get wheelDistance() {
    return this.player.roll
  }
  get rivalWheelDistance() {
    return this.opponent?.roll
  }
  get available() {
    return this.duration >= 1
  }
  get lastFrame() {
    return Math.max(0, this.size - 1)
  }
  get frame() {
    return Math.floor(this.cursor)
  }
  get duration() {
    return this.lastFrame * fixedDt
  }
  get elapsed() {
    return this.frame * fixedDt
  }
  get progress() {
    return this.elapsed / Math.max(fixedDt, this.duration)
  }

  // Never track a camera across a recovery teleport.
  clear() {
    this.next = this.size = this.cursor = 0
  }

  record(car: Vehicle, rival?: Vehicle) {
    this.player.write(this.next, car)
    if (rival) this.opponent?.write(this.next, rival)
    this.next = (this.next + 1) % capacity
    this.size = Math.min(capacity, this.size + 1)
  }

  private sample() {
    const frame = (this.next - this.size + capacity + this.frame) % capacity
    this.player.read(frame)
    this.opponent?.read(frame)
  }

  start() {
    this.cursor = this.camera = 0
    this.custom = defaultOrbit()
    this.paused = this.slow = false
    this.sample()
  }

  seek(frame: number) {
    if (!this.size || !Number.isFinite(frame)) return false
    this.paused = true
    this.cursor = Math.max(0, Math.min(this.lastFrame, Math.round(frame)))
    this.sample()
    return true
  }

  // Half speed still delivers 60 distinct poses a second, with no interpolation
  // across angle wraps, gear changes or steering corrections.
  advance() {
    if (this.paused) return true
    if (this.cursor >= this.lastFrame) return false
    this.cursor = Math.min(this.lastFrame, this.cursor + (this.slow ? 0.5 : 1))
    this.sample()
    return true
  }

  nextCamera() {
    this.camera = (this.camera + 1) % 4
  }

  // Relative to the car, so the same side stays in frame through a bend.
  get mount() {
    if (this.camera === 3) return this.custom
    const front = this.view === 'front'
    if (!front && this.view !== 'quarter') return defaultOrbit()
    const { duration, progress } = this
    const k = front ? (duration < 4 ? progress : clamp((progress - 0.68) / 0.32)) : progress / 0.38
    return {
      radius: front ? mix(7.5, 5.85, k) : mix(5.65, 7.6, k),
      angle: front ? Math.PI + mix(0.32, -0.16, k) : mix(-0.47, 0.09, k),
      elevation: front ? mix(0.22, 0.008, k) : mix(0.028, 0.27, k),
    }
  }

  orbit(dx: number, dy: number, zoom = 0) {
    if (!dx && !dy && !zoom) return
    const from = this.mount
    this.custom = {
      angle: turn(from.angle + dx * 0.006),
      elevation: clamp(from.elevation + dy * 0.0045, -0.055, 1.41),
      radius: clamp(from.radius * Math.exp(zoom * 0.0012), 3.25, 13.5),
    }
    this.camera = 3
  }

  get view() {
    if (this.camera === 3) return 'orbit'
    if (this.camera === 1) return 'chase'
    if (this.camera === 2) return 'cockpit'
    if (this.duration < 4) return 'front'
    if (this.progress < 0.38) return 'quarter'
    return this.progress < 0.68 ? 'cockpit' : 'front'
  }
}
