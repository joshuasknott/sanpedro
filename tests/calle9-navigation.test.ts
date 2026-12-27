import assert from 'node:assert/strict'
import test from 'node:test'
import { followTrail } from '../scripts/qa/baja-walk.ts'
import { layout, type Solid } from '../src/estates/layout.ts'
import { walk } from '../src/game/paths/index.ts'
import { searchPlaces } from '../src/game/places.ts'
import { Navigator } from '../src/game/route.ts'
import { Session } from '../src/game/session.ts'
import { distance, type Point } from '../src/math.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const nav = new Navigator(streets)
const [nine, loop, spur] = ['Calle 9', 'Calle 9A', 'Calle 9B'].map((name) => searchPlaces(streets, name)[0])
const beach = walk[0]

function checkTurn(from: Point, to: Point, junction: Point, name: string, side: -1 | 1) {
  const route = nav.via([from, to])!
  const turns = route.turns.filter((t) => distance(route.at(t.s), junction) < 10)
  assert.equal(turns.length, 1)
  const [turn] = turns
  assert.ok(distance(route.at(turn.s), junction) < 1)
  assert.equal(turn.name, name)
  assert.equal(turn.signal, side)
  assert.equal(Math.sign(turn.delta), -side)
}

test('the golf fork signs the shallow entrance, the turn around the loop and the exit to Calle 9', () => {
  const fork = { x: -1475.62, z: 1901.95 }
  checkTurn(nine, beach, fork, 'Calle 9A', 1)
  checkTurn(loop, beach, fork, 'Calle 9A', -1)
  checkTurn(beach, nine, fork, 'Calle 9', 1)
})

test('the turn onto 9A from 9B is announced once at the junction, with both branches signed from 9A', () => {
  const fork = { x: -1503.12, z: 1955.7 }
  checkTurn(spur, beach, fork, 'Calle 9A', 1)
  checkTurn(nine, beach, fork, 'Calle 9A', -1)
  checkTurn(nine, spur, fork, 'Calle 9B', 1)
})

test('beach walkers round the estate wall on return to cars on the eastern leg of Calle 9A', () => {
  const game = new Session(streets)
  const walls: Solid[] = []
  layout(walls)
  game.physics.add(walls)
  for (const [x, z] of [
    [-1436.98, 1969.98],
    [-1438.79, 1958.62],
  ]) {
    game.title()
    game.roam()
    game.car.place({ x, z, yaw: streets.nearest(x, z)!.yaw })
    game.exitOrEnter()
    game.navigate(0)
    followTrail(game)
    game.navigate(undefined, game.parkedPin)
    followTrail(game)
    assert.ok(game.carInReach)
  }
})
