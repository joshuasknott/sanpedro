import assert from 'node:assert/strict'
import test from 'node:test'
import { gardenPlot, world } from '../src/azahar/site.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { Session } from '../src/game/session.ts'
import { distance } from '../src/math.ts'
import { startFromSearch } from '../src/start.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const forward = { ...neutral(), gas: 1 }

test('only the explicit street start replaces the title, never an open race invitation', () => {
  const game = new Session(streets)
  game.title()
  const relocation = game.relocation
  for (const search of ['', '?lang=es', '?start=', '?start=calle160']) {
    assert.equal(startFromSearch(game, search), false)
    assert.equal(game.screen, 'start')
    assert.equal(game.started, false)
  }
  game.open('events')
  assert.equal(startFromSearch(game, '?start=calle16'), false)
  assert.equal(game.screen, 'events')
  assert.equal(game.relocation, relocation)
})

test('Calle 16 starts on foot facing the entrance with clear pavement and no route or settings changes', () => {
  const game = new Session(streets)
  game.title()
  game.options.followOnFoot = true
  game.options.lighting = 'evening'
  const options = { ...game.options }
  assert.ok(startFromSearch(game, '?lang=es&start=calle16'))
  assert.ok(game.started && game.active && game.walking)
  assert.deepEqual(game.options, options)
  assert.equal(game.destination, undefined)
  assert.equal(game.target, undefined)
  assert.equal(game.guide, undefined)
  assert.equal(game.message, undefined)
  const start = { ...game.walker }
  const street = streets.nearest(start.x, start.z)!
  assert.equal(street.segment.road.name, 'Calle 16')
  assert.ok(street.edge >= 0 && street.edge < 1)
  assert.ok(!gardenPlot(start.x, start.z))
  assert.ok(!game.physics.test(start.x, start.z, 0.35))
  const bridge = world(-8.55, -2.93)
  for (let i = 0; i < 2 / fixedDt; i++) game.step(fixedDt, forward)
  assert.ok(distance(game.walker, bridge) < distance(start, bridge) - 4.3)
  assert.ok(gardenPlot(game.walker.x, game.walker.z))
})

test('the car is within reach on Calle 16 and can be driven away immediately', () => {
  const game = new Session(streets)
  game.title()
  startFromSearch(game, '?start=calle16')
  const { car } = game
  assert.ok(game.carInReach && game.physics.clear(car))
  assert.equal(streets.nearest(car.x, car.z)?.segment.road.name, 'Calle 16')
  const start = { x: car.x, z: car.z }
  game.exitOrEnter()
  assert.ok(game.active && !game.walking)
  for (let i = 0; i < 2 / fixedDt; i++) game.step(fixedDt, forward)
  assert.ok(distance(start, car) > 5 && !car.offroad)
})
