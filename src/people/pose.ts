import * as THREE from 'three'
import { clamp, ease, TAU } from '../math.ts'
import { arm, chest, crank, frame, front, head, hip, leg, rear, umbrella } from './mesh.ts'
import type { Cast } from './mesh.ts'
import type { Activity } from './routes.ts'
import { blouse, golf, straw, vest } from './figures.ts'

const euler = new THREE.Euler(),
  transform = new THREE.Matrix4()
function joint(cast: Cast, bone: number, x: number, y: number, z: number, pitch = 0, yaw = 0, roll = 0) {
  transform.makeRotationFromEuler(euler.set(pitch, yaw, roll, 'YXZ')).setPosition(x, y, z)
  cast.joint(bone, transform)
  return transform
}

const thigh = 0.438,
  shin = 0.423,
  upper = 0.312,
  lower = 0.256
class Step {
  y = 0
  z = 0
  pitch = 0
  set(p: number, stride: number, jog: boolean, slope: number) {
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
    this.z = stride * (p - stance * 0.5 - ease(swing)) + s * 0.081 + (1 - c) * (s < 0 ? -0.198 : 0.074)
    this.y = 0.081 * c + Math.max(0.074 * s, -0.198 * s) + (jog ? 0.177 : 0.047) * lift - this.z * slope
    this.pitch = roll + Math.atan(slope)
  }
  ceiling() {
    return this.y + Math.sqrt(Math.max(0, (thigh + shin - 0.004) ** 2 - this.z ** 2))
  }
}

const feet = [new Step(), new Step()]
const pivot = new THREE.Vector3(),
  body = new THREE.Matrix4(),
  hips = new THREE.Matrix4()
function angle(a: number, b: number, d: number) {
  return Math.acos(clamp((d * d + a * a - b * b) / (2 * a * d), -1, 1))
}

// The hip socket is in pivot. Solve to the ankle and roll the shoe at contact.
function placeLeg(cast: Cast, b: number, y: number, z: number, pitch: number, yaw: number) {
  const dy = pivot.y - y,
    dz = pivot.z - z,
    d = Math.hypot(dy, dz)
  const axis = Math.atan2(dz, dy)
  const thighPitch = axis + angle(thigh, shin, d),
    shinPitch = axis - angle(shin, thigh, d)
  const kneeY = pivot.y - thigh * Math.cos(thighPitch)
  const kneeZ = pivot.z - thigh * Math.sin(thighPitch)
  joint(cast, b, pivot.x, pivot.y, pivot.z, thighPitch)
  joint(cast, b + 1, pivot.x, kneeY, kneeZ, shinPitch)
  joint(cast, b + 2, pivot.x, y, z, pitch, yaw)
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
) {
  const ride = mode === 'ride',
    jog = mode === 'jog'
  const stride = (jog ? 1.88 : 1.29) + seed * (jog ? 0.17 : 0.11)
  const cycles = metres / (ride ? 3.87 : stride) + seed * 11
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
    feet[0].set(p, stride, jog, slope)
    feet[1].set((p + 0.5) % 1, stride, jog, slope)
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
  // A slower glance moves independently of the shorter step cycle.
  const attention = ease((Math.sin(time * (0.7 + 0.25 * seed) + seed * 17) - 0.12) / 0.74)
  const glance = Math.sin(0.51 * time + seed * 84) * (0.042 + (jog ? 0.13 : 0.33) * attention)
  joint(
    cast,
    head,
    pivot.x,
    pivot.y,
    pivot.z,
    (ride ? -0.135 : -0.043) + 0.013 * twice + 0.02 * Math.sin(time * 1.4 + seed * 7),
    twist * 0.18 + (ride ? glance * 0.45 : glance),
    -roll * 0.27,
  )
  const slim = style === vest || style === blouse || style === straw
  // A small bias towards one arm and a slow change in effort break up
  // the mirrored pendulum without disturbing hand or pedal contacts.
  const bias = relaxed ? Math.sin(seed * 53) : 0
  const effort = relaxed ? (1 - 0.36 * turning) * (1 + 0.1 * Math.sin(time * 0.85 + seed * 19)) : 1
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1,
      foot = feet[i],
      b = leg + 3 * i
    pivot.set(side * (ride ? 0.116 : 0.088), 0, 0).applyMatrix4(hips)
    placeLeg(cast, b, foot.y, foot.z, foot.pitch, ride ? 0 : -side * 0.086)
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
      const amplitude = jog ? 0.63 : style === golf ? 0.19 : 0.255 + seed * 0.145
      const reach = amplitude * effort * (1 + side * bias * 0.14)
      shoulder = (jog ? -0.745 : -0.17 - 0.05 * posture) + side * swing * reach
      elbow = shoulder + (jog ? 1.49 : 0.36 + 0.11 * posture + side * 0.075 * bias) + side * sway * 0.068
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
