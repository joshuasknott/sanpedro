import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, InstancedMesh, Matrix4, Vector3 } from 'three'
import { contactHeight } from '../src/azahar/floor.ts'
import { axles } from '../src/car/body.ts'
import { createCar } from '../src/car/index.ts'
import { contact, Suspension } from '../src/car/suspension.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
function fixture() {
  const car = createCar()
  const root = new Group()
  root.add(car.root)

  function instances(name: string) {
    const mesh = car.root.getObjectByName(name)
    assert.ok(mesh instanceof InstancedMesh)
    return mesh
  }
  const tyres = instances('Tyres')
  const alloys = instances('Alloys and discs')
  const brakes = instances('Calipers')
  return { root, car, tyres, alloys, brakes }
}

test('a parked car can settle and reset without spinning the brakes or losing the wheel offsets', () => {
  const { car, tyres, alloys, brakes } = fixture()
  const travel = [0, 0, 0, 0]
  const update = () => car.update(0, 0, 0.15, false, false, false, 0, travel)
  update()
  const start = brakes.instanceMatrix.array.slice()
  travel[0] = 0.019
  travel[3] = -0.04
  update()
  for (let i = 0; i < 4; i++) {
    const offset = 16 * i + 13
    assert.ok(Math.abs(brakes.instanceMatrix.array[offset] - start[offset] - travel[i]) < 1e-6)
    assert.equal(tyres.instanceMatrix.array[offset], brakes.instanceMatrix.array[offset])
  }
  assert.deepEqual(tyres.instanceMatrix.array, alloys.instanceMatrix.array)
  const version = brakes.instanceMatrix.version
  const tyreVersion = tyres.instanceMatrix.version
  update()
  assert.equal(tyres.instanceMatrix.version, tyreVersion)
  car.update(0.05, 4, 0.15, false, false, false, 0, travel)
  assert.equal(brakes.instanceMatrix.version, version)
  assert.ok(tyres.instanceMatrix.version > tyreVersion)
  car.update(0, 0, 0.15, false, false)
  assert.deepEqual(brakes.instanceMatrix.array, start)
})

test('the driver camera retains the surveyed plane while the body follows the tyre contact patches', () => {
  const pose = { x: -1447.727, z: 982.293, yaw: 2.244094, steer: 0 }
  const plane = contact(streets, pose)
  assert.ok(Math.abs(plane.height + 1.109 - 26.353) < 0.001)
  assert.ok(Math.abs(plane.roll - 0.05749) < 0.0001)
  const state = new Suspension()
  state.update(streets, pose, plane, 0, 0, 1 / 60, true)
  assert.ok(Math.abs(state.roll - plane.roll) < 0.002)
  assert.deepEqual(plane, contact(streets, pose))
  // Relocation snaps to the new bank even if no simulation time elapsed.
  const flat = { x: -1429.026586, z: 969.921733, yaw: 2.15105, steer: -0.314 }
  const next = contact(streets, flat)
  const before = { ...next }
  state.update(streets, flat, next, 0, 0, 0, true)
  const fresh = new Suspension()
  fresh.update(streets, flat, next, 0, 0, 0, true)
  assert.deepEqual(state, fresh)
  assert.deepEqual(next, before)
})

test('loaded tread stays planted on level paving, the granite rim and the angled Calle 16 kerb', () => {
  const { car, root, tyres } = fixture()
  const point = new Vector3(),
    matrix = new Matrix4()
  const vertices = tyres.geometry.getAttribute('position')
  // Level court, front left straddling the rim, then front right on the apron.
  const kerb = { x: -1422.256382, z: 963.218374, yaw: 2.834865, steer: -0.440042 }
  for (const p of [
    { x: -1436.379551, z: 974.948266, yaw: 2.2, steer: 0 },
    { x: -1430.722457, z: 970.629393, yaw: -1.117763, steer: 0.085282 },
    kerb,
  ]) {
    const road = contact(streets, p)
    const suspension = new Suspension()
    suspension.update(streets, p, road, 0, 0, 0, true)
    root.position.set(p.x, road.height + 0.012, p.z)
    root.rotation.set(road.pitch, p.yaw, road.roll, 'YXZ')
    car.root.position.y = suspension.lift
    car.root.rotation.set(suspension.pitch - road.pitch, 0, suspension.roll - road.roll)
    car.update(0, 0, p.steer, false, false, false, 0, suspension.travel)
    root.updateMatrixWorld()
    for (let i = 0; i < 4; i++) {
      const axle = axles[i >> 1]
      tyres.getMatrixAt(i, matrix)
      assert.ok(matrix.elements[13] - axle.radius < axle.gap - 0.01)
      matrix.premultiply(car.root.matrixWorld)
      let lowest = Infinity,
        shoulder = Infinity
      for (let j = 0; j < vertices.count; j++) {
        point.fromBufferAttribute(vertices, j).applyMatrix4(matrix)
        if (point.y > road.height + 0.18) continue
        const gap = point.y - contactHeight(streets, point.x, point.z)
        lowest = Math.min(lowest, gap)
        if (vertices.getX(j) > 0.07) shoulder = Math.min(shoulder, gap)
      }
      if (i === 1 && p === kerb)
        assert.ok(shoulder > -0.003 && shoulder < -0.001, `front right shoulder: ${shoulder}`)
      assert.ok(lowest > -0.003 && lowest < 0, `wheel ${i} at ${p.x}: gap ${lowest}`)
    }
  }
})

test('body roll stays smooth as a tyre leaves the raised paving', () => {
  const state = new Suspension()
  const yaw = 2.15105
  let raw = 0,
    visual = 0,
    last = 0
  // Replay the 1.9 m/s right tyre crossing with the camera's four samples unchanged.
  for (let i = -12; i <= 12; i++) {
    const p = {
      x: -1429.026586 - (Math.sin(yaw) * i * 1.9) / 60,
      z: 969.921733 - (Math.cos(yaw) * i * 1.9) / 60,
      yaw,
      steer: -0.314,
    }
    const road = contact(streets, p)
    const prior = state.roll
    state.update(streets, p, road, 0, 0, 1 / 60, i === -12)
    if (i > -12) {
      raw = Math.max(raw, Math.abs(road.roll - last))
      visual = Math.max(visual, Math.abs(state.roll - prior))
    }
    last = road.roll
  }
  assert.ok(raw > 0.015, 'route missed the raised edge')
  assert.ok(visual < 0.007, 'abrupt body roll')
})
