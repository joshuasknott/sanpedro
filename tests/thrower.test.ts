import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Quaternion, SkinnedMesh, Vector3 } from 'three'
import { createThrower } from '../src/skim/thrower.ts'
import { release } from '../src/skim/types.ts'
import { ankle } from '../src/walker/rig.ts'

function rig(surface: (x: number, z: number) => number = () => 0) {
  const { root, update } = createThrower(surface)
  const stone = new Vector3()
  const body = root.children.find((child) => child instanceof SkinnedMesh)!
  const bone = (name: string) => body.skeleton.getBoneByName(name)!
  const position = (name: string) => bone(name).getWorldPosition(new Vector3())
  // Measure the hand itself, including when the flight owns the stone.
  function pose(power: number, swing: number | null, clock = 3) {
    update(power, swing, clock, stone)
    return bone('Right wrist').localToWorld(new Vector3(-0.036, -0.1, -0.017))
  }
  return { root, stone, bone, position, pose }
}

test('the stone stays in the glove and leaves through the flight origin along the aim line', () => {
  const { root, stone, pose } = rig(() => 2.3)
  root.position.set(13, 2.3, -27)
  for (const yaw of [0, -2.52, 1.21]) {
    root.rotation.y = yaw
    const origin = root.localToWorld(new Vector3().copy(release))
    const aim = new Vector3(0, 0, -1).applyQuaternion(root.quaternion)
    let speed = 0
    for (const power of [0, 0.4, 0.8, 1]) {
      const ready = pose(power, null)
      assert.ok(ready.distanceTo(pose(power, -0.18)) < 1e-8)
      for (const t of [null, -0.12, -0.07, -0.015]) assert.ok(pose(power, t).distanceTo(stone) < 1e-8)
      const before = pose(power, -0.001)
      assert.ok(pose(power, 0).distanceTo(origin) < 1e-8)
      const after = pose(power, 0.001)
      assert.ok(stone.distanceTo(origin) < 1e-8)
      const incoming = origin.clone().sub(before).multiplyScalar(1000)
      const outgoing = after.sub(origin).multiplyScalar(1000)
      assert.ok(incoming.angleTo(aim) < 0.02 && outgoing.angleTo(aim) < 0.02)
      assert.ok(incoming.distanceTo(outgoing) < 0.3)
      assert.ok(incoming.length() > Math.max(6, speed))
      speed = incoming.length()
    }
  }
})

test('both soles and their contact shadows follow sloping sand throughout the throw', () => {
  const ground = (x: number, z: number) => 0.14 * x - 0.09 * z
  const { root, bone, pose } = rig(ground)
  root.position.set(-4, ground(-4, 12), 12)
  root.rotation.y = -2.45
  const shade = root.getObjectByName('Shoe contact') as Mesh
  const gap = (p: Vector3) => p.y - ground(p.x, p.z)
  const soles = () =>
    ['Left foot', 'Right foot'].flatMap((foot) =>
      [
        [0, 0.051],
        [-0.035, -0.12],
        [0.035, -0.12],
      ].map(([x, z]) => bone(foot).localToWorld(new Vector3(x, -ankle - 0.00035, z))),
    )
  pose(0, null)
  const planted = soles()
  for (const p of planted) assert.ok(Math.abs(gap(p)) < 1e-7)
  for (const power of [0, 0.5, 1]) {
    for (const t of [null, -0.18, -0.09, 0, 0.09, 0.3, 0.61, 1.2, 8]) {
      pose(power, t, 1 + (t ?? 0))
      soles().forEach((p, i) => assert.ok(p.distanceTo(planted[i]) < 1e-7))
      const points = shade.geometry.getAttribute('position')
      for (let i = 0; i < points.count; ++i) {
        const p = shade.localToWorld(new Vector3().fromBufferAttribute(points, i))
        assert.ok(Math.abs(gap(p) - 0.006) < 1e-6)
      }
    }
  }
})

test('the hips lead, the arms counterbalance and the throwing arm extends then relaxes', () => {
  const { pose, position } = rig()
  const ready = pose(0, null)
  const loaded = pose(1, null)
  assert.ok(loaded.z - ready.z > 0.75 && position('Left wrist').z < -0.45)
  assert.ok(position('Pelvis').z > 0.07 && position('Pelvis').x > 0.05)
  pose(1, -0.09)
  assert.ok(position('Pelvis').z < 0.03 && position('Right arm').z > 0.08)
  pose(1, 0)
  const reach = () => position('Right wrist').distanceTo(position('Right arm'))
  const atRelease = reach()
  assert.ok(pose(1, 0.04).z < -0.72 && reach() > atRelease + 0.03)
  assert.ok(position('Pelvis').z < -0.1 && position('Pelvis').x < -0.065)
  assert.ok(pose(1, 0.19).x < -0.2 && position('Left wrist').z > 0.05)
  assert.ok(pose(1, 8).y < 0.88 && position('Pelvis').y > 0.89)
  assert.ok(ready.distanceTo(pose(0, null)) < 1e-8)
})

test('the head tracks the water and neither elbows nor knees flip during the swing', () => {
  const { pose, bone } = rig()
  const forward = new Vector3(0, 0, -1)
  const neutral = new Quaternion()
  const joints = ['Right arm', 'Right elbow', 'Right wrist', 'Left arm', 'Left elbow', 'Left shin', 'Right shin']
  for (const power of [0, 0.35, 0.8, 1]) {
    let previous: Quaternion[] | undefined
    for (let tick = -21; tick <= 144; tick++) {
      pose(power, tick / 120, 5 + tick / 120)
      const gaze = forward.clone().applyQuaternion(bone('Head').getWorldQuaternion(new Quaternion()))
      assert.ok(gaze.angleTo(forward) < 0.23 && gaze.y < 0)
      for (const name of ['Right elbow', 'Left elbow', 'Left shin', 'Right shin']) {
        const flex = bone(name).quaternion.angleTo(neutral)
        assert.ok(flex > 0.15 && flex < 2.2, name)
      }
      const current = joints.map((name) => bone(name).getWorldQuaternion(new Quaternion()))
      if (previous) {
        for (let i = 0; i < joints.length; ++i)
          assert.ok(previous[i].angleTo(current[i]) < 0.37, joints[i] + ' flipped at tick ' + tick)
      }
      previous = current
    }
  }
})
