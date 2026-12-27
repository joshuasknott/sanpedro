import assert from 'node:assert/strict'
import test from 'node:test'
import { Session } from '../src/game/session.ts'
import { Navigator } from '../src/game/route.ts'
import { searchPlaces } from '../src/game/places.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { loadStreets, road, town } from './fixture.ts'

const streets = loadStreets()
const atRest = neutral()

function atDistance(game: Session, s: number) {
  game.gps = s
  game.car.place(game.trip!.at(s))
  game.step(fixedDt, atRest)
}

test('the Hotel Guadalmina hairpin and second Old Town Flowers stop never instruct a correctly facing driver to reverse', () => {
  const game = new Session(streets)
  game.roam()
  const hotel = searchPlaces(streets, 'hotel guadalmina')[0]
  game.navigate(hotel.spot, hotel)
  atDistance(game, 694)
  assert.equal(game.turnBackTarget, undefined)
  game.deliver(1)
  atDistance(game, game.trip!.length)
  for (let i = 1; i < 80; i++) game.step(fixedDt, atRest)
  atDistance(game, 373)
  assert.equal(game.turnBackTarget, undefined)
})

test('toward Marqués del Duero, flash after clearing Pedro López Martos on Glorieta Pedro Gil', () => {
  const game = new Session(streets)
  game.roam()
  const duero = searchPlaces(streets, 'marques del duero')[0]
  game.navigate(duero.spot, duero)
  const exit = game.trip!.turns.find((t) => t.circle && t.name === 'Calle Manuel González Portilla')
  assert.ok(exit?.exit && exit.indicateFrom)
  assert.ok(Math.abs(exit.exit - 1711.89) < 0.5)
  atDistance(game, 1702)
  assert.equal(game.signal, 0)
  atDistance(game, 1708)
  assert.equal(game.signal, 1)
  atDistance(game, 1717)
  assert.equal(game.signal, 0)
})

test('sharply bending streets do not indicate, left and right junctions do', () => {
  const n = new Navigator(town([road([0, 50, 0, 0, 0, -60]), road([-70, 0, 0, 0, 70, 0], false, 'Calle 4')]))
  for (const side of [-1, 1]) {
    const route = n.via([
      { x: 0, z: 40 },
      { x: side * 60, z: 0 },
    ])!
    assert.equal(route.turns[0].signal, side)
  }
  const bent = new Navigator(town([road([0, 50, 0, 0, 70, 0])]))
  const curve = bent.via([
    { x: 0, z: 40 },
    { x: 60, z: 0 },
  ])!
  assert.equal(curve.turns[0].signal, 0)
})

test('the Calle 9 roundabout flasher waits for the selected exit, pauses and cancels', () => {
  const game = new Session(streets)
  game.roam()
  const trip = game.trip!
  const turn = trip.turns[0]
  assert.equal(turn.name, 'Calle 9')
  assert.ok(turn.circle && turn.exit)
  const place = (s: number) => {
    game.gps = s
    game.car.place(trip.at(s))
    game.step(fixedDt, atRest)
  }
  place(turn.exit - 22)
  assert.equal(game.signal, 0)
  place(turn.exit - 9)
  assert.equal(game.signal, 1)
  game.open('pause')
  for (let i = 0; i < 55; i++) game.step(fixedDt, atRest)
  assert.equal(game.signal, 1)
  game.screen = 'drive'
  for (let i = 0; i < 52; i++) game.step(fixedDt, atRest)
  assert.equal(game.signal, 0)
  for (let i = 0; i < 43; i++) game.step(fixedDt, atRest)
  assert.equal(game.signal, 1)
  place(turn.exit + 7)
  assert.equal(game.signal, 0)
  place(turn.exit - 9)
  assert.equal(game.signal, 1)
  game.exitOrEnter()
  assert.ok(game.walking)
  assert.equal(game.signal, 0)
})
