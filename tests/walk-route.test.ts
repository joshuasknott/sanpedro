import assert from 'node:assert/strict'
import test from 'node:test'
import { clamp, distance, inside, turn } from '../src/math.ts'
import type { Point, Pose } from '../src/math.ts'
import { routes } from '../src/landmarks/sites.ts'
import { Collision } from '../src/game/collision.ts'
import { searchPlaces } from '../src/game/places.ts'
import { spots } from '../src/game/events.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { Session } from '../src/game/session.ts'
import { findWalkRoute } from '../src/game/walk-route.ts'
import { loadStreets, town } from './fixture.ts'

// Check the rendered chords, not just the search vertices. Use the same
// player-car capsule and walker radius as Session.stepOnFoot.
function check(path: Point[], physics: Collision, car: Pose, visit?: (p: Point) => void) {
  const streets = physics.streets
  const sn = Math.sin(car.yaw),
    cs = Math.cos(car.yaw)
  const xs = path.map((p) => p.x),
    zs = path.map((p) => p.z)
  const pools = streets.data.pools.filter((p) => {
    const x = p.filter((_, i) => !(i % 2)),
      z = p.filter((_, i) => i % 2)
    return (
      Math.max(...x) >= Math.min(...xs) &&
      Math.min(...x) <= Math.max(...xs) &&
      Math.max(...z) >= Math.min(...zs) &&
      Math.min(...z) <= Math.max(...zs)
    )
  })
  for (const [i, b] of path.entries()) {
    const a = path[i - 1] ?? b,
      n = Math.max(1, Math.ceil(distance(a, b) * 10))
    for (let j = 0; j <= n; j++) {
      const x = a.x + ((b.x - a.x) * j) / n,
        z = a.z + ((b.z - a.z) * j) / n
      const u = x - car.x,
        v = z - car.z,
        t = clamp(sn * u + cs * v, -1.3, 1.3)
      assert.ok(Math.hypot(u - t * sn, v - t * cs) >= 1.21, 'parked car')
      assert.ok(!physics.test(x, z, 0.31, false) && !streets.inBuilding(x, z), 'wall or solid')
      assert.ok(z < streets.shore(x), 'sea')
      assert.ok(!pools.some((p) => inside(x, z, p)), 'pool')
      assert.ok(!streets.data.fountains.some(([a, b, r]) => Math.hypot(x - a, z - b) < r), 'fountain')
      visit?.({ x, z })
    }
  }
}

test('every fast travel exit and road arrival leads to a real postcard pickup', () => {
  const g = new Session(loadStreets())
  for (const fromRoad of [false, true])
    for (const [i, spot] of spots.entries()) {
      g.roam(i)
      if (fromRoad && g.trip) g.resetCar(g.trip.at(g.trip.length))
      g.save.found.delete(i)
      g.exitOrEnter()
      assert.ok(g.walking, spot.name)
      const path = g.trail
      assert.ok(path?.length, spot.name)
      assert.deepEqual(path[0], { x: g.walker.x, z: g.walker.z })
      assert.ok(distance(path.at(-1)!, spot) <= spot.radius, spot.name)
      assert.ok(path.length < 32, 'simplified trail for ' + spot.name)
      let access = Infinity,
        pavement = 0
      const hit = { kind: 0 }
      check(path, g.physics, g.car, (p) => {
        if (i === 3) access = Math.min(access, distance(p, { x: -1117.69, z: 1781.47 }))
        if (i === 1) {
          g.streets.index?.sample(p.x, p.z, hit)
          if (hit.kind === 4 || hit.kind === 5) pavement++
        }
      })
      if (!fromRoad && i === 0) assert.deepEqual(path.slice(-g.beachPath!.length), g.beachPath)
      if (i === 3) assert.ok(access < 2.5, 'use the Calle 12 beach access')
      if (!fromRoad && i === 1) assert.ok(pavement > 1500, 'stay on the Calle 8 pavement')
      Object.assign(g.walker, path.at(-1))
      for (let tick = 0; tick < 12; tick++) g.step(fixedDt, neutral())
      assert.ok(g.save.found.has(i), spot.name)
    }
})

test('do not cut across the car, solid props, water or the walls around a marker', () => {
  const streets = town([], [[1, 0, 27, -3, 33, -3, 33, 3, 27, 3]])
  streets.data.pools.push([8, -3, 12, -3, 12, 3, 8, 3])
  streets.data.fountains.push([18, 0, 2.5])
  const physics = new Collision(streets)
  physics.add([{ x: 5, z: 0, r: 1.5 }])
  const car = { x: 0, z: 0, yaw: 0.4 },
    walker = { x: -2, z: 0, yaw: 0 },
    goal = { x: 30, z: 0 }
  const route = findWalkRoute(physics, walker, car, goal, 6)
  assert.ok(route)
  assert.ok(distance(route.at(-1)!, goal) < 6)
  check(route, physics, car)
  assert.equal(findWalkRoute(physics, walker, car, goal, 1), undefined)
})

