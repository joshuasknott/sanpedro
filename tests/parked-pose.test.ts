import assert from 'node:assert/strict'
import test from 'node:test'
import type { InstancedMesh } from 'three'
import { Grid } from '../src/math.ts'
import { Driver } from '../src/traffic/flow.ts'
import { renderer } from '../src/traffic/render.ts'
import { network } from '../src/traffic/routes.ts'
import { models, vehicle, type Car } from '../src/traffic/vehicles.ts'
import { Streets } from '../src/world/town.ts'
import { road, town } from './fixture.ts'

test('parking reuses separate wheel planes on either side of 72 m, even at the same mesh detail', () => {
  const base = town([])
  const streets = new Streets(base.data, base.terrain, new Int16Array())
  let near = 0,
    far = 0
  streets.surface = (x, z) => {
    near++
    return 2 + x * 0.05 + z * 0.02
  }
  streets.height = (x, z) => {
    far++
    return 1 - x * 0.03
  }
  const cars = new Grid<Car>(135)
  const car = vehicle({ x: 0, z: 0, dx: 0.6, dz: 0.8 }, () => 0, false)
  cars.add(0, 0, car, 225)
  const { root, update } = renderer(streets, cars)
  const body = root.getObjectByName(models[car.kind].name) as InstancedMesh
  function draw(distance: number) {
    update(distance, 0, [], 225, 160, false, 0)
    assert.equal(body.count, 1)
    return body.instanceMatrix.array.slice(0, 16)
  }
  const surface = draw(71.99)
  const terrain = draw(72)
  assert.equal(surface[13], 2)
  assert.equal(terrain[13], Math.fround(1.135))
  assert.deepEqual(draw(0), surface)
  assert.deepEqual(draw(73), terrain)
  assert.deepEqual([near, far], [4, 4])
})

test('a driver resamples all four wheels as its path moves', () => {
  const streets = town([road([0, 0, 300, 0, 300, 300, 0, 300, 0, 0])])
  const driver = new Driver(network(streets).at(0, 0)[0], 1, 0)
  const { root, update } = renderer(streets, new Grid<Car>(135))
  const body = root.getObjectByName(models[driver.car.kind].name) as InstancedMesh
  let samples = 0
  streets.height = (x) => {
    samples++
    return x
  }
  for (const x of [2, 3]) {
    driver.path.x = x
    update(x, driver.path.z, [driver], 225, 100, false, 0)
    assert.equal(body.instanceMatrix.array[13], x)
  }
  assert.equal(samples, 8)
})
