import test from 'node:test'
import assert from 'node:assert/strict'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { bounds, Collision } from '../src/game/collision.ts'
import { road, straight, town } from './fixture.ts'

test('fixed 120 Hz throttle crosses gear boundaries, coasts and brakes', () => {
  const { car, run } = straight()
  run(3, { gas: 1 })
  assert.ok(car.speed > 18 && car.speed < 22)
  assert.equal(car.gear, 2)
  const speed = car.speed
  run(1, {})
  assert.ok(car.speed < speed && car.speed > 14)
  run(1.25, { brake: 1 })
  assert.ok(Math.abs(car.speed) < 1)
  run(0.5, { brake: 1 })
  assert.ok(car.speed < 0)
  assert.equal(car.gear, -1)
  run(1, { gas: 1 })
  assert.ok(car.speed > 0)
  assert.equal(car.gear, 1)
})

test('holding brake inserts a real stop before selecting reverse', () => {
  const { car, run } = straight()
  run(0.13, { brake: 1 })
  assert.equal(Math.abs(car.speed), 0)
  run(0.36, { brake: 1 })
  assert.ok(car.speed < -0.5)
  run(8, { brake: 1 })
  assert.ok(car.speed >= -10.51)
  assert.ok(car.z > 0)
})

test('grip, handbrake oversteer and boost recharge', () => {
  const { car, run } = straight(150)
  run(1.2, { gas: 1, boost: true })
  assert.ok(car.boosting && car.fuel < 0.85)
  const speed = car.speed,
    level = car.fuel
  run(0.52, { gas: 1, steer: 1, slide: true, boost: true })
  assert.ok(car.slip > 0.8 && car.side > 2 && car.yaw > 0.3)
  assert.ok(car.fuel > level)
  assert.equal(car.boosting, false)
  const { car: normal, run: coast } = straight(150)
  coast(1.2, { gas: 1 })
  assert.ok(normal.speed < speed)
  coast(0.52, { gas: 1, steer: 1 })
  assert.ok(normal.side < car.side)
})

test('boost drains, locks out, and cannot fire on the verge', () => {
  const { car, run } = straight()
  run(3.82, { gas: 1, boost: true })
  assert.ok(!car.boosting && car.boostLock > 0 && car.fuel < 0.06)
  assert.ok(car.speed <= 59)
  car.place({ x: 9, z: 0, yaw: 0 })
  run(2, { gas: 1, boost: true })
  assert.ok(car.offroad && !car.boosting)
  assert.equal(car.fuel, 1)
})

test('a full-speed collision resolves without tunnelling, then resets', () => {
  const { car, collision } = straight()
  collision.add([{ x: 0, z: -34, r: 0.12 }])
  const input = { ...neutral(), gas: 1, boost: true }
  const hits: number[] = []
  for (let t = 0; t < 600; t++) {
    car.step(fixedDt, input)
    assert.ok(car.z >= -31.68)
    if (car.impact) hits.push(car.impact)
  }
  assert.ok(hits.length > 0 && hits[0] > 15 && hits.length < 5)
  const left = car.fuel
  car.place({ x: 1, z: 1, yaw: 0 }, true)
  assert.equal(car.fuel, left)
  assert.equal(car.impact, 0)
  assert.equal(Math.abs(car.speed), 0)
  assert.equal(car.slip, 0)
  assert.equal(car.gear, 1)
  assert.ok(!car.boosting && !car.braking)
})

test('moving cars are optional for camera tests and solid for driving', () => {
  const { collision } = straight()
  collision.moving.push({ x: 0, z: 0, r: 0.9 })
  assert.equal(collision.test(0.15, 0.25, 0.91)?.traffic, true)
  assert.equal(collision.test(0.15, 0.25, 0.91, false), undefined)
})

test('buildings and map boundaries block entry, pedestrians can reach the water', () => {
  const streets = town([road([0, 80, 0, -80])], [[2, 0, 5, 5, 12, 5, 12, 12, 5, 12]])
  const c = new Collision(streets)
  assert.equal(c.clear({ x: 8, z: 8, yaw: 0 }), false)
  assert.equal(c.test(4.6, 7, 0.91)?.nx, -1)
  assert.equal(c.test(bounds.maxX, 0, 0.91)?.nx, -1)
  assert.equal(c.test(0, 2299, 0.91)?.nz, -1)
  assert.equal(c.test(0, 2300, 0.31), undefined)
  assert.ok(c.test(0, 2301, 0.31))
})