test('join the surviving trail when the car covers its entrance', () => {
  const physics = new Collision(town([]))
  const car = { x: 0, z: 0, yaw: 0 },
    walker = { x: -1.7, z: 0, yaw: 0 }
  const goal = { x: 16, z: 0 },
    trail = [{ x: 0, z: 0 }, { x: 6, z: 0 }, { x: 10, z: 4 }, goal]
  const path = findWalkRoute(physics, walker, car, goal, 2, trail)
  assert.ok(path)
  assert.deepEqual(path.slice(-3), trail.slice(1))
  check(path, physics, car)
  walker.x = 10
  assert.equal(path[0].x, -1.7)
  const next = findWalkRoute(physics, { x: 7, z: 2, yaw: 0 }, car, goal, 2, trail)
  assert.ok(next)
  assert.deepEqual(next.slice(-2), trail.slice(2))
  assert.ok(!next.some((p) => p.x < 7), 'do not send the walker back to the entrance')
})

test('a remote destination directs the walker back to the car and survives reset', () => {
  const g = new Session(loadStreets())
  // The river crossing now connects Punta de Baños to the beach. Leave
  // the car outside the connected footways, up at the clubhouse instead.
  g.roam(11)
  const road = g.nav.via([g.car, searchPlaces(g.streets, 'clubhouse')[0]])!
  g.car.place(road.at(road.length, 1))
  g.exitOrEnter()
  g.navigate(0)
  assert.ok(g.walking)
  assert.equal(g.trail, undefined)
  assert.equal(g.instruction?.text, 'Return to car')
  assert.equal(g.message?.text, 'No walking route')
  assert.ok(g.instruction.metres < 5)
  g.rescue()
  assert.equal(g.target, 0)
  assert.equal(g.returnToCar, false)
  assert.ok(!g.walking && g.trip && g.trip.length > 2000)
})

test('local range, shoreline and already discovered destinations', () => {
  const streets = town([])
  streets.data.coast = [-100, 30, 0, 4, 100, 30]
  const physics = new Collision(streets)
  const walker = { x: -30, z: 8, yaw: 0 },
    car = { x: -33, z: 8, yaw: 0 }
  const path = findWalkRoute(physics, walker, car, { x: 30, z: 8 }, 2)
  assert.ok(path)
  check(path, physics, car)
  assert.deepEqual(findWalkRoute(physics, walker, car, { x: -29, z: 8 }, 2), [{ x: -30, z: 8 }])
  assert.equal(findWalkRoute(physics, walker, car, { x: 300, z: 8 }, 2), undefined)
})

test('Pasarela directions lead through an entrance and reach the correct level in both directions', () => {
  const g = new Session(loadStreets())
  g.roam(spots.findIndex((spot) => spot.name === 'Pasarela'))
  g.exitOrEnter()
  assert.ok(g.walking)
  const w = g.walker,
    move = { ...neutral(), gas: 1, boost: true }
  const ramp = { x: -154.03, z: -167.9 },
    road = { x: -173.37, z: -193.11 }
  const entrances = [routes.westRamp[0], routes.westSteps[0], routes.eastRamp.at(-1)!, routes.eastSteps.at(-1)!]

  function follow(from: Point, goal: Point, elevated: boolean) {
    Object.assign(w, { ...from, speed: 0, yaw: 0 })
    g.deck = elevated ? g.crossing.deck(w) : undefined
    assert.equal(g.deck !== undefined, elevated)
    g.navigate(undefined, goal)
    assert.ok(g.trail && g.trail.length > 1)
    let transitions = 0
    for (let i = 0; i < 4500 && g.destination; i++) {
      const arrow = g.instruction
      assert.ok(arrow && !g.returnToCar)
      w.yaw = turn(w.yaw + arrow.angle)
      const before = g.deck !== undefined
      g.step(fixedDt, move)
      if (before !== (g.deck !== undefined)) {
        transitions++
        assert.ok(
          entrances.some(([x, z]) => distance(w, { x, z }) < 1.6),
          'leave or enter at the lip',
        )
      }
    }
    assert.equal(g.destination, undefined, 'following the arrows must finish the walk')
    assert.ok(distance(w, goal) <= 3)
    assert.equal(transitions, 1)
    assert.equal(g.deck !== undefined, !elevated)
  }

  follow(ramp, road, true)
  follow(road, ramp, false)
  // The ground directly below this part of the ramp is walkable too.
  // A pin on the boards must not complete while still underneath it.
  follow(ramp, ramp, false)
  // Low soffit collision discs cover this point at ground level.
  follow({ x: -172.75, z: -156.67 }, road, true)
})
