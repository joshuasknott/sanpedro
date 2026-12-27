import assert from 'node:assert/strict'
import test from 'node:test'
import { Texture } from 'three'
import { followTrail } from '../scripts/qa/baja-walk.ts'
import { createAzahar } from '../src/azahar/index.ts'
import { cos, gardenPlot, sin, world } from '../src/azahar/site.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { searchPlaces } from '../src/game/places.ts'
import { Session } from '../src/game/session.ts'
import { language, setLanguage } from '../src/i18n.ts'
import { clamp, distance, heading } from '../src/math.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const t = new Texture()
const assets = { streets, textures: { setts: t, tile: t, plaster: t, azahar: t } } as Assets

function start() {
  const game = new Session(streets)
  game.physics.add(createAzahar(assets, game.garden, { value: 0 }).solids)
  game.title()
  game.roam()
  return game
}

test('Villa Azahar routes to the pavement outside the east gate without adding a postcard', () => {
  const game = start()
  const pin = searchPlaces(streets, 'azahar')[0]
  assert.equal(pin.name, 'Villa Azahar')
  assert.equal(pin.spot, undefined)
  assert.deepEqual(searchPlaces(streets, 'villa aza')[0], pin)
  game.navigate(undefined, pin)
  const trip = game.trip!
  assert.equal(trip.at(trip.length).road.name, 'Calle 16')
  game.exitOrEnter()
  function arrive() {
    followTrail(game)
    const w = game.walker
    assert.ok(distance(w, pin) <= 1.1)
    assert.ok(!gardenPlot(w.x, w.z) && streets.nearest(w.x, w.z)!.edge > 0)
  }
  arrive()
  game.navigate(undefined, world(-9, 24))
  followTrail(game)
  game.navigate(undefined, pin)
  arrive()
  game.navigate(undefined, game.parkedPin)
  followTrail(game)
  assert.ok(game.carInReach)
})

test('beach directions lead through the gate ahead before joining the public road', (t) => {
  const original = language
  t.after(() => setLanguage(original))
  for (const side of [-1, 1]) {
    const game = start()
    const east = side > 0
    // Start nearer the other street, where snapping directly would send us backwards.
    game.car.place({ ...world(east ? -27 : -12, -7.1), yaw: heading(side * cos, side * sin) })
    game.navigate(0)
    const road = east ? 'Calle 16' : 'Calle 14'
    assert.equal(game.trip!.at(0).road.name, road)
    setLanguage('es')
    assert.equal(game.instruction?.text, east ? 'Salida este' : 'Salida oeste')
    setLanguage('en')
    assert.equal(game.instruction?.text, east ? 'East gate' : 'West gate')
    assert.ok(Math.abs(game.instruction!.angle) < 0.05)
    assert.equal(game.turnBackTarget, undefined)
    const input = neutral()
    let turn = false
    for (let i = 0; i < 25 / fixedDt; i++) {
      const { text, angle } = game.instruction!
      if (text === road) turn = true
      input.steer = clamp(angle * 3, -1, 1)
      input.gas = game.car.speed < 1.9 ? 1 : 0
      game.step(fixedDt, input)
      assert.equal(game.car.impact, 0)
      if (game.car.edge <= 0 && !gardenPlot(game.car.x, game.car.z)) break
    }
    assert.ok(turn && game.car.edge <= 0 && !gardenPlot(game.car.x, game.car.z))
    assert.equal(game.trip!.at(0).road.name, road)
    assert.ok(game.instruction!.metres > 20)
    assert.equal(game.target, 0)
  }
})
