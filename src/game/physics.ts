import { onApproach } from '../estates/paths.ts'
import { golfParking } from '../recent/gravel.ts'
import { pavedDrive } from '../azahar/floor.ts'
import { clamp, damp, turn, mix } from '../math.ts'
import type { Pose } from '../math.ts'
import type { Collision } from './collision.ts'

export interface Input {
  gas: number
  brake: number
  steer: number
  slide: boolean
  /** DOM timestamp of an observed handbrake/swing transition, in milliseconds. */
  slideAt?: number
  /** Losing the controller during a swing is not an intentional release. */
  slideCancelled?: boolean
  boost: boolean
  lookBack: boolean
}
export function neutral(): Input {
  return { gas: 0, brake: 0, steer: 0, slide: false, boost: false, lookBack: false }
}

const ratios = [0, 526, 331, 238, 182, 141, 111]
const stepDown = [0, 0, 9.2, 15.3, 22.7, 30.8, 40.2]
const forwardCap = 59
export const fixedDt = 1 / 120

export class Vehicle implements Pose {
  x = 0
  z = 0
  yaw = 0
  vx = 0
  vz = 0
  speed = 0
  side = 0
  accel = 0
  rate = 0
  slip = 0
  steer = 0
  fuel = 1
  boosting = false
  boostLock = 0
  throttle = 0
  braking = false
  gear = 1
  rpm = 900
  offroad = false
  distance = 0
  edge = -3
  impact = 0
  private readonly contact = { kind: 0 }
  private gearTimer = 0
  private reversing = false
  private steerInput = 0
  private wallTimer = 0
  private manualFilter = 0
  private reverseWait = 0
  private physics: Collision
  constructor(physics: Collision) {
    this.physics = physics
  }

  place(p: Pose, keepCharge = false) {
    this.x = p.x
    this.z = p.z
    this.yaw = turn(p.yaw)
    this.vx = this.vz = this.speed = this.side = this.steer = this.rate = this.accel = this.slip = 0
    this.wallTimer = this.reverseWait = this.steerInput = this.boostLock = this.gearTimer = this.impact = 0
    this.throttle = 0
    this.boosting = this.reversing = this.braking = this.offroad = false
    this.rpm = 900
    this.gear = 1
    this.manualFilter = 0
    if (!keepCharge) this.fuel = 1
  }

