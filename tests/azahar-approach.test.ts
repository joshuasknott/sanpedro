import assert from 'node:assert/strict'
import test from 'node:test'
import { world } from '../src/azahar/site.ts'
import { GardenVisit } from '../src/azahar/visit.ts'
import { Collision } from '../src/game/collision.ts'
import { fixedDt, neutral, Vehicle } from '../src/game/physics.ts'
import { distance, heading } from '../src/math.ts'
import { shift } from '../src/roads/path.ts'
import { urbanLayout } from '../src/urban/layout.ts'
import mouths from '../src/world/kerbs.json' with { type: 'json' }
import { kerbDrop, kerbWing } from '../src/world/kerbs.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const urban = urbanLayout(streets)

test('both drive crossings have a nearby lantern clear of the splay and pavement centre', () => {
  const physics = new Collision(streets)
  physics.add(urban.solids)
  for (const [end, width] of [
    [world(6, -5.84), 2.45],
    [world(-42, -7), 1.7],
  ] as const) {
    const [x, z, dx, dz, half] = mouths.find(([x, z]) => distance({ x, z }, end) < 1)!
    const f = { x, z, dx, dz }
    const lamp = urban.sites.find((p) => p.kind === 'villa' && distance(f, p) < 12)
    assert.ok(lamp)
    assert.ok(Math.abs((lamp.x - x) * dx + (lamp.z - z) * dz) > half + kerbWing)
    assert.equal(kerbDrop(lamp.x, lamp.z), 0)
    assert.ok(streets.nearest(lamp.x, lamp.z)!.edge > 0.3)
    for (let i = -120; i <= 120; i++) {
      const p = shift(f, -width / 2, i / 10)
      assert.ok(!physics.test(p.x, p.z, 0.33, false))
    }
  }
})

test('either gate lets a car pull out or reverse smoothly over the setts without boost', () => {
  for (const sign of [-1, 1])
    for (const reverse of [false, true]) {
      const physics = new Collision(streets)
      const visit = new GardenVisit(physics.walls)
      const gate = sign > 0 ? visit.east : visit.west
      const mid = gate.point(gate.length / 2)
      const from = world(mid.x - sign * 3, mid.z)
      const to = world(mid.x + sign * 3, mid.z)
      const car = new Vehicle(physics)
      car.place({ ...from, yaw: heading(to.x - from.x, to.z - from.z) + (reverse ? Math.PI : 0) })
      const input = { ...neutral(), gas: reverse ? 0 : 1, brake: reverse ? 1 : 0 }
      for (let i = 0; i < 4 / fixedDt && distance(car, from) < 6; i++) {
        visit.step(fixedDt, undefined, car)
        input.boost = streets.nearest(car.x, car.z)!.edge > 0.55
        car.step(fixedDt, input)
        assert.ok(!car.offroad && !car.boosting && !car.impact)
        if (input.boost) assert.ok(Math.abs(car.speed) < 4.6)
      }
      assert.ok(distance(car, to) < 0.1)
    }
})

test('accelerating straight in from either street clears the opening gate', () => {
  for (const east of [true, false]) {
    const physics = new Collision(streets)
    const visit = new GardenVisit(physics.walls)
    const gate = east ? visit.east : visit.west
    const mid = gate.point(gate.length / 2)
    const sign = east ? 1 : -1
    const from = world(mid.x + sign * 6.7, mid.z)
    const to = world(mid.x - sign * 3, mid.z)
    const car = new Vehicle(physics)
    car.place({ ...from, yaw: heading(to.x - from.x, to.z - from.z) })
    const input = { ...neutral(), gas: 1 }
    for (let i = 0; i < 4 / fixedDt && distance(car, from) < 9.7; i++) {
      const { x, z } = car
      visit.step(fixedDt, undefined, car)
      car.step(fixedDt, input)
      assert.ok(
        Math.hypot(car.x - x - car.vx * fixedDt, car.z - z - car.vz * fixedDt) < 1e-5,
        `${east ? 'East' : 'West'} gate hit at ${distance(car, from).toFixed(2)} m`,
      )
    }
    assert.ok(distance(car, to) < 0.13)
  }
})

test('the lawn and covered terrace retain off-road handling', () => {
  const car = new Vehicle(new Collision(streets))
  for (const p of [world(-5.33, 30.9), world(-18.34, 13.27)]) {
    car.place({ ...p, yaw: 0 })
    car.step(fixedDt, neutral())
    assert.ok(car.offroad)
  }
})
