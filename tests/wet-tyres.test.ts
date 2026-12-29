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

test('high-speed water remains connected at low frame rates without filling the particle pool', () => {
  const { car, frame, wake } = drive(47)
  frame(0)
  for (let i = 0; i < 10; i++) frame(0.1, true)
  const {
    attributes: { origin },
    instanceCount,
  } = wake.geometry
  assert.ok(instanceCount < origin.count)
  for (const side of [-1, 1]) {
    const samples = []
    for (let i = 0; i < instanceCount; i++) {
      const back = origin.getZ(i) - car.z - axles[1].z
      if (Math.sign(origin.getX(i)) === side && back < 5) samples.push(back)
    }
    samples.sort((a, b) => a - b)
    assert.ok(samples.length > 13)
    assert.ok(samples[0] > 0 && samples[0] < 0.53)
    for (let j = 1; j < samples.length; j++) assert.ok(samples[j] - samples[j - 1] < 0.49)
  }
})

test('a wet wake dims at night, with local red spill when the brakes engage', () => {
  function sample(brake: boolean, night: boolean) {
    const { car, wake, update } = drive(33)
    car.braking = brake
    for (let j = 0; j < 8; j++) {
      car.z += car.vz / 60
      update(car, 1 / 60, night, 1, false, true, night)
    }
    const {
      attributes: { tint, motion },
      instanceCount: n,
    } = wake.geometry
    assert.ok(n > 10)
    for (let i = 0; i < n; i++) assert.ok(motion.getZ(i) <= -1 && motion.getZ(i) >= -2)
    return [tint.getX(n - 1), tint.getX(0), tint.getY(n - 1)]
  }
  const light = sample(false, false),
    dark = sample(false, true),
    brake = sample(true, true)
  assert.ok(dark[2] < light[2] * 0.25)
  assert.ok(brake[0] > dark[0] && brake[0] > brake[1])
  assert.equal(brake[2], dark[2])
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
