import assert from 'node:assert/strict'
import test from 'node:test'
import { DataTexture, InstancedMesh, Matrix4 } from 'three'
import { Grid } from '../src/math.ts'
import { clearingCars } from '../src/mouth/parking.ts'
import { courtCars } from '../src/pasaje/parkingSite.ts'
import { playaCars } from '../src/playa/parkingSite.ts'
import { renderer } from '../src/traffic/render.ts'
import { models, type Car } from '../src/traffic/vehicles.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const cars = [...courtCars, ...playaCars, ...clearingCars]
const grid = new Grid<Car>(135)
for (const car of cars) grid.add(car.pose.x, car.pose.z, car, 225)
const { root, update } = renderer(streets, grid)

test('Calle 3 uses a single opaque cabin mask across the three instanced glass batches', () => {
  update(-483.24, 1204.12, [], 225, 100, false, 0)
  const masks = new Set<DataTexture>()
  for (const model of models) {
    const glass = root.getObjectByName(model.name + ' • lunas')
    assert.ok(glass instanceof InstancedMesh && glass.count > 0)
    const { map, transparent } = glass.material
    assert.ok(map instanceof DataTexture && !transparent)
    masks.add(map)
    const uv = glass.geometry.getAttribute('uv')
    let windscreen = false,
      side = false
    for (let i = 0; i < uv.count; i++) {
      const v = uv.getY(i)
      if (v > 0 && v < 0.5) windscreen = true
      if (v > 0.5) side = true
    }
    assert.ok(windscreen && side)
  }
  assert.equal(masks.size, 1)
})

test('each detailed wheel sits on the surveyed ground across the court, Playa and river lots', () => {
  const wheels = root.getObjectByName('Llantas')
  assert.ok(wheels instanceof InstancedMesh)
  const matrix = new Matrix4()
  for (const { pose, kind } of cars) {
    // Centre on this car so its four wheels occupy the first four instances.
    update(pose.x, pose.z, [], 225, 100, false, 0)
    assert.ok(wheels.count >= 4)
    for (let i = 0; i < 4; i++) {
      wheels.getMatrixAt(i, matrix)
      const [x, y, z] = matrix.elements.slice(12)
      const gap = y - models[kind].tyre - streets.surface(x, z)
      assert.ok(gap >= -0.012 && gap <= 0.001)
    }
  }
})
