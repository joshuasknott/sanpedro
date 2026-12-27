import assert from 'node:assert/strict'
import test from 'node:test'
import { distance, type Point } from '../src/math.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { spots } from '../src/game/events.ts'
import { searchPlaces } from '../src/game/places.ts'
import { Session } from '../src/game/session.ts'
import { walkingTurn } from '../src/game/paths/turns.ts'
import { followTrail, bajaWalk } from '../scripts/qa/baja-walk.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()

function begin() {
  const g = new Session(streets)
  g.title()
  g.roam()
  g.exitOrEnter()
  assert.ok(g.walking)
  return g
}

test('Calle 8 to the sea, Paseo and both directions over the A-7 use real walking controls', () => {
  const reports = bajaWalk(new Session(streets))
  assert.equal(reports.length, 4)
  assert.equal(reports[0].name, 'Playa de Guadalmina')
  assert.ok(reports[0].seconds < 250)
})

test('every postcard has a trail from the Calle 8 start, including both banks of the river', () => {
  const g = begin()
  for (const [i, spot] of spots.entries()) {
    g.navigate(i)
    const last = g.trail?.at(-1)
    assert.ok(last && distance(last, spot) <= spot.radius, spot.name)
  }
})

test('from Punta de Baños the trail crosses inland, then leads back to the parked car', () => {
  const g = new Session(streets)
  g.title()
  g.roam(11)
  g.exitOrEnter()
  g.navigate(0)
  assert.ok(g.trail?.some((point) => point.z < 1200))
  assert.ok(followTrail(g).metres > 2100)
  assert.ok(g.save.found.has(0))
  g.navigate(undefined, g.parkedPin)
  assert.ok(followTrail(g).metres > 2100)
  assert.ok(g.carInReach)
  g.exitOrEnter()
  assert.ok(!g.walking && !g.destination && !g.trip)
})

test('directions can start in contact with the car or at the edge of the wash', () => {
  const g = begin()
  const c = g.car
  Object.assign(g.walker, { x: c.x - Math.cos(c.yaw) * 1.21, z: c.z + Math.sin(c.yaw) * 1.21 })
  g.navigate(0)
  assert.ok(g.trail && g.trail.length > 10)
  assert.ok(followTrail(g).metres > 900)
  Object.assign(g.walker, { x: -1460, z: streets.shore(-1460) + 0.61 })
  g.navigate(undefined, g.parkedPin)
  assert.ok(followTrail(g).metres > 900 && g.carInReach)
})

test('passing a junction removes completed legs and a missed turn replans from the street', () => {
  const g = begin()
  const path = g.trail!
  assert.ok(path.length > 12)
  const total = g.instruction!.metres
  const first = { ...path[0] }
  const input = neutral()
  for (let i = 1; i <= 6; i++) {
    Object.assign(g.walker, path[i])
    g.step(fixedDt, input)
  }
  assert.ok(g.trail!.length < path.length)
  assert.ok(distance(g.trail![0], first) > 20)
  assert.ok(g.instruction!.metres < total - 20)
  Object.assign(g.walker, path[13])
  for (let i = 0; i < 200; i++) g.step(fixedDt, input)
  assert.ok(g.trail?.length && distance(g.trail[0], g.walker) < 3)
  assert.ok(g.instruction!.metres < total - 100)
})

test('a car left over the centre of a long walk gets a local detour', () => {
  const g = begin()
  const onPath = g.trail!.find((p) => p.z > 1480)!
  g.car.place({ ...onPath, yaw: 0 })
  g.navigate(0)
  const path = g.trail!
  assert.ok(path && path.every((p) => distance(p, onPath) > 1.2))
  const result = followTrail(g)
  assert.ok(result.metres > 900 && g.save.found.has(0))
})

test('Guadalmina centre is only accessible from the south using both ramps', () => {
  const g = begin()
  const centre = searchPlaces(streets, 'centro comercial')[0]
  const south = g.overpass.line.at(-1)!
  Object.assign(g.walker, south)
  g.navigate(undefined, centre)
  const path = g.trail!
  assert.ok(path.length > 9)
  for (const p of g.overpass.line.slice(1, -1)) {
    assert.ok(path.some((q) => distance(p, q) < 0.02 && 'raised' in q && q.raised))
  }
  const route = followTrail(g)
  assert.equal(route.climbed, 1)
  assert.ok(route.clearance >= 5 && route.metres > 260)
})

test('drop a pin on the A-7 span, continue from it, and never enter a car directly below it', () => {
  const g = begin()
  const [a, b] = g.overpass.line.slice(3, 5)
  const goal = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }
  g.navigate(undefined, goal)
  assert.equal(followTrail(g).climbed, 1)
  assert.ok(g.deck !== undefined && distance(g.walker, goal) < 3.01)
  g.car.place({ ...goal, yaw: 0 })
  g.exitOrEnter()
  assert.ok(g.walking && !g.carInReach)
  g.navigate(2)
  assert.equal(followTrail(g).descended, 1)
  assert.ok(g.deck === undefined)
})

test('changing destinations across a divider uses the switchback, even within pin range', () => {
  const g = begin()
  const [a, b, c, d] = g.overpass.line.slice(4, 8)
  function along(from: Point, to: Point) {
    const length = distance(from, to)
    return { x: from.x + ((to.x - from.x) * 10) / length, z: from.z + ((to.z - from.z) * 10) / length }
  }
  const start = along(b, a)
  const end = along(c, d)
  Object.assign(g.walker, start)
  g.deck = g.overpass.deck(start)
  assert.ok(g.deck !== undefined && distance(start, end) < 3)
  g.navigate(undefined, end)
  g.step(fixedDt, neutral())
  assert.ok(g.destination && g.instruction!.metres > 18)
  const route = followTrail(g)
  assert.equal(route.descended, 0)
  assert.ok(route.metres >= 17 && g.deck !== undefined)
  g.rescue()
  assert.ok(!g.walking && g.deck === undefined)
})

test('walking previews read left and right in travel order, ignoring slight doglegs', () => {
  const from = { x: 0, z: 12 },
    corner = { x: 0, z: 0 }
  assert.deepEqual(walkingTurn(from, [from, corner, { x: 8, z: 0 }]), { left: false, metres: 12 })
  assert.deepEqual(walkingTurn(from, [from, corner, { x: -8, z: 0 }]), { left: true, metres: 12 })
  assert.equal(walkingTurn(from, [from, corner, { x: -0.4, z: -0.3 }, { x: 0, z: -8 }]), undefined)
  assert.equal(walkingTurn(from, [from, { x: 0, z: -14 }, { x: 10, z: -14 }]), undefined)
})