  step(dt: number, input: Input, assist = true) {
    const streets = this.physics.streets
    const street = streets.nearest(this.x, this.z)
    this.edge = street?.edge ?? 45
    const drive =
      this.edge > 0.55 && (pavedDrive(this.x, this.z) || golfParking(this.x, this.z) || onApproach(this.x, this.z))
    this.offroad = this.edge > 0.55 && !drive
    // The rounded inside of a junction can extend beyond both straight
    // centreline widths. Keep road grip there without pulling the steering
    // towards either approach or changing how private drives handle.
    if (this.offroad && streets.index) {
      streets.index.sample(this.x, this.z, this.contact)
      this.offroad = this.contact.kind !== 1
    }
    let sn = Math.sin(this.yaw),
      cs = Math.cos(this.yaw)
    const previous = this.speed
    let v = -sn * this.vx - cs * this.vz
    const speed = Math.abs(v)
    if (!this.reversing && input.brake > 0.1 && input.gas < 0.1 && v < 0.36) {
      this.reverseWait += dt
      if (this.reverseWait > 0.16) this.reversing = true
    } else this.reverseWait = 0
    if (this.reversing && input.gas > 0.1 && v > -0.36) this.reversing = false
    if (input.gas > 0.1 && v > 1) this.reversing = false
    const throttle = this.reversing ? input.brake : input.gas
    const brake = this.reversing ? input.gas : input.brake
    this.throttle = damp(this.throttle, throttle, 18, dt)
    this.braking = brake > 0.06 || input.slide
    this.gearTimer -= dt
    if (this.reversing) this.gear = -1
    else if (this.gear <= 0) this.gear = 1
    else if (this.gearTimer <= 0) {
      if (this.gear < 6 && speed * ratios[this.gear] > 6900) {
        this.gear++
        this.gearTimer = 0.18
      } else if (this.gear > 1 && speed < stepDown[this.gear]) {
        this.gear--
        this.gearTimer = 0.14
      }
    }
    this.rpm = damp(
      this.rpm,
      clamp(
        Math.max(speed * ratios[Math.max(1, this.gear)], 880 + 1530 * this.throttle) + this.slip * 910,
        860,
        7200,
      ),
      17,
      dt,
    )
    this.boostLock = Math.max(0, this.boostLock - dt)
    this.boosting =
      input.boost && this.fuel > 0 && this.boostLock === 0 && !this.braking && v > 2 && !this.offroad && !drive
    if (this.boosting) {
      this.fuel = Math.max(0, this.fuel - dt * 0.305)
      if (!this.fuel) this.boostLock = 2
    } else if (!this.offroad) this.fuel = clamp(this.fuel + dt * (0.046 * clamp(speed / 12) + this.slip * 0.23))

    const grade =
      (streets.height(this.x - sn * 1.5, this.z - cs * 1.5) -
        streets.height(this.x + sn * 1.5, this.z + cs * 1.5)) /
      3
    const motor = this.reversing ? -4.7 : (7.85 - speed * 0.071) * (this.gearTimer > 0.085 ? 0.33 : 1)
    // Gentle pull-away in either gear. Feather the throttle above walking
    // pace without snapping the speed down when turning off the street.
    const pull = drive
      ? (this.reversing ? -2.4 : 3) * clamp((4.5 - speed) / 1.5)
      : (this.offroad ? 0.54 : 1) * motor
    const power = pull * this.throttle + (this.boosting ? 7.7 : 0)
    const rolling = this.offroad ? 2.2 + speed * 0.29 : (drive ? 0.48 : 0.36) + speed * speed * 0.00142
    const decel = rolling + brake * 14.9 + (input.slide ? 5.7 : 0) + (throttle < 0.07 ? 0.62 : 0)
    v += (power - grade * 9.81 * clamp(speed)) * dt
    v = Math.sign(v) * Math.max(0, Math.abs(v) - decel * dt)
    if (Math.abs(v) < 0.05 && throttle < 0.02) v = 0
    v = clamp(v, -10.5, forwardCap)
    this.accel = damp(this.accel, clamp((v - previous) / dt, -16, 11), 9, dt)

    // A speed-sensitive rack and a lateral tyre limit keep analog and digital
    // inputs controllable. Handbrake lets the rear slide while yaw builds.
    this.steerInput = damp(this.steerInput, input.steer, input.steer === 0 ? 13.8 : 7.7, dt)
    this.manualFilter = damp(this.manualFilter, Math.min(1, Math.abs(input.steer) * 4), input.steer ? 17 : 4.5, dt)
    const lock = Math.atan((2.57 * (input.slide ? 19.5 : 13.8)) / (speed * speed + 51))
    this.steer = this.steerInput * lock
    let desired = (Math.tan(this.steer) * v) / 2.57
    if (assist && street && this.edge < 0.7 && v > 3 && !input.slide && !street.segment.road.curve) {
      let angle = turn(street.yaw - this.yaw)
      if (Math.abs(angle) > Math.PI / 2) angle = turn(angle + Math.PI)
      if (Math.abs(angle) < 0.32) desired += angle * 3.2 * (1 - this.manualFilter) * clamp((speed - 3) / 7)
    }
    const sliding = input.slide && speed > 4
    this.rate = damp(this.rate, desired * (sliding ? 1.42 : 1), sliding ? 6 : 13.9, dt)
    this.yaw = turn(this.yaw + this.rate * dt)
    // Project world velocity into the rotated wheel frame before applying
    // cornering force. Momentum survives changes of heading on gravel or slides.
    let side = cs * this.vx - sn * this.vz
    const rot = this.rate * dt
    side = side * Math.cos(rot) + v * Math.sin(rot)
    const grip = sliding ? 1.56 : this.offroad ? 4.3 : 10.2
    const loss = Math.abs(side) * (sliding ? 0.43 : 0.14) * dt
    v = Math.sign(v) * Math.max(0, Math.abs(v) - loss)
    side *= Math.exp(-grip * dt)
    this.slip = damp(this.slip, clamp((Math.abs(side) - 0.82) * 0.36 + (sliding ? 0.46 : 0)), 8, dt)
    sn = Math.sin(this.yaw)
    cs = Math.cos(this.yaw)
    this.vx = -sn * v + cs * side
    this.vz = -cs * v - sn * side
    this.x += this.vx * dt
    this.z += this.vz * dt
    this.distance += Math.hypot(this.vx, this.vz) * dt
    this.wallTimer -= dt
    this.impact = 0
    for (let pass = 0; pass < 4; pass++) {
      const c = this.physics.touch(this)
      if (!c) break
      this.x += (c.depth + 0.002) * c.nx
      this.z += (c.depth + 0.002) * c.nz
      const normalSpeed = this.vx * c.nx + this.vz * c.nz
      const obstacle = c.obstacleSpeed ?? 0
      // Keep the normal motion shared with a departing bumper. Oncoming
      // traffic counts towards impact but cannot kick us harder than a wall.
      const shared = Math.min(0, obstacle)
      const relative = normalSpeed - shared
      if (relative >= 0) continue
      const closing = obstacle - normalSpeed
      this.vx -= relative * c.nx * 1.16
      this.vz -= relative * c.nz * 1.16
      const friction = mix(0.99, 0.79, clamp(closing / 11))
      this.vx = (this.vx - shared * c.nx) * friction + shared * c.nx
      this.vz = (this.vz - shared * c.nz) * friction + shared * c.nz
      this.rate *= 0.63
      if (closing > 2.9 && this.wallTimer <= 0) {
        this.impact = closing
        this.wallTimer = 0.38
      }
    }
    this.speed = -(sn * this.vx + cs * this.vz)
    this.side = cs * this.vx - sn * this.vz
  }
}
