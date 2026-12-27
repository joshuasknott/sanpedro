import * as THREE from 'three'
import type { Streets } from '../world/town.ts'
import type { Pose } from '../math.ts'
import { clamp, ease, heading, mix, TAU } from '../math.ts'
import { arm, chest, crank, frame, front, head, hip, leg, rear, umbrella } from './mesh.ts'
import type { Cast } from './mesh.ts'
import type { Activity, Traveller } from './routes.ts'
import { blouse, golf, straw, vest } from './figures.ts'

const euler = new THREE.Euler(),
  transform = new THREE.Matrix4()
function joint(cast: Cast, bone: number, x: number, y: number, z: number, pitch = 0, yaw = 0, roll = 0) {
  transform.makeRotationFromEuler(euler.set(pitch, yaw, roll, 'YXZ')).setPosition(x, y, z)
  cast.joint(bone, transform)
  return transform
}

type Resident = Traveller & { scale: number; girth: number }

const thigh = 0.438,
  shin = 0.423,
  upper = 0.312,
  lower = 0.256,
  toeOut = 0.086,
  toeSin = Math.sin(toeOut),
  toeCos = Math.cos(toeOut)
class Step {
  y = 0
  z = 0
  pitch = 0
  lift = 0
  strideZ = 0
  rollOffset = 0
  x = 0
  yaw = 0
  set(p: number, stride: number, jog: boolean, slope: number, clearance: number) {
    // Stance is measured in metres. The sole stays locked to the ground
    // while the hip moves past, then rolls off the toe before recovery.
    const stance = jog ? 0.35 : 0.59
    const swing = clamp((p - stance) / (1 - stance))
    const lift = Math.sin(Math.PI * swing)
    const roll =
      (jog ? 0.11 : 0.19) * (1 - ease(p / 0.105)) -
      (jog ? 0.91 : 0.61) * ease((p - stance + 0.15) / 0.18) * (1 - ease((swing - 0.32) / 0.61)) +
      (jog ? 0.11 : 0.19) * ease((swing - 0.76) / 0.24)
    const s = Math.sin(roll),
      c = Math.cos(roll)
    this.strideZ = stride * (p - stance * 0.5 - ease(swing))
    this.rollOffset = s * 0.081 + (1 - c) * (s < 0 ? -0.198 : 0.074)
    this.z = this.strideZ + toeCos * this.rollOffset
    this.lift = clearance * lift
    this.y = 0.081 * c + Math.max(0.074 * s, -0.198 * s) + this.lift - this.z * slope
    this.pitch = roll + Math.atan(slope)
  }
  // Use the incoming tangent as a fixed frame. During stance, progress
  // and strideZ advance equally, so the target stays put while the body
  // turns. In swing, ease to the next footprint along the same curve.
  plant(side: number, stride: number, slope: number, turn: Reversal) {
    const { arc, progress, originX, originZ, tangent, weight, girth } = turn
    const target = progress - this.strideZ
    const bend = clamp(target / (arc + stride))
    const delta = tangent + bend * Math.PI
    const straight = Math.max(-target, target - arc - stride, 0)
    // A little more toe-out keeps the shoes clear on the inside of the arc.
    const tight = ease(1 - arc / 1.5)
    const track = arc / Math.PI + side * (0.088 + 0.026 * tight) * girth
    const roll = this.rollOffset
    this.yaw = delta - side * (toeOut + 0.18 * tight)
    this.x = (originX + track * Math.cos(delta) + straight * Math.sin(tangent) + roll * Math.sin(this.yaw)) / girth
    const z = originZ - track * Math.sin(delta) + straight * Math.cos(tangent) + roll * Math.cos(this.yaw)
    this.y += ((this.z - z) * slope - this.x * girth * turn.lean) * weight
    this.z = mix(this.z, z, weight)
  }
  // Sample under the actual heel and toe when they turn across a camber.
  // Fade back to the centre grade as the foot lifts or the turn ends.
  ground(turn: Reversal, streets: Streets, point: Pose, base: number, turning: number) {
    const blend = ease(turning / 0.1) * ease(1 - this.lift / 0.035)
    if (!blend) return
    const c = Math.cos(this.pitch),
      s = Math.sin(this.pitch)
    const heel = turn.height(streets, point, this, base, 0.074 * c - 0.081 * s)
    const toe = turn.height(streets, point, this, base, -0.198 * c - 0.081 * s)
    const support = 0.081 * c + Math.max(heel + 0.074 * s, toe - 0.198 * s)
    this.y = mix(this.y, support + this.lift, blend)
  }
  ceiling() {
    return this.y + Math.sqrt(Math.max(0, (thigh + shin - 0.004) ** 2 - this.z ** 2))
  }
}

