import { Euler, Group, Quaternion, Vector3, MathUtils } from 'three'
import { mix, smooth, tau } from '../car/geometry.ts'
import { ankle, dress, hip, knee, offset } from './rig.ts'
import { contact } from './contact.ts'
import { footprints } from './footprints.ts'
import { swash } from './swash.ts'
import type { Session } from '../game/session.ts'

const { clamp, damp } = MathUtils
const femur = hip - knee,
  tibia = knee - ankle
const axisX = new Vector3(1, 0, 0)
type Surface = (x: number, z: number) => number

function model(root: Group) {
  const { body, pelvis, spine, head, pair } = dress()
  const shade = contact()
  root.add(body, shade.mesh)
  const legs = pair.map((limb) => ({
    ...limb,
    socket: new Vector3(),
    target: new Vector3(),
    sole: new Quaternion(),
  }))
  return { pelvis, spine, head, legs, shade }
}

type WalkState = Pick<Session, 'streets' | 'time' | 'relocation' | 'deck' | 'active' | 'golf' | 'walking'> &
  Partial<Pick<Session, 'options'>>

export function createWalker(game: WalkState) {
  const root = new Group()
  root.name = 'Riviera · on foot'
  const marks = footprints(game.streets)
  const wash = swash(game.streets, marks.mesh)
  let rig: ReturnType<typeof model> | undefined
  let lastX = Infinity,
    lastZ = Infinity,
    lastYaw = 0,
    relocation = -1
  const inverse = new Quaternion(),
    euler = new Euler()
  let time = 0,
    phase = 0.2,
    speed = 0,
    spin = 0

  // The same horizontal ankle target drives both IK and the sand contact.
  // Sample at flat stance even when a long frame skips over that instant.
  let x = 0,
    z = 0,
    bearing = 0,
    f = 0,
    g = 1
  function targetXZ(
    s: number,
    travel: number,
    width: number,
    rock: number,
    walk: number,
    idle: number,
    frequency: number,
  ) {
    const reach = frequency > 0 ? Math.abs(speed) / frequency : 0
    const advance = reach * (travel + 0.053)
    const stepTime = (travel * (speed < -0.05 ? -1 : 1)) / Math.max(0.78, frequency)
    const pivot = clamp(-spin * stepTime, -0.59, 0.59)
    bearing = pivot - s * (0.115 - 0.067 * walk)
    f = Math.sin(bearing)
    g = Math.cos(bearing)
    x = Math.cos(pivot) * width + Math.sin(pivot * 0.5) * advance + f * rock
    z = -Math.sin(pivot) * width + Math.cos(pivot * 0.5) * advance + g * rock + s * 0.037 * idle
  }

  function update(dt: number, signedSpeed: number, turnRate: number, surface: Surface) {
    const dx = root.position.x - lastX,
      dz = root.position.z - lastZ
    const moved = Math.hypot(dx, dz)
    const reset = relocation !== game.relocation || moved > 6 * dt + 0.02 || dt < 0
    if (reset) {
      speed = spin = 0
      phase = 0.2
    }
    const step = clamp(dt, 0, 0.1)
    time += step
    speed = damp(speed, signedSpeed, 26, step)
    spin = damp(spin, clamp(turnRate, -4.2, 4.2), 11, step)
    const pace = Math.abs(speed),
      run = smooth(2.28, 5.5, pace)
    const stride = mix(1.73, 2.86, run)
    const walk = Math.min(1, pace / 2.3)
    const turn = Math.tanh(spin * 0.59),
      shuffle = Math.min(1, Math.abs(spin) * 0.64) * (1 - walk)
    const active = Math.max(walk, shuffle),
      motion = Math.max(walk, shuffle * 0.34)
    const frequency = Math.max(pace / stride, walk ** 0.5 * 1.18, shuffle * 1.09)
    const stance = mix(0.513, 0.268, run)
    const delta = step * frequency * (speed < -0.05 ? -1 : 1)
    const idle = 1 - active
    // At t=.14 the heel has settled and the toes have yet to push off,
    // even at full sprint. Half a cycle later the opposite shoe bears weight.
    const before = Math.floor((phase - 0.14) * 2)
    const after = Math.floor((phase + delta - 0.14) * 2)
    if (
      before !== after &&
      !reset &&
      dt <= 0.15 &&
      game.active &&
      game.walking &&
      !game.golf &&
      game.deck === undefined &&
      moved > 0.12 * dt &&
      pace > 0.2
    ) {
      const crossed = Math.max(before, after)
      const s = crossed % 2 ? -1 : 1
      const fraction = (crossed * 0.5 + 0.14 - phase) / delta
      const turn = root.rotation.y - lastYaw
      const yaw = lastYaw + fraction * Math.atan2(Math.sin(turn), Math.cos(turn))
      const sn = Math.sin(yaw),
        cs = Math.cos(yaw)
      targetXZ(s, 0.14 - stance * 0.5, s * (0.116 - 0.049 * walk), 0, walk, idle, frequency)
      const sx = sn * g + cs * f,
        sz = cs * g - sn * f
      const px = lastX + fraction * dx + cs * x + sn * z - sx * 0.065,
        pz = lastZ + fraction * dz + cs * z - sn * x - sz * 0.065
      marks.plant(game.time, px, pz, sx, sz, s, run)
      wash.plant(game.time - (1 - fraction) * dt, px, pz, sx, sz, 0.58 * walk + 0.42 * run)
    }
    lastX = root.position.x
    lastZ = root.position.z
    lastYaw = root.rotation.y
    relocation = game.relocation
    if (step > 0) phase = (phase + delta + 1) % 1
    marks.update(game.time, reset)
    wash.update(
      game.time,
      reset || !game.walking || !!game.golf || game.deck !== undefined,
      game.options?.lighting === 'night',
    )
    // The camera rig hides the entire tracks subtree in the car. A wet
    // plant can have a ripple alone, with no footprint draw underneath.
    marks.mesh.material.visible = marks.mesh.visible
    marks.mesh.visible ||= wash.mesh.visible
    if (!root.visible) return
    const { pelvis, spine, head, legs, shade } = (rig ??= model(root))
    const wave = tau * (phase - stance * 0.5),
      side = Math.cos(wave),
      swing = -Math.sin(wave)
    const breath = Math.sin(time * 1.69)
    const lean = 0.02 + 0.046 * walk + 0.14 * run
    const twist = motion * 0.104 * swing
    pelvis.position.x = 0.01 * idle * Math.sin(0.8 * time) + side * active * mix(0.028, 0.013, run)
    pelvis.position.z = 0.009 - 0.018 * run
    pelvis.rotation.set(-0.015, twist, active * 0.041 * side, 'YXZ')
    spine.rotation.set(
      -lean + 0.008 * breath,
      -twist * 2.17 + 0.17 * turn,
      -0.058 * side * active + 0.11 * turn * (0.25 + 0.75 * walk),
      'YXZ',
    )
    spine.position.y = 1.095 - hip + 0.0035 * breath
    head.rotation.set(
      lean * 0.69 - 0.024 + 0.011 * breath,
      twist + 0.26 * turn + idle * 0.057 * Math.sin(0.684 * time),
      -0.035 * turn + 0.012 * side * active,
      'YXZ',
    )

    const yaw = root.rotation.y,
      sn = Math.sin(yaw),
      cs = Math.cos(yaw)
    const height =
      mix(0.975, 0.938, motion) +
      0.0015 * breath * idle +
      motion * mix(0.027, -0.043, run) * Math.cos(wave * 2 + 0.35 * run)
    let maxHip = Infinity,
      support = 0,
      weight = 0
    for (let i = 0; i < legs.length; i++) {
      const { s, upper, elbow, wrist, socket, target, sole } = legs[i]
      const drive = s * swing
      upper.rotation.set(
        -0.146 - 0.16 * run - drive * motion * mix(0.43, 0.82, run) + 0.018 * breath,
        -s * (0.04 + 0.19 * run),
        s * (0.132 + 0.08 * run + 0.024 * drive * active),
        'ZXY',
      )
      elbow.rotation.x = 0.25 + 0.19 * walk + 0.97 * run - 0.074 * drive * motion
      wrist.rotation.set(-0.092 + 0.085 * drive * active, s * 0.146, -s * 0.054)
      socket.set(s * offset, 0, 0).applyQuaternion(pelvis.quaternion)
      socket.x += pelvis.position.x
      socket.z += pelvis.position.z

      // One cycle per full stride. Reverse playback starts from the toes.
      // The stance section is linear in travelled distance. Hermite return
      // retains the same velocity at take-off and at heel strike.
      const t = (phase + (s < 0 ? 0.5 : 0)) % 1
      const air = Math.max(0, (t - stance) / (1 - stance)),
        arch = Math.sin(Math.PI * air)
      const travel = t - stance * 0.5 - smooth(0, 1, air)
      const roll =
        walk *
        (mix(0.27, 0.13, run) * (1 - smooth(0, 0.13, t) + smooth(0.63, 0.95, air)) -
          mix(0.86, 1.08, run) * smooth(stance * 0.6, stance, t) * (1 - smooth(0.19, 0.79, air)) -
          run * 0.36 * Math.sin(Math.PI * smooth(0, 0.55, air)))
      const rock = ankle * Math.sin(roll) + (roll > 0 ? 0.066 : -0.199) * (1 - Math.cos(roll))
      const width = s * (0.116 - 0.049 * walk + 0.017 * arch * active)
      targetXZ(s, travel, width, rock, walk, idle, frequency)
      const wx = root.position.x + cs * x + sn * z,
        wz = root.position.z + cs * z - sn * x
      const sx = sn * g + cs * f,
        sz = cs * g - sn * f
      const ground = root.position.y
      // Track the heel, toe and both sides of the ball in world space.
      // Limit slope on stair edges, then lift until all probes clear.
      const heel = surface(wx + sx * 0.067, wz + sz * 0.067) - ground
      const toe = surface(wx - sx * 0.196, wz - sz * 0.196) - ground
      const left = surface(wx - sx * 0.075 - sz * 0.047, wz - sz * 0.075 + sx * 0.047) - ground
      const right = surface(wx - sx * 0.075 + sz * 0.047, wz - sz * 0.075 - sx * 0.047) - ground
      const incline = clamp((toe - heel) / 0.263, -0.36, 0.36),
        bank = clamp((right - left) / 0.094, -0.28, 0.28)
      const pitch = roll + Math.atan(incline),
        lateral = Math.atan(bank)
      // Project the sole profile onto the local ground normal. As the
      // foot rolls, support passes from heel to ball to upturned toe.
      const normal = Math.cos(pitch) + incline * Math.sin(pitch)
      const along = Math.sin(pitch) - incline * Math.cos(pitch)
      const cross = bank * Math.cos(lateral) - normal * Math.sin(lateral)
      const up = normal * Math.cos(lateral) + bank * Math.sin(lateral)
      const base = (ankle + 0.00035) * up + 0.048 * Math.abs(cross)
      const surfaceY = (left + right) * 0.5 - 0.075 * incline
      const toeY = toe - 0.196 * incline,
        heelY = heel + 0.067 * incline
      const lift = arch * arch * (walk * mix(0.069, 0.324, run) + shuffle * 0.064)
      const floor = Math.max(
        heelY + 0.067 * along,
        heelY + 0.073 * along - 0.008 * up,
        surfaceY - 0.075 * along,
        toeY - 0.167 * along,
        toeY - 0.198 * along - 0.008 * up,
        toeY - 0.21 * along - 0.017 * up,
      )
      target.set(x, base + floor + lift, z)
      sole.setFromEuler(euler.set(pitch, bearing, lateral, 'YXZ'))
      const strength = 1 - smooth(0, 0.115, lift)
      weight += strength
      support += strength * surfaceY
      shade.place(i, x, surfaceY, z, bearing, incline, bank, lift + 0.056 * Math.abs(roll))
      const available = (femur + tibia - 0.002) ** 2 - (x - socket.x) ** 2 - (z - socket.z) ** 2
      maxHip = Math.min(maxHip, target.y - socket.y + Math.sqrt(Math.max(0, available)))
    }
    pelvis.position.y = Math.min(maxHip, height + support / Math.max(1, weight))
    inverse.copy(pelvis.quaternion).invert()
    for (const { thigh, shin, foot, target, socket, sole } of legs) {
      const dx = target.x - socket.x,
        dy = pelvis.position.y + socket.y - target.y,
        dz = target.z - socket.z
      const length = Math.sqrt(dx * dx + dy * dy + dz * dz)
      const flex = Math.acos(clamp((length * length - femur * femur - tibia * tibia) / (2 * femur * tibia), -1, 1))
      const bend = Math.atan2(tibia * Math.sin(flex), femur + tibia * Math.cos(flex))
      const angle = Math.atan2(-dz, Math.sqrt(dx * dx + dy * dy)) + bend
      thigh.quaternion.setFromEuler(euler.set(angle, 0, Math.atan2(dx, dy), 'ZXY'))
      shin.quaternion.setFromAxisAngle(axisX, -flex)
      foot.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert().multiply(sole)
      thigh.quaternion.premultiply(inverse)
    }
  }
  return { root, update, tracks: marks.mesh, prepareTracks: marks.prepare }
}
