import assert from 'node:assert/strict'
import test from 'node:test'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { Flow } from '../src/traffic/flow.ts'
import { loadStreets, straight } from './fixture.ts'

// Start with the front bumper slightly overlapping the other car on a flat road.
function contact(speed: number, lead: number, offset = 0, parked = false) {
  const { car, collision } = straight()
  car.speed = speed
  car.vz = -speed
  const disc = { x: offset, z: -1.309 - Math.sqrt(1.81 ** 2 - offset ** 2), r: 0.9 }
  if (parked) collision.add([disc])
  else collision.moving.push({ ...disc, vx: 0, vz: -lead })
  car.step(fixedDt, neutral())
  return car
}

test('rear-end impacts use closing speed and preserve forward travel', () => {
  const car = contact(9.45, 5.45)
  assert.ok(car.impact > 3.95 && car.impact < 4.01)
  assert.ok(car.speed > 4.7 && car.speed < 5.45)
  const nudge = contact(6, 5.45)
  assert.equal(nudge.impact, 0)
  assert.ok(nudge.speed > 5.3 && nudge.speed <= 5.45)
  const separating = contact(6, 8)
  assert.equal(separating.impact, 0)
  assert.ok(separating.speed > 5.98 && separating.speed < 6)
})

test('stopped traffic matches parked cars and oncoming traffic cannot launch the player', () => {
  const parked = contact(10, 0, 0, true)
  const stopped = contact(10, 0)
  assert.equal(stopped.speed, parked.speed)
  assert.equal(stopped.impact, parked.impact)
  const headOn = contact(10, -14)
  assert.ok(headOn.impact > 23.9 && headOn.impact <= 24)
  assert.ok(headOn.speed < 0 && headOn.speed > -1.6)
  for (const speed of [0, 0.1, 1, 5, 25]) {
    const glancing = contact(speed, -14, 1.65)
    assert.ok(Math.hypot(glancing.vx, glancing.vz) <= speed)
    assert.ok(glancing.speed >= 0)
  }
})

test('Calle 16 traffic supplies the current velocity of every bumper, including after stopping', () => {
  const flow = new Flow(loadStreets())
  const x = -1438.907,
    z = 937.935
  flow.reset(x, z)
  const driver = flow.drivers[0]
  assert.ok(driver.speed > 0)
  for (const speed of [driver.speed, 0]) {
    driver.speed = speed
    flow.update(x, z, 0)
    assert.ok(flow.moving.length >= 3)
    for (const disc of flow.moving.slice(0, 3)) {
      assert.equal(disc.vx, speed * driver.path.dx)
      assert.equal(disc.vz, speed * driver.path.dz)
    }
  }
})