// All calculations are in model metres. Transform the actual route endpoint
// into the current body frame so lateral drift and yaw don't move the sole.
class Reversal {
  arc = 0
  progress = 0
  originX = 0
  originZ = 0
  tangent = 0
  girth = 1
  weight = 0
  lean = 0
  scale = 1
  cos = 1
  sin = 0

  height(streets: Streets, point: Pose, foot: Step, base: number, tip: number) {
    const side = (foot.x + tip * Math.sin(foot.yaw)) * this.girth
    const along = foot.z + tip * Math.cos(foot.yaw)
    const h = streets.surface(
      point.x + this.scale * (side * this.cos + along * this.sin),
      point.z + this.scale * (along * this.cos - side * this.sin),
    )
    return (h - base) / this.scale - side * this.lean
  }

  prepare(actor: Resident, point: Pose, metres: number, stride: number) {
    const { scale, path } = actor
    const arc = (Math.PI * actor.lane) / scale
    const length = path.length / scale
    const lap = Math.round((metres - length - arc / 2) / (length + arc))
    const d = metres - (length + lap * (length + arc))
    this.weight = ease(1.6 - Math.max(-d, d - arc))
    if (!this.weight) return 0

    const n = path.nodes.length
    const end = path.nodes[lap % 2 ? 0 : n - 1]
    const prev = path.nodes[lap % 2 ? 1 : n - 2]
    const x = (end.x - point.x) / scale,
      z = (end.z - point.z) / scale
    this.scale = scale
    this.cos = Math.cos(point.yaw)
    this.sin = Math.sin(point.yaw)
    this.originX = x * this.cos - z * this.sin
    this.originZ = x * this.sin + z * this.cos
    const angle = heading(end.x - prev.x, end.z - prev.z) - point.yaw
    // Unwrap around the incoming tangent throughout the half circle.
    this.tangent = angle - TAU * Math.round((angle + Math.PI / 2) / TAU)
    this.arc = arc
    this.girth = actor.girth
    const bend = clamp(d / arc)
    const radius = arc / Math.PI
    // The passing controller may shift the whole turn sideways. Move the
    // footprints with it once the endpoint would pull the leg out of reach.
    const line = Math.min(d, 0) + Math.max(0, d - arc)
    const off = ease((Math.hypot(this.originX + radius, this.originZ - line) - 0.105) / 0.1)
    this.originX = mix(this.originX, -radius, off)
    this.originZ = mix(this.originZ, line, off)
    this.tangent = mix(this.tangent, -Math.PI * bend, off)
    this.lean = 0.033 * Math.sin(Math.PI * bend)
    this.progress = d + bend * stride
    return bend
  }
}
const reversal = new Reversal()
const feet = [new Step(), new Step()]
const pivot = new THREE.Vector3(),
  body = new THREE.Matrix4(),
  hips = new THREE.Matrix4()
function angle(a: number, b: number, d: number) {
  return Math.acos(clamp((d * d + a * a - b * b) / (2 * a * d), -1, 1))
}

