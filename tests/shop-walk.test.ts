import assert from 'node:assert/strict'
import test from 'node:test'
import { followTrail } from '../scripts/qa/baja-walk.ts'
import { Session } from '../src/game/session.ts'
import { loadStreets } from './fixture.ts'

test('walk from behind Centro Comercial to Playa and back to the parked car via the footbridge', () => {
  const game = new Session(loadStreets())
  for (const x of [-1296, -1288, -1280]) {
    game.title()
    game.roam()
    game.car.place({ x, z: 582, yaw: -1.19 })
    game.navigate(0)
    game.exitOrEnter()
    const beach = followTrail(game)
    game.navigate(undefined, game.parkedPin)
    const parking = followTrail(game)
    for (const leg of [beach, parking]) {
      assert.equal(leg.climbed, 1)
      assert.equal(leg.descended, 1)
      assert.ok(leg.clearance > 5)
    }
    assert.ok(game.carInReach)
    game.exitOrEnter()
    assert.ok(!game.walking)
  }
})
