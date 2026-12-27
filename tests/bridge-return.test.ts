import assert from 'node:assert/strict'
import test from 'node:test'
import { followTrail } from '../scripts/qa/baja-walk.ts'
import { Session } from '../src/game/session.ts'
import { distance, type Point } from '../src/math.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const pasarela = { x: -154.03, z: -167.9 }
const a7 = { x: -1402.505, z: 710.56 }

function begin(park?: Point) {
  const g = new Session(streets)
  g.title()
  g.roam()
  if (park) g.car.place({ ...park, yaw: 0 })
  g.exitOrEnter()
  assert.ok(g.walking)
  return g
}

function walkToDeck(g: Session, pin: Point) {
  const fromDeck = g.deck !== undefined
  g.navigate(undefined, pin)
  const route = followTrail(g)
  assert.ok(g.deck !== undefined && distance(g.walker, pin) <= 3)
  assert.equal(route.climbed, 1)
  assert.equal(route.descended, fromDeck ? 1 : 0)
}

test('return from the Pasarela to a car parked underneath and get back in', () => {
  const g = begin({ x: -39, z: -249.76 })
  walkToDeck(g, pasarela)
  g.navigate(undefined, g.parkedPin)
  assert.equal(followTrail(g).descended, 1)
  assert.ok(g.deck === undefined && g.carInReach)
  g.exitOrEnter()
  assert.equal(g.walking, false)
})

test('walking between the A-7 and Pasarela pins leaves one deck and climbs the other in both directions', () => {
  const g = begin()
  walkToDeck(g, a7)
  walkToDeck(g, pasarela)
  walkToDeck(g, a7)
})

test('walk from Playa de Guadalmina to the Pasarela and back', () => {
  const g = begin()
  assert.equal(followTrail(g).name, 'Playa de Guadalmina')
  walkToDeck(g, pasarela)
  g.navigate(0)
  assert.equal(followTrail(g).descended, 1)
  assert.equal(g.deck, undefined)
})