// The hip socket is in pivot. Solve to the ankle and roll the shoe at contact.
function placeLeg(cast: Cast, b: number, y: number, z: number, pitch: number, yaw: number, x = pivot.x) {
  const lateral = x - pivot.x
  const vertical = pivot.y - y
  const lean = lateral ? Math.atan2(lateral, vertical) : 0
  const dy = lateral ? Math.sqrt(lateral * lateral + vertical * vertical) : vertical,
    dz = pivot.z - z,
    d = Math.hypot(dy, dz)
  const axis = Math.atan2(dz, dy)
  const thighPitch = axis + angle(thigh, shin, d),
    shinPitch = axis - angle(shin, thigh, d)
  // Rotate the whole knee plane into line with the planted ankle.
  cast.joint(b, transform.makeRotationFromEuler(euler.set(thighPitch, 0, lean, 'ZXY')).setPosition(pivot))
  // Follow the thigh's local -Y axis to the knee.
  const m = transform.elements
  const kneeX = pivot.x - thigh * m[4]
  const kneeY = pivot.y - thigh * m[5]
  const kneeZ = pivot.z - thigh * m[6]
  cast.joint(
    b + 1,
    transform.makeRotationFromEuler(euler.set(shinPitch, 0, lean, 'ZXY')).setPosition(kneeX, kneeY, kneeZ),
  )
  joint(cast, b + 2, x, y, z, pitch, yaw)
}

// A short look, a hold and a slower return, with eyes forward between
// glances. Derive each event from the clock so culling never resets a pose.
function lookAround(time: number, seed: number, jog: boolean, turning: number) {
  const period = 5.1 + 2.3 * seed
  const clock = time + seed * 23
  const event = Math.floor(clock / period)
  const target = -Math.sin(event * 2.37 + seed * 47)
  const elapsed = clock - event * period - 0.8 - 0.65 * target
  const hold = ease(elapsed / 0.46) * ease((1.45 + 0.57 * Math.abs(target) - elapsed) / 0.65)
  return mix(target * (jog ? 0.17 : 0.36) * hold, 0.22, turning)
}

