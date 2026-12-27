import assert from 'node:assert/strict'
import test from 'node:test'
import { Session } from '../src/game/session.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { searchPlaces } from '../src/game/places.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()

test('the road end on Pico de Almanzor hands off to a walk to Pico Torrecilla', () => {
  const game = new Session(streets)
  game.roam(0)
  const pin = searchPlaces(streets, 'Calle Pico Torrecilla')[0]
  assert.ok(pin)
  game.navigate(undefined, pin)
  const trip = game.trip!
  const endpoint = trip.at(trip.length, 1)
  game.car.place(endpoint)
  game.gps = trip.length - 1
  game.step(fixedDt, neutral())
  assert.equal(game.trip, undefined)
  assert.ok(Math.hypot(game.car.x - pin.x, game.car.z - pin.z) > 30)
  assert.equal(game.destination, pin)
  assert.equal(game.walkToPin, true)
  assert.equal(game.message?.text, 'End of the road')
  game.exitOrEnter()
  assert.equal(game.walkToPin, false)
  assert.ok(game.walking && game.trail?.length)
  const goal = game.trail.at(-1)!
  assert.ok(Math.hypot(goal.x - pin.x, goal.z - pin.z) <= 3)
  Object.assign(game.walker, goal)
  game.step(fixedDt, neutral())
  assert.equal(game.destination, undefined)
  assert.equal(game.message?.text, 'Destination reached')
})

test('getting back into the car near a pedestrian approach does not start a one-way loop', () => {
  for (const pin of [searchPlaces(streets, 'Calle Pico Torrecilla')[0], { x: -154.03, z: -167.9 }]) {
    const game = new Session(streets)
    game.roam(0)
    game.navigate(undefined, pin)
    const trip = game.trip!
    const p = trip.at(trip.length, 1)
    game.gps = trip.length - 1
    game.car.place(p)
    game.step(fixedDt, neutral())
    assert.ok(game.walkToPin)
    game.exitOrEnter()
    assert.ok(game.walking && game.trail?.length)
    game.exitOrEnter()
    assert.ok(!game.walking && game.walkToPin && !game.trip)
    game.car.place({ ...p, x: p.x - 4 * Math.sin(p.yaw), z: p.z - 4 * Math.cos(p.yaw) })
    game.navigate(undefined, pin)
    assert.equal(game.trip, undefined)
    assert.equal(game.walkToPin, true)
    assert.equal(game.destination, pin)
  }
})

test('parking a little past a walking approach survives a trip on foot and a reset', () => {
  for (const pin of [searchPlaces(streets, 'Calle Pico Torrecilla')[0], { x: -154.03, z: -167.9 }]) {
    const game = new Session(streets)
    game.roam(0)
    game.navigate(undefined, pin)
    const trip = game.trip!
    const p = trip.at(trip.length, 1)
    game.gps = trip.length - 1
    game.car.place(p)
    game.step(fixedDt, neutral())
    assert.ok(game.walkToPin)
    game.car.place({ ...p, x: p.x - 23 * Math.sin(p.yaw), z: p.z - 23 * Math.cos(p.yaw) })
    game.step(fixedDt, neutral())
    assert.ok(game.walkToPin)
    for (const reset of [false, true]) {
      game.exitOrEnter()
      assert.ok(game.walking)
      const parked = { ...game.walker }
      game.walker.z -= 8
      game.step(fixedDt, neutral())
      if (reset) game.rescue()
      else {
        Object.assign(game.walker, parked)
        game.exitOrEnter()
      }
      game.step(fixedDt, neutral())
      assert.ok(!game.walking && game.walkToPin && !game.trip)
      assert.equal(game.destination, pin)
    }
  }
})

test('getting in clears on-foot advice while restoring a distant route', () => {
  const game = new Session(streets)
  game.roam(0)
  game.exitOrEnter()
  const destination = searchPlaces(streets, 'clubhouse')[0]
  game.navigate(undefined, destination)
  assert.ok(game.returnToCar)
  assert.equal(game.message?.text, 'No walking route')
  game.exitOrEnter()
  assert.ok(!game.walking && game.guide && game.destination === destination)
  assert.equal(game.message, undefined)
})

test('a dropped pin five metres away arrives even if the route was too short to keep', () => {
  const game = new Session(streets)
  game.roam()
  const p = game.trip!.at(5)
  game.navigate(undefined, p)
  assert.equal(game.trip, undefined)
  game.step(fixedDt, neutral())
  assert.equal(game.destination, undefined)
  assert.equal(game.instruction, undefined)
  assert.equal(game.message?.text, 'Destination reached')
})

test('guidance faces the correct way before moving off from Calle 8', () => {
  const game = new Session(streets)
  game.roam()
  assert.equal(game.turnBackTarget, undefined)
  const destination = searchPlaces(streets, 'clubhouse')[0]
  game.navigate(undefined, destination)
  assert.equal(game.car.speed, 0)
  assert.ok(game.turnBackTarget)
  game.car.yaw = game.trip!.at(5).yaw
  assert.equal(game.turnBackTarget, undefined)
})

test('the last road and the walk to a named pin both retain the place name', () => {
  const game = new Session(streets)
  game.roam()
  const pin = { ...game.trip!.at(41), name: 'Calle 8' }
  game.navigate(undefined, pin)
  assert.equal(game.instruction?.text, pin.name)
  game.exitOrEnter()
  assert.equal(game.walking, true)
  assert.equal(game.instruction?.text, pin.name)
  game.navigate(undefined, { ...game.walker })
  game.step(fixedDt, neutral())
  assert.equal(game.destination, undefined)
  assert.equal(game.message?.text, 'Destination reached')
})
