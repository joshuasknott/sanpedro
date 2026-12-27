import assert from 'node:assert/strict'
import test from 'node:test'
import type { InstancedBufferGeometry, Mesh } from 'three'
import { axles } from '../src/car/body.ts'
import { createEffects } from '../src/effects/index.ts'
import { Streets } from '../src/world/town.ts'
import { straight } from './fixture.ts'

const height = (x: number, z: number) => 12 + x * 0.04 - z * 0.06

function drive(speed: number, kind = 1) {
  const { street, car } = straight()
  const streets = new Streets(street.data, street.terrain, new Int16Array())
  let samples = 0
  streets.index!.sample = (x, z, hit) => {
    samples++
    if (hit) hit.kind = kind
    return height(x, z)
  }
  const { root, update } = createEffects(streets)
  const [rubber, wake, grit] = root.children as Mesh<InstancedBufferGeometry>[]
  car.speed = speed
  car.vz = -speed
  function frame(dt: number, wet?: boolean) {
    car.z += car.vz * dt
    update(car, dt, false, 0, false, wet)
  }
  return { car, streets, frame, update, rubber, wake, grit, samples: () => samples }
}

test('rolling water trails the tyres on sloped asphalt in either direction and freezes on pause', () => {
  for (const speed of [18, -9]) {
    const { car, frame, wake, samples, update } = drive(speed)
    frame(0)
    frame(0.25, true)
    const {
      attributes: { origin, tint },
      instanceCount,
    } = wake.geometry
    assert.ok(wake.visible && instanceCount > 4)
    const sides = new Set()
    for (let i = 0; i < instanceCount; i++) {
      const x = origin.getX(i),
        z = origin.getZ(i)
      sides.add(Math.sign(x))
      assert.ok((z - car.z - axles[1].z) * Math.sign(speed) > 0)
      const clearance = origin.getY(i) - height(x, z)
      assert.ok(clearance > 0 && clearance < 0.4)
      assert.ok(origin.getW(i) < 0.8 && tint.getW(i) < 0.28)
    }
    assert.equal(sides.size, 2)
    assert.ok(Math.abs(origin.getZ(0) - car.z - axles[1].z) > Math.abs(speed) * 0.15)
    const before = samples(),
      positions = origin.array.slice()
    frame(0, true)
    assert.equal(samples(), before)
    assert.deepEqual(origin.array, positions)
    car.speed = car.vz = 0
    frame(0.25, true)
    frame(0.25, true)
    assert.equal(wake.visible, false)
    car.speed = speed
    car.vz = -speed
    frame(0.1, true)
    assert.ok(wake.visible)
    car.z += 100
    update(car, 0, false, 1, false, true)
    assert.equal(wake.visible, false)
  }
})

test('rain replaces skid smoke and dirt with speed- and slip-dependent spray only on loaded asphalt', () => {
  function rolling(speed: number, slip = 0, kind = 1) {
    const rig = drive(speed, kind)
    rig.car.slip = slip
    for (let i = 0; i < 30; i++) rig.frame(1 / 60, true)
    assert.ok(!rig.rubber.visible && !rig.grit.visible)
    return rig.wake.visible ? rig.wake.geometry.instanceCount : 0
  }
  assert.equal(rolling(2), 0)
  assert.equal(rolling(20, 1, 8), 0)
  const cruise = rolling(12)
  assert.ok(cruise > 0 && rolling(30, 0, 6) > cruise && rolling(12, 1) > cruise)

  const { streets, frame, wake, car, rubber, samples } = drive(18)
  frame(0.1)
  assert.equal(samples(), 0)
  assert.equal(wake.visible, false)
  car.slip = 1
  frame(0.1)
  assert.ok(wake.visible && rubber.visible)
  // Raise only the left front sample to unload the left rear.
  streets.surface = (x, z) => height(x, z) + (x < 0 ? 0.28 : 0)
  frame(0.1, true)
  assert.ok(wake.visible && !rubber.visible)
  for (let i = 0; i < wake.geometry.instanceCount; i++) assert.ok(wake.geometry.attributes.origin.getX(i) > 0)
})
