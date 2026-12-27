import assert from 'node:assert/strict'
import test from 'node:test'
import { Texture } from 'three'
import { followTrail } from '../scripts/qa/baja-walk.ts'
import { island, pockets } from '../src/azahar/basins.ts'
import { blockedGardenExit, gardenWater } from '../src/azahar/floor.ts'
import { garden } from '../src/azahar/garden.ts'
import { createAzahar } from '../src/azahar/index.ts'
import { local, world } from '../src/azahar/site.ts'
import { createEstates } from '../src/estates/index.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { Session } from '../src/game/session.ts'
import { canWalkTo } from '../src/game/walk-route.ts'
import { distance, heading } from '../src/math.ts'
import { startFromSearch } from '../src/start.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const texture = new Texture()
const assets = { streets, textures: { setts: texture, tile: texture, plaster: texture, azahar: texture } } as Assets
const estates = createEstates(assets)
const trees: { x: number; z: number; r: number }[] = []
garden(streets, [], trees)
function visit() {
  const game = new Session(streets)
  game.physics.add(estates.solids)
  game.physics.add(trees)
  game.physics.add(createAzahar(assets, game.garden, { value: 0 }).solids)
  game.title()
  assert.ok(startFromSearch(game, '?start=calle16'))
  return game
}

function settle(game: Session) {
  for (let i = 0; i < 2 / fixedDt; i++) game.step(fixedDt, neutral())
}
function trip(game: Session, u: number, v: number) {
  const target = world(u, v)
  game.navigate(undefined, target)
  assert.ok(game.trail && !game.returnToCar, 'No route to pin')
  assert.ok(followTrail(game).metres < 110)
  assert.ok(distance(target, game.walker) <= 3)
  settle(game)
  for (const gate of game.garden.gates) assert.equal(gate.offset, 0)
  game.navigate(undefined, game.parkedPin)
  assert.ok(!game.returnToCar, 'No route back through closed gate')
  assert.ok(followTrail(game).metres < 110)
  assert.ok(game.carInReach)
  game.exitOrEnter()
  assert.ok(!game.walking)
}

test('follow a pin to the pool and navigate back to the parked car from behind the closed gate', () => {
  const game = visit()
  trip(game, -9, 24)
})

test('return from the west lawn and the loggia without circling the block', () => {
  for (const [u, v] of [
    [-30, 27],
    [-10, 13.5],
  ]) {
    const game = visit()
    assert.ok(canWalkTo(game.physics, world(u, v)))
    trip(game, u, v)
  }
})

test('the porch bridge is dry but neither reflecting basin, the island or the planted pockets are exits', () => {
  for (const { x, z } of [island, ...pockets, { x: -7.472, z: -1.22 }, { x: -10.04, z: -4.287 }]) {
    const p = world(x, z)
    assert.ok(blockedGardenExit(p.x, p.z))
  }
  const bridge = world(-8.75, -2.76)
  assert.ok(!blockedGardenExit(bridge.x, bridge.z))
})

test('getting out beside a basin or pool uses a dry door even when the rim misses the exit point', () => {
  const game = visit()
  const { car, walker, physics } = game
  game.exitOrEnter()
  for (const [x, z, angle] of [
    [-9.75, -6.95, Math.PI],
    [-28.6, 24.3, Math.PI / 3],
    [-5.4, 25.8, 0],
  ]) {
    const a = world(x, z),
      b = world(x + Math.cos(angle), z + Math.sin(angle))
    car.place({ ...a, yaw: heading(b.x - a.x, b.z - a.z) })
    assert.ok(physics.clear(car))
    const door = { x: car.x - 1.7 * Math.cos(car.yaw), z: car.z + 1.7 * Math.sin(car.yaw) }
    assert.ok(!physics.test(door.x, door.z, 0.35))
    assert.ok(gardenWater(door.x, door.z))
    assert.ok(!canWalkTo(physics, door))
    game.exitOrEnter()
    assert.ok(game.walking && game.carInReach)
    assert.ok(!blockedGardenExit(walker.x, walker.z))
    assert.ok(!physics.test(walker.x, walker.z, 0.35))
    game.exitOrEnter()
    assert.ok(!game.walking)
  }
})

test('reverse in from Calle 14, walk out and back on both streets, then reset onto Calle 16', () => {
  const game = visit()
  const { car, garden, physics } = game
  game.exitOrEnter()
  // Start on Calle 14 facing away from the drive. Only the initial pose is placed.
  const a = world(-46, -7.1),
    b = world(-47, -7.1)
  car.place({ ...a, yaw: heading(b.x - a.x, b.z - a.z) })
  function reverseTo(x: number) {
    const input = { ...neutral(), brake: 1 }
    for (let i = 0; i < 60 / fixedDt; i++) {
      const p = local(car.x, car.z)
      if (p.x >= x) return
      const before = { x: car.x, z: car.z }
      input.brake = car.speed > -1.7 ? 1 : 0
      game.step(fixedDt, input)
      assert.ok(
        Math.hypot(car.x - before.x - car.vx * fixedDt, car.z - before.z - car.vz * fixedDt) < 1e-5,
        'Reverse collision',
      )
    }
    assert.fail('Could not reverse to ' + x)
  }
  reverseTo(-39)
  assert.ok(car.speed < 0)
  game.exitOrEnter()
  assert.ok(game.walking)
  settle(game)
  assert.equal(garden.west.offset, garden.west.length)
  assert.ok(physics.clear(car))
  game.exitOrEnter()
  reverseTo(-12)
  const parked = { x: car.x, z: car.z }
  for (const [u, v] of [
    [6, -22],
    [-44, 9],
  ]) {
    game.exitOrEnter()
    settle(game)
    assert.equal(garden.east.offset + garden.west.offset, 0)
    trip(game, u, v)
    assert.ok(distance(parked, car) < 0.01)
  }
  game.rescue()
  assert.equal(streets.nearest(car.x, car.z)?.segment.road.name, 'Calle 16')
  assert.ok(physics.clear(car))
  game.exitOrEnter()
  game.navigate(undefined, world(-44, 9))
  followTrail(game)
  assert.equal(streets.nearest(game.walker.x, game.walker.z)?.segment.road.name, 'Calle 14')
})
