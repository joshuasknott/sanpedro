import assert from 'node:assert/strict'
import test from 'node:test'
import { Group } from 'three'
import { guadalmina } from '../src/coast/guadalmina.ts'
import { Model, Strand } from '../src/coast/model.ts'
import { Session } from '../src/game/session.ts'
import { findWalkRoute } from '../src/game/walk-route.ts'
import { distance } from '../src/math.ts'
import type { Point } from '../src/math.ts'
import { stations } from '../src/skim/round.ts'
import { kerb } from '../src/world/surface.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
// Run the actual placement and mesh builders without a canvas atlas or GPU.
const batches = {
  add(_x: number, _z: number, draw: (m: Model) => void) {
    draw(new Model())
  },
}
const coast: Strand = Object.assign(Object.create(Strand.prototype), {
  root: new Group(),
  solids: [],
  main: batches,
  trim: batches,
  shade: { add() {} },
  level(x: number, z: number) {
    const y = streets.surface(x, z)
    return y === streets.height(x, z) ? y + kerb(9) : y
  },
})
guadalmina(coast, streets)
const game = new Session(streets)
game.physics.add(coast.solids)
const blocked = (x: number, z: number) => game.physics.test(x, z, 0.31, false)

function checkWalk(path: Point[]) {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i]
    const n = Math.max(1, Math.ceil(distance(a, b) / 0.1))
    for (let j = 0; j <= n; j++) {
      const x = a.x + ((b.x - a.x) * j) / n,
        z = a.z + ((b.z - a.z) * j) / n
      assert.ok(!blocked(x, z), `blocked walk at ${x}, ${z}`)
    }
  }
}

test('exposed groyne caps block walkers while low stones remain passable', () => {
  // Generated peaks, including the 67 cm cap inland of the old fixed discs.
  for (const [x, z] of [
    [-1253.53, 1951.33],
    [-1254.05, 1951.91],
    [-1154.05, 1863.12],
    [-1048.01, 1775.63],
    [-1379.78, 2086.72],
  ])
    assert.ok(blocked(x, z), `walkable cap at ${x}, ${z}`)
  assert.ok(!blocked(-1252.47, 1951.2)) // adjacent 25 cm shoulder
  assert.ok(!blocked(-1346.78, 2046.95)) // 16 cm stone on the western shore
})

test('rope spans stop walkers continuously but routes can pass the end posts', () => {
  assert.ok(blocked(-1469.67, 2114.61))
  const west = coast.site(-1483.4, 2114.1, -0.8),
    hotel = coast.site(-1343, 1986, -0.71)
  for (const [s, length] of [
    [west.offset(-24, 4.8), 17],
    [west.offset(7.9, 10.2), 13],
    [hotel.offset(-28, -11.6), 20],
    [hotel.offset(6, -6.7), 16],
  ] as const) {
    for (let i = 0; i <= length * 20; i++) {
      const [x, , z] = s.at(i / 20, 0, 0)
      assert.ok(blocked(x, z), `gap in rope at ${x}, ${z}`)
    }
    for (const u of [-0.6, length + 0.6]) {
      const [x, , z] = s.at(u, 0, 0)
      assert.ok(!blocked(x, z))
    }
    const start = s.offset(length / 2, -2),
      end = s.offset(length / 2, 2)
    const path = findWalkRoute(game.physics, { x: start.x, z: start.z, yaw: 0 }, game.car, end, 0)
    assert.ok(path && distance(path.at(-1)!, end) < 0.01)
    checkWalk(path)
  }
})

test('both car exits connect to the beach walks and stone-skipping stations', () => {
  const beaches = stations(streets)
  for (const [i, spot] of [0, 3].entries()) {
    game.roam(spot)
    game.exitOrEnter()
    const trail = game.trail
    assert.ok(game.walking && trail?.length)
    if (!i) assert.deepEqual(trail.slice(-game.beachPath!.length), game.beachPath)
    checkWalk(trail)
    const goal = beaches[i]
    const path = findWalkRoute(game.physics, { ...trail.at(-1)!, yaw: 0 }, game.car, goal, 0)
    assert.ok(path && distance(path.at(-1)!, goal) < 0.01)
    checkWalk(path)
  }
})

test('the western road arrival still joins the boardwalk through the opening', () => {
  game.roam(0)
  const trip = game.trip!
  game.resetCar(trip.at(trip.length))
  game.exitOrEnter()
  const trail = game.trail
  assert.ok(game.walking && trail?.length)
  assert.deepEqual(trail.slice(-2), game.beachPath!.slice(-2))
  checkWalk(trail)
})