export function animate(
  cast: Cast,
  mode: Activity,
  style: number,
  seed: number,
  metres: number,
  time: number,
  slope: number,
  turning: number,
  carrying = false,
  actor?: Resident,
  point?: Pose,
  streets?: Streets,
) {
  const ride = mode === 'ride',
    jog = mode === 'jog'
  const stride = (jog ? 1.88 : 1.29) + seed * (jog ? 0.17 : 0.11)
  let cycles = metres / (ride ? 3.87 : stride) + seed * 11
  // Fit one extra left/right pair into a tight reversal. A whole cycle
  // rejoins the original distance clock on exit, even after a time jump.
  let plant = 0
  if (!ride && actor && point && actor.lane < 0.5) {
    cycles += reversal.prepare(actor, point, metres, stride)
    plant = reversal.weight
  }
  const p = cycles - Math.floor(cycles),
    phase = p * TAU
  const swing = Math.cos(phase - 0.12),
    sway = Math.sin(phase),
    twice = Math.cos(2 * phase)
  let y: number
  if (ride) {
    y = 1.022 - 0.004 * twice
    joint(cast, frame, 0, 0, 0)
    const wheel = -metres / 0.343
    joint(cast, rear, 0, 0.343, 0.528, wheel)
    joint(cast, front, 0, 0.343, -0.528, wheel, 0.55 * turning)
    joint(cast, crank, 0, 0.296, -0.03, -phase)
    for (let i = 0; i < 2; i++) {
      const foot = feet[i],
        side = i ? 1 : -1
      foot.pitch = -0.13 + side * 0.13 * sway
      // Solve backwards from the ball of the shoe to the ankle joint.
      const s = Math.sin(foot.pitch),
        c = Math.cos(foot.pitch)
      foot.z = -0.03 - side * 0.165 * sway + 0.081 * s + 0.072 * c
      foot.y = 0.296 + side * 0.165 * Math.cos(phase) + 0.017 + 0.081 * c - 0.072 * s
    }
  } else {
    // Vary recovery height without changing the distance clock or support time.
    const clearance = (jog ? 0.177 : 0.047) * (1 + 0.12 * Math.sin(seed * 41))
    feet[0].set(p, stride, jog, slope, clearance)
    feet[1].set((p + 0.5) % 1, stride, jog, slope, clearance)
    if (plant && actor && point) {
      feet[0].plant(-1, stride, slope, reversal)
      feet[1].plant(1, stride, slope, reversal)
      if (streets && turning > 0 && Math.min(feet[0].lift, feet[1].lift) < 0.035) {
        const base = streets.surface(point.x, point.z)
        feet[0].ground(reversal, streets, point, base, turning)
        feet[1].ground(reversal, streets, point, base, turning)
      }
    }
    const bob = jog ? 0.903 - 0.051 * Math.cos(2 * phase - 2.1) : 0.888 - 0.024 * Math.cos(2 * phase - 0.55)
    y = Math.min(bob, feet[0].ceiling(), feet[1].ceiling())
  }
  const x = (ride ? -0.008 : jog ? -0.015 : -0.026) * sway
  const z = ride ? 0.147 : 0
  // Keep foot timing distance-driven. Vary the upper body's carriage
  // independently of stride length, leaving the bar and canopy poses fixed.
  const relaxed = !ride && !jog && !carrying
  const posture = relaxed ? Math.sin(seed * 31) : 0
  const roll = (ride ? -0.026 : -0.036 + posture * 0.009) * sway
  const twist = ride ? 0.022 * sway : (jog ? 0.15 : 0.094 - posture * 0.024) * swing
  const bend = ride ? -0.66 : jog ? -0.151 : style === golf ? -0.111 : -0.048 + posture * 0.033
  hips.copy(joint(cast, hip, x, y, z, 0, -twist * 0.68, roll * 0.4))
  body.copy(joint(cast, chest, x, y, z, bend + 0.012 * twice, twist, -roll))
  pivot.set(0, 0.655, -0.016).applyMatrix4(body)
  let glance: number
  if (ride) {
    const attention = ease((Math.sin(time * (0.7 + 0.25 * seed) + seed * 17) - 0.12) / 0.74)
    glance = 0.45 * Math.sin(0.51 * time + seed * 84) * (0.042 + 0.33 * attention)
  } else glance = lookAround(time, seed, jog, turning)
  joint(
    cast,
    head,
    pivot.x,
    pivot.y,
    pivot.z,
    (ride ? -0.135 : -0.043) + 0.013 * twice + 0.02 * Math.sin(time * 1.4 + seed * 7),
    twist * (ride ? 0.18 : 0.1) + glance,
    -roll * 0.27,
  )
  const slim = style === vest || style === blouse || style === straw
  // A small bias towards one arm and a slow change in effort break up
  // the mirrored pendulum without disturbing hand or pedal contacts.
  const bias = relaxed || jog ? Math.sin(seed * 53) : 0
  const effort = relaxed || jog ? (1 - 0.32 * turning) * (1 + 0.09 * Math.sin(time * 0.85 + seed * 19)) : 1
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1,
      foot = feet[i],
      b = leg + 3 * i
    pivot.set(side * (ride ? 0.116 : 0.088), 0, 0).applyMatrix4(hips)
    const yaw = ride ? 0 : -side * toeOut
    // Let the pelvis sway over the stance foot without dragging the shoe.
    const track = ride ? pivot.x : side * ((jog ? 0.072 : 0.088) - toeSin * foot.rollOffset)
    placeLeg(
      cast,
      b,
      foot.y,
      foot.z,
      foot.pitch,
      plant ? mix(yaw, foot.yaw, plant) : yaw,
      plant ? mix(track, foot.x, plant) : track,
    )
    pivot.set(side * (slim ? 0.167 : 0.19), 0.488, 0).applyMatrix4(body)
    const a = arm + 2 * i
    if (carrying && i === 1) {
      const sleeve = joint(cast, a, pivot.x, pivot.y, pivot.z, -0.015 + 0.022 * swing, 0, 0.16)
      pivot.set(0, -upper, 0).applyMatrix4(sleeve)
      const forearm = joint(cast, a + 1, pivot.x, pivot.y, pivot.z, 2.025 - 0.02 * twice, 0, -0.29)
      // Anchor the shaft in the curled hand, then lean it back over the head.
      pivot.set(0, -0.319, -0.005).applyMatrix4(forearm)
      joint(cast, umbrella, pivot.x, pivot.y, pivot.z, 0.22 + 0.019 * swing, 0, 0.115 + 0.023 * sway)
      continue
    }
    let shoulder: number, elbow: number
    if (ride) {
      const vy = pivot.y - 1.034,
        vz = pivot.z + 0.449,
        reach = Math.hypot(vy, vz)
      const direction = Math.atan2(vz, vy)
      shoulder = direction - angle(upper, lower + 0.057, reach)
      elbow = direction + angle(lower + 0.057, upper, reach)
    } else {
      const amplitude = jog ? 0.55 + 0.05 * bias : style === golf ? 0.19 : 0.255 + seed * 0.145
      const reach = amplitude * effort * (1 + side * bias * (jog ? 0.07 : 0.14))
      // Flatten the back of the swing and let the forearm follow slightly later.
      const drive = side * (swing + 0.08 * bias * sway) + 0.08 * twice
      shoulder = (jog ? -0.745 : -0.17 - 0.05 * posture) + drive * reach
      const flex = jog ? 1.49 + 0.085 * bias : 0.36 + 0.11 * posture + side * 0.075 * bias
      elbow = shoulder + flex + side * (0.19 * swing + 0.22 * sway) * reach
    }
    const flare = side * (ride ? 0.145 : jog ? 0.134 : 0.161 + 0.026 * bias)
    const m = joint(cast, a, pivot.x, pivot.y, pivot.z, shoulder, 0, flare)
    pivot.set(0, -upper, 0).applyMatrix4(m)
    joint(cast, a + 1, pivot.x, pivot.y, pivot.z, elbow, 0, ride ? 0 : -flare * (jog ? 1.1 : 0.53))
  }
}

