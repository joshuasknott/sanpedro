import assert from 'node:assert/strict'
import test from 'node:test'
import { Collision, type Disc } from '../src/game/collision.ts'
import { fixedDt, neutral, Vehicle } from '../src/game/physics.ts'
import { clamp, distance, heading, inside, turn } from '../src/math.ts'
import { aparcamiento, carPark } from '../src/recent/aparcamiento.ts'
import { golfCars } from '../src/recent/parking.ts'
import { bounds, models } from '../src/traffic/vehicles.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets, town } from './fixture.ts'

const streets = loadStreets()
const solids: Disc[] = []
aparcamiento({ shell: new Batch(), fine: new Batch(), glass: new Batch() }, streets, solids)
const parked: Disc[] = []
for (const car of golfCars) bounds(parked, parked.length, car)

test('golf parking keeps the tyres and bodywork on gravel and clear of canopy posts', () => {
  assert.equal(golfCars.length, 17)
  for (const [i, car] of golfCars.entries()) {
    const { x, z, dx, dz } = car.pose
    const { w, l, axle } = models[car.kind]
    assert.ok(Math.abs(Math.hypot(dx, dz) - 1) < 1e-6)
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        for (const [along, across] of [
          [l, w],
          [axle, w - 0.12],
        ]) {
          const p = { x: x + a * along * dx - b * across * dz, z: z + a * along * dz + b * across * dx }
          assert.ok(inside(p.x, p.z, carPark))
          assert.ok(solids.every((s) => distance(p, s) > s.r + 0.15))
        }
      }
    for (const p of parked.slice(3 * i, 3 * i + 3)) {
      assert.ok(solids.every((s) => distance(p, s) > s.r + p.r + 0.4))
      assert.ok(parked.slice(0, 3 * i).every((q) => distance(p, q) > p.r + q.r + 0.5))
    }
  }
})

// Isolate the parking layout, including both rows of posts and both
// boundary walls. Steer the actual vehicle at walking pace between cars.
const aisle = [
  [-1418, 1679],
  [-1424, 1683],
  [-1429, 1689],
  [-1433.43, 1694.65],
  [-1437.04, 1701.32],
  [-1442.23, 1706.04],
]
function drive(route: number[][]) {
  const collision = new Collision(town([]))
  collision.add([...parked, ...solids])
  const car = new Vehicle(collision)
  const [[x, z], [u, v]] = route
  car.place({ x, z, yaw: heading(u - x, v - z) })
  for (let i = 1; i < route.length; i++) {
    const [a, b] = route[i]
    const target = { x: a, z: b }
    const tolerance = i === route.length - 1 ? 0.25 : 1.8
    for (let j = 0; j < 1000 && distance(car, target) > tolerance; j++) {
      const steer = clamp(turn(heading(a - car.x, b - car.z) - car.yaw) * 1.6, -1, 1)
      car.step(fixedDt, { ...neutral(), gas: car.speed < 2 ? 1 : 0.15, steer })
      assert.equal(car.impact, 0)
      assert.ok(collision.clear(car))
      assert.ok(inside(car.x, car.z, carPark))
    }
    assert.ok(distance(car, target) <= tolerance)
  }
  return { car, collision }
}

test('a driver can park in the second fabric bay and open the door', () => {
  const { car, collision } = drive([...aisle, [-1450.31, 1711.95], [-1457.81, 1717], [-1465, 1723.25]])
  assert.ok(Math.abs(turn(car.yaw - heading(-0.795, 0.606))) < 0.16)
  const x = car.x - 1.7 * Math.cos(car.yaw),
    z = car.z + 1.7 * Math.sin(car.yaw)
  assert.ok(inside(x, z, carPark) && !collision.test(x, z, 0.35))
})

test('a full turn at the sheltered end leads back out through the same entrance', () => {
  const bend = []
  for (let i = 0; i <= 8; i++) {
    const angle = heading(-0.777, 0.63) + (Math.PI * i) / 8
    bend.push([-1456.84 + 4.7 * Math.cos(angle), 1718.2 - 4.7 * Math.sin(angle)])
  }
  drive([
    ...aisle,
    [-1450.17, 1710.54],
    [-1455.12, 1712.37],
    ...bend,
    [-1452.31, 1717.43],
    [-1450.46, 1713.36],
    [-1445.9, 1707.86],
    ...aisle.slice().reverse(),
  ])
})
