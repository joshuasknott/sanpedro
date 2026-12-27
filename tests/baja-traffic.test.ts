import assert from 'node:assert/strict'
import test from 'node:test'
import { distance } from '../src/math.ts'
import { foot, tables } from '../src/roads/tables.ts'
import { Driver, Flow } from '../src/traffic/flow.ts'
import { network } from '../src/traffic/routes.ts'
import { models } from '../src/traffic/vehicles.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const middle = tables.find((t) => t.node === 784845808)!
const starts = network(streets)
  .at(middle.x, middle.z)
  .filter((a) => a.lane.road.id === middle.road)
  .sort((a, b) => a.x - b.x)

test('Calle 16 uses the centre of its single lane and distributes arrivals along the villa frontage', () => {
  assert.equal(starts.length, 4)
  for (const [i, start] of starts.entries()) {
    const { x, z, dx, dz, road } = start.lane
    assert.equal(road.width, 4.5)
    assert.ok(road.one)
    const { path } = new Driver(start, 1, 0)
    assert.ok(Math.abs((path.x - x) * dz - (path.z - z) * dx) < 0.01)
    assert.ok(path.dx * dx + path.dz * dz > 0.99)
    if (i) assert.ok(distance(start, starts[i - 1]) > 65)
  }
  const villas = { x: -1310.506, z: 1093.516 }
  assert.ok(starts.some((a) => distance(a, villas) < 50 && a.x > villas.x))
})

test('drivers brake before the ramp, carry both axles over the table and resume residential speed', () => {
  const driver = new Driver(starts[0], 1, 0)
  const reach = foot + models[driver.car.kind].axle
  let lit = false,
    samples = 0,
    resumed = false
  for (let i = 0; i < 450; i++) {
    driver.plan(i / 10)
    // Six display frames between speed decisions. Lamps must not blink at 10 Hz.
    for (let j = 0; j < 6; j++) {
      const before = driver.speed
      driver.move(1 / 60)
      const p = driver.path
      const along = (p.x - middle.x) * middle.dx + (p.z - middle.z) * middle.dz
      assert.ok(driver.speed < 5.6)
      if (along < -reach && driver.speed < before && driver.braking) lit = true
      if (Math.abs(along) <= reach) {
        assert.ok(driver.speed > 3 && driver.speed < 4)
        samples++
      }
      if (along > 15) {
        assert.ok(driver.speed > 4.5 && !driver.braking)
        resumed = true
        break
      }
    }
    if (resumed) break
  }
  assert.ok(lit && samples > 120 && resumed)
})

test('traffic near the villas and seafront stays clear of other cars and the player', () => {
  const flow = new Flow(streets)
  for (const [x, z] of [
    [-1310.506, 1093.516],
    [-1405.925, 1647.67],
    [-1456.681, 1845.28],
  ]) {
    flow.reset(x, z)
    for (let i = 0; i < 600; i++) {
      flow.update(x, z, 0.1)
      for (const [j, a] of flow.moving.entries()) {
        assert.ok(distance(a, { x, z }) > a.r + 2.22)
        for (let k = 0; k < j - (j % 3); k++) {
          const b = flow.moving[k]
          assert.ok(distance(a, b) > a.r + b.r)
        }
      }
    }
  }
})