// The bench is level but the paving falls towards the play area. Lock the
// hips to the slats and solve each leg to its own patch of paving.
export function sit(cast: Cast, time: number, left: number, right: number, grade: number) {
  const seat = 0.092
  const breath = Math.sin(time * 1.47)
  const look = Math.sin(time * 0.47) * (0.23 + 0.17 * Math.sin(time * 0.32))
  joint(cast, hip, 0, seat, 0)
  body.copy(joint(cast, chest, 0, seat, 0, -0.21 + 0.012 * breath, look * 0.16))
  pivot.set(0, 0.655, -0.016).applyMatrix4(body)
  joint(cast, head, pivot.x, pivot.y, pivot.z, -0.05 + 0.033 * Math.sin(time * 0.76), look)
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1,
      b = leg + i * 3,
      x = 0.094 * side
    const height = (i ? right : left) + 0.081
    pivot.set(x, seat, 0)
    placeLeg(cast, b, height, i ? -0.355 : -0.45, Math.atan(grade), -side * 0.1)

    // Rest the forearms across the thighs, with the hands just past the knees.
    const a = arm + 2 * i
    pivot.set(side * 0.19, 0.488, 0).applyMatrix4(body)
    const sleeve = joint(cast, a, pivot.x, pivot.y, pivot.z, 0.32, 0, side * 0.045)
    pivot.set(0, -upper, 0).applyMatrix4(sleeve)
    joint(cast, a + 1, pivot.x, pivot.y, pivot.z, i ? 1.046 : 1.012, side * 0.39)
  }
}
