import assert from 'node:assert/strict'
import test from 'node:test'
import { distance, mix } from '../src/math.ts'
import type { Point, Pose } from '../src/math.ts'
import { rounds } from '../src/game/courier.ts'
import { spots } from '../src/game/events.ts'
import { Session } from '../src/game/session.ts'
import { Flow } from '../src/traffic/flow.ts'
import { bounds } from '../src/traffic/vehicles.ts'
import type { Disc } from '../src/traffic/vehicles.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets(),
  flow = new Flow(streets),
  game = new Session(streets)
game.physics.moving = flow.moving

function straightApproach() {
  flow.reset(-1628.5, 1330)
  const lead = flow.drivers.find((a) => a.path.points[1].road.name === 'Calle 4C')
  assert.ok(lead)
  return lead
}

test('a faster player approaching from behind does not make the lead car brake', () => {
  const lead = straightApproach()
  const { x, z, dx, dz } = lead.path
  // Close from 20 m behind at 40 km/h on an unobstructed straight.
  flow.update(x - 20 * dx, z - 20 * dz, 0)
  for (let i = 1; i <= 25; i++) {
    const speed = lead.speed,
      s = i * 1.1 - 20
    flow.update(x + dx * s, z + dz * s, 0.1)
    assert.ok(lead.distance - s > 5)
    assert.ok(lead.speed >= speed, 'braked for a trailing car')
  }
})

test('drivers wait for a walker in their lane, then resume even at low frame rates', () => {
  const lead = straightApproach()
  const { x, z, dx, dz } = lead.path
  // Walk in from the verge, pause in the lane, then continue across.
  for (let i = 0; i <= 48; i++) {
    const t = i / 4
    const side = Math.max(0, 5 - 2.3 * t) - Math.max(0, t - 7) * 2.3
    const walker = { x: x + 18 * dx - side * dz, z: z + 18 * dz + side * dx }
    flow.update(walker.x, walker.z, i === 0 ? 0 : 0.25)
    for (const d of flow.moving) assert.ok(distance(d, walker) > d.r + 0.31)
    if (t === 7) assert.ok(lead.waiting > 2 && lead.distance < 18)
  }
  assert.ok(lead.distance > 22)
})

test('traffic leaves room to approach and stop at every courier handoff', () => {
  const { nav, physics } = game
  for (const round of rounds) {
    let from: Point = round.start
    for (const stop of round.stops) {
      const route = nav.via([from, stop])
      assert.ok(route)
      // Follow the last 90 m in the right lane at 6 m/s, then brake at 2 m/s².
      const start = route.smooth(route.length - 90, 4, 1)
      flow.reset(start.x, start.z)
      for (let i = 1; i <= 315; i++) {
        const t = i / 10
        const left = t < 13.5 ? 90 - 6 * t : Math.max(0, 16.5 - t) ** 2
        const car: Pose = route.smooth(route.length - left, 4, 1)
        flow.update(car.x, car.z, 0.1)
        assert.equal(physics.touch(car), undefined, stop.name + ' at ' + t + 's')
      }
      from = stop
    }
  }
})

test('busy junctions stay smooth, keep bumpers clear and release queues after departure', () => {
  const discs: Disc[] = []
  for (const site of [rounds[0].start, rounds[0].stops[0], rounds[1].start, rounds[1].stops[1]]) {
    const { x, z } = site
    flow.reset(x, z)
    const nearby = new Set<number>()
    let turns = 0
    for (let tick = 0; tick < 600; tick++) {
      const previous = flow.drivers.map((a) => ({
        a,
        x: a.path.x,
        z: a.path.z,
        dx: a.path.dx,
        dz: a.path.dz,
        speed: a.speed,
      }))
      flow.update(x, z, 0.1)
      for (const old of previous) {
        const { path, speed } = old.a
        assert.ok(distance(path, old) <= 0.1 * Math.max(speed, old.speed) + 1e-6)
        assert.ok(Math.abs(speed - old.speed) <= 0.6)
        assert.ok(path.dx * old.dx + path.dz * old.dz >= Math.cos(0.16))
        if (distance(path, site) < 70) nearby.add(old.a.id)
        if (path.points[1].road.curve && speed > 1) turns++
      }
      let n = 0
      for (const a of flow.drivers) n = bounds(discs, n, a.car)
      for (let i = 0; i < n; i += 3) {
        for (let j = 0; j < i; j += 3) {
          const p = discs[i + 1],
            q = discs[j + 1]
          if (Math.abs(p.x - q.x) > 5 || Math.abs(p.z - q.z) > 5) continue
          for (const a of discs.slice(i, i + 3))
            for (const b of discs.slice(j, j + 3)) {
              assert.ok(distance(a, b) > a.r + b.r, 'traffic contact')
            }
        }
      }
      for (const disc of flow.moving) assert.ok(distance(disc, site) > disc.r + 2.22)
    }
    assert.ok(nearby.size >= 3)
    if ('yaw' in site) assert.ok(turns > 0)
    const queue = flow.drivers.filter((a) => a.waiting > 3).map((a) => ({ a, before: a.distance }))
    assert.ok(queue.length)
    for (let i = 0; i < 250; i++) flow.update(x, z - 35, 0.1)
    for (const { a, before } of queue) assert.ok(a.distance > before + 20, 'queue failed to clear')
  }
})

test('the Calle Lyon side street holds at red and clears on green', () => {
  const { x, z } = rounds[2].stops[1]
  flow.reset(x, z)
  for (let i = 0; i < 300; i++) flow.update(x, z, 0.1)
  const waiting = flow.drivers.find((a) => distance(a.path, { x: -471, z: 443 }) < 3)
  assert.ok(waiting && waiting.speed === 0 && waiting.waiting > 10)
  const before = waiting.distance
  for (let i = 0; i < 150; i++) flow.update(x, z, 0.1)
  assert.ok(waiting.distance > before + 25)
})

test('fast travel, exiting the car and walking to postcards keep the player clear', () => {
  function relocate(p: Point) {
    flow.reset(p.x, p.z)
    for (const a of flow.drivers) assert.ok(distance(a.path, p) > 23)
    assert.equal(flow.moving.length, 3 * flow.drivers.filter((a) => distance(a.path, p) < 98).length)
  }
  for (const [i, spot] of spots.entries()) {
    game.roam(i)
    relocate(game.car)
    assert.equal(game.physics.touch(game.car), undefined, spot.name)
    game.exitOrEnter()
    assert.ok(game.walking && game.trail?.length, spot.name)
    relocate(game.walker)
    let start: Point = game.walker
    for (const end of game.trail) {
      const steps = Math.ceil(distance(start, end) / 0.23)
      for (let j = 1; j <= steps; j++) {
        const x = mix(start.x, end.x, j / steps),
          z = mix(start.z, end.z, j / steps)
        flow.update(x, z, 0.1)
        assert.equal(game.physics.test(x, z, 0.31), undefined, spot.name)
      }
      start = end
    }
    assert.ok(distance(start, spot) <= spot.radius)
  }
})
