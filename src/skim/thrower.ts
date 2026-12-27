import { Euler, Group, Matrix4, Quaternion, Vector3 } from 'three'
import type { Bone } from 'three'
import { mix, smooth } from '../car/geometry.ts'
import { clamp } from '../math.ts'
import { contact } from '../walker/contact.ts'
import { ankle, dress, hip, knee } from '../walker/rig.ts'
import { release } from './types.ts'

const down = new Vector3(0, -1, 0)
const axisX = new Vector3(1, 0, 0)
// Between the curled index finger and the thumb of the driver's glove.
const grip = new Vector3(-0.036, -0.1, -0.017)

export function createThrower(surface: (x: number, z: number) => number) {
  const root = new Group()
  const { body, pelvis, spine, head, pair } = dress()
  const shade = contact()
  root.name = 'Riviera · stone skipping'
  root.add(body, shade.mesh)
  const legs = pair.map(({ s, thigh, shin, foot }) => ({
    thigh,
    shin,
    foot,
    x: s * 0.215,
    z: s * 0.226,
    bearing: s < 0 ? 0.08 : -0.84,
    socket: new Vector3(),
    target: new Vector3(),
    sole: new Quaternion(),
  }))
  const [left, right] = pair
  const euler = new Euler(),
    frame = new Matrix4()
  const xAxis = new Vector3(),
    yAxis = new Vector3(),
    back = new Vector3()
  const rotation = new Quaternion()

  // Both the arms and legs hang along -Y in the bind pose. Orient a frame
  // down the reach, then fold in its sagittal plane. Knees bend towards
  // the toes, elbows away from the chest. Keep the original bone lengths.
  function bend(
    upper: Bone,
    lower: Bone,
    parent: Quaternion,
    start: Vector3,
    end: Vector3,
    length: number,
    direction: -1 | 1,
  ) {
    yAxis.subVectors(start, end)
    const distance = yAxis.length(),
      a = -lower.position.y
    yAxis.normalize()
    xAxis.crossVectors(yAxis, back).normalize()
    back.crossVectors(xAxis, yAxis)
    const flex = Math.acos(clamp((distance ** 2 - a ** 2 - length ** 2) / (2 * a * length), -1, 1))
    const angle = Math.atan2(length * Math.sin(flex), a + length * Math.cos(flex))
    upper.quaternion
      .copy(parent)
      .invert()
      .multiply(rotation.setFromRotationMatrix(frame.makeBasis(xAxis, yAxis, back)))
    upper.rotateX(direction * angle)
    lower.quaternion.setFromAxisAngle(axisX, -direction * flex)
  }

  function plant() {
    const yaw = root.rotation.y,
      sn = Math.sin(yaw),
      cs = Math.cos(yaw)
    for (let i = 0; i < legs.length; i++) {
      const { x, z, bearing, socket, target, thigh, sole } = legs[i]
      const wx = root.position.x + cs * x + sn * z,
        wz = root.position.z + cs * z - sn * x
      const sx = Math.sin(yaw + bearing),
        sz = Math.cos(yaw + bearing)
      const ground = root.position.y
      const heel = surface(wx + sx * 0.067, wz + sz * 0.067) - ground
      const toe = surface(wx - sx * 0.196, wz - sz * 0.196) - ground
      const left = surface(wx - sx * 0.075 - sz * 0.047, wz - sz * 0.075 + sx * 0.047) - ground
      const right = surface(wx - sx * 0.075 + sz * 0.047, wz - sz * 0.075 - sx * 0.047) - ground
      const pitch = clamp((toe - heel) / 0.263, -0.36, 0.36)
      const bank = clamp((right - left) / 0.094, -0.28, 0.28)
      const floor = Math.max(heel + 0.067 * pitch, toe - 0.196 * pitch, 0.5 * (left + right) - 0.075 * pitch)
      sole.setFromEuler(euler.set(Math.atan(pitch), bearing, Math.atan(bank / Math.hypot(1, pitch)), 'YXZ'))
      target.set(0, ankle + 0.00035, 0).applyQuaternion(sole)
      target.x += x
      target.y += floor
      target.z += z
      shade.place(i, x, floor, z, bearing, pitch, bank, 0)

      // Even the downhill leg keeps a little flex as the weight crosses.
      socket.copy(thigh.position).applyQuaternion(pelvis.quaternion)
      socket.x += pelvis.position.x
      socket.z += pelvis.position.z
      const rise = (hip - ankle - 0.004) ** 2 - (socket.x - target.x) ** 2 - (socket.z - target.z) ** 2
      pelvis.position.y = Math.min(pelvis.position.y, target.y - socket.y + Math.sqrt(Math.max(0, rise)))
    }
    for (const { socket, target, thigh, shin, foot, bearing, sole } of legs) {
      socket.y += pelvis.position.y
      back.set(Math.sin(bearing), 0, Math.cos(bearing))
      bend(thigh, shin, pelvis.quaternion, socket, target, knee - ankle, 1)
      foot.quaternion
        .copy(pelvis.quaternion)
        .multiply(thigh.quaternion)
        .multiply(shin.quaternion)
        .invert()
        .multiply(sole)
    }
  }

  const chest = new Quaternion(),
    shoulder = new Vector3(),
    hand = new Vector3(),
    forearm = new Vector3()
  function update(charge: number, swing: number | null, clock: number, stone: Vector3) {
    const t = swing ?? -0.18
    const power = smooth(0, 1, charge)
    const wind = mix(power, 1, 0.26 * smooth(-0.18, -0.105, t))
    const effort = 0.5 + 0.5 * power
    const shift = smooth(-0.18, 0.04, t)
    const turn = smooth(-0.105, 0.096, t)
    const settle = smooth(0.21, 1.06, t)
    const breath = Math.sin(clock * 1.78) * (1 - shift + settle)
    // Drive off the right leg first. The belt leads the shoulders, which
    // continue rotating over the front foot after the stone has left.
    function pose(ready: number, loaded: number, finish: number, phase: number, rest = ready) {
      return mix(mix(mix(ready, loaded, wind), finish, phase), rest, settle)
    }
    pelvis.position.set(
      pose(0, 0.081, -0.091, shift, -0.024),
      pose(0.909, 0.821, 0.822, shift, 0.919) + 0.003 * breath,
      pose(0, 0.095, -0.128, shift, -0.037),
    )
    pelvis.rotation.set(-0.057, pose(-0.33, -0.72, 0.24, shift, -0.2), 0, 'YXZ')
    plant()
    const yaw = pose(-0.38, -1.12, 0.62, turn, -0.17)
    const lean = pose(0.093, 0.185, 0.324, turn, 0.058)
    const dip = pose(0.04, 0.205, 0.018, smooth(-0.08, 0.18, t), 0.01)
    chest.setFromEuler(euler.set(-lean + 0.009 * breath, yaw, -dip, 'ZXY'))
    spine.quaternion.copy(pelvis.quaternion).invert().multiply(chest)
    // Counter the turn at the neck and follow the skips out to sea.
    head.rotation.set(-0.145 + 0.082 * smooth(0, 1.8, t) + 0.008 * breath, yaw * 0.1, -dip * 0.24, 'YXZ')
    head.quaternion.premultiply(rotation.copy(chest).invert())

    // Reach towards the mark with the left arm, then draw the elbow in
    // past the ribs as the throwing shoulder comes through.
    const pull = smooth(-0.154, 0.066, t)
    left.upper.rotation.set(
      pose(0.08, -0.54, -0.67, pull, -0.12) + 0.015 * breath,
      0.22,
      pose(-0.36, -1.595, -0.36, pull, -0.16),
      'ZXY',
    )
    left.elbow.rotation.x = pose(0.72, 0.36, 1.22, pull, 0.28)
    left.wrist.rotation.set(-0.09, -0.26, 0.07)

    // Accelerate through release with matching velocity on both sides
    // of zero. The fingers sweep out, cross the chest, then drop back.
    const u = clamp((t + 0.117) / 0.117)
    const cast = smooth(0, 1, u)
    const across = smooth(0, 0.185, t)
    const drop = smooth(0.225, 0.92, t)
    const speed = 14.5 * effort
    const sweep = Math.sin(Math.PI * wind)
    hand.set(
      mix(0.32 + 0.218 * wind + 0.17 * sweep, release.x, cast) + 0.088 * Math.sin(Math.PI * u) ** 2,
      mix(1.081 + 0.079 * wind + breath * 0.008, release.y, cast),
      mix(-0.332 + 0.827 * wind, release.z, cast) + speed * 0.117 * u * u * (1 - u),
    )
    hand.x -= 0.844 * effort * across
    hand.y += 0.304 * effort * across
    const reach = 0.34 + 0.097 * effort
    hand.z -= reach * (1 - (1 - clamp((t * speed) / (3 * reach))) ** 3) - 0.125 * effort * across
    hand.x = mix(hand.x, 0.264, drop) + 0.108 * Math.sin(Math.PI * drop)
    hand.y = mix(hand.y, 0.811 + 0.006 * breath, drop)
    hand.z = mix(hand.z, -0.097, drop) - 0.155 * Math.sin(Math.PI * drop)

    // Solve all the way to the pinch, including the cock and snap of the
    // wrist. Treat the forearm and glove as one link, then undo its offset.
    const snap = smooth(-0.058, 0.045, t)
    right.wrist.rotation.set(mix(-0.28 + 0.63 * snap, -0.09, drop), -0.33 + 0.61 * snap, -0.09)
    shoulder.copy(spine.position).applyQuaternion(pelvis.quaternion).add(pelvis.position)
    shoulder.add(back.copy(right.upper.position).applyQuaternion(chest))
    forearm.copy(grip).applyQuaternion(right.wrist.quaternion).add(right.wrist.position)
    const tuck = smooth(0, 0.135, t) * (1 - drop)
    back.set(0.27 + 0.63 * tuck, -0.41 - 0.39 * tuck, 1 - 0.97 * tuck).applyQuaternion(chest)
    bend(right.upper, right.elbow, chest, shoulder, hand, forearm.length(), -1)
    right.elbow.quaternion.multiply(rotation.setFromUnitVectors(forearm.normalize(), down))
    if (t <= 0) right.wrist.localToWorld(stone.copy(grip))
  }
  return { root, update }
}
