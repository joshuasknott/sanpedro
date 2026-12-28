import assert from 'node:assert/strict'
import test from 'node:test'
import { Texture } from 'three'
import { deck } from '../src/azahar/basins.ts'
import { gardenFloor } from '../src/azahar/floor.ts'
import { createAzahar } from '../src/azahar/index.ts'
import { local, world } from '../src/azahar/site.ts'
import type { Gate } from '../src/azahar/visit.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { Session } from '../src/game/session.ts'
import { clamp, distance, heading, inside, turn } from '../src/math.ts'
import { startFromSearch } from '../src/start.ts'
import { parking } from '../src/traffic/parking.ts'
import { plantings } from '../src/trees/planting.ts'
import { urbanLayout } from '../src/urban/layout.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const texture = new Texture()
const assets = { streets, textures: { setts: texture, tile: texture, plaster: texture } } as Assets
const obstacles = [parking(streets), plantings(streets), urbanLayout(streets)]

function visit() {
  const game = new Session(streets)
  for (const system of obstacles) game.physics.add(system.solids)
  game.physics.add(createAzahar(assets, game.garden, { value: 0 }).solids)
  game.title()
  assert.ok(startFromSearch(game, '?start=calle16'))
  return game
}

function checkGate(game: Session, gate: Gate, open: boolean) {
  const middle = gate.point(gate.length / 2)
  const p = world(middle.x, middle.z)
  assert.equal(gate.offset, open ? gate.length : 0)
  assert.equal(!!game.physics.test(p.x, p.z, 0.31), !open, 'gate collision at the centre of the opening')
}

function wait(game: Session) {
  const idle = neutral()
  for (let i = 0; i < 2 / fixedDt; i++) game.step(fixedDt, idle)
}

function walk(game: Session, u: number, v: number) {
  assert.ok(game.walking)
  const w = game.walker,
    goal = world(u, v)
  for (let i = 0; i < 25 / fixedDt; i++) {
    if (distance(w, goal) < 0.22) return
    const delta = turn(heading(goal.x - w.x, goal.z - w.z) - w.yaw)
    game.step(fixedDt, { ...neutral(), steer: clamp(delta * 8, -1, 1), gas: Math.abs(delta) < 0.2 ? 1 : 0 })
  }
  assert.fail(`Could not walk to (${u}, ${v})`)
}

test('holding forward from the street clears the moving gate and reaches the timber bridge', () => {
  for (const boost of [false, true]) {
    const game = visit()
    const { walker } = game
    const start = { ...walker }
    const target = world(-8.55, -2.93)
    const input = { ...neutral(), gas: 1, boost }
    checkGate(game, game.garden.east, false)
    const length = distance(start, target)
    for (let i = 0; i < (boost ? 2.7 : 6.48) / fixedDt; i++) {
      game.step(fixedDt, input)
      // A glancing collision can slide the player along the gate without stopping them.
      const cross = (walker.x - start.x) * (target.z - start.z) - (walker.z - start.z) * (target.x - start.x)
      assert.ok(Math.abs(cross) / length < 0.03)
    }
    assert.ok(distance(walker, target) < 0.3)
    assert.equal(gardenFloor(walker.x, walker.z, streets)?.sound, 'bridge')
  }
})

test('walk from Calle 16 to the pool deck, out the west gate and back to the car', () => {
  const game = visit()
  const { east, west } = game.garden
  checkGate(game, east, false)
  wait(game)
  checkGate(game, east, true)
  checkGate(game, west, false)

  walk(game, 4.5, -6.4)
  walk(game, 1, -6.4)
  checkGate(game, east, true)
  walk(game, 1, -2)
  walk(game, 1, 25.6)
  walk(game, -8, 25.6)
  walk(game, -9, 24)
  const p = local(game.walker.x, game.walker.z)
  assert.ok(inside(p.x, p.z, deck))
  checkGate(game, east, false)

  walk(game, -8, 25.6)
  walk(game, 1, 25.6)
  walk(game, 1, -6.4)
  walk(game, -9, -7.1)
  walk(game, -40, -7.1)
  checkGate(game, west, true)
  walk(game, -45, -7.1)
  wait(game)
  checkGate(game, west, false)

  walk(game, -38, -7.1)
  checkGate(game, west, true)
  walk(game, 1, -6.4)
  walk(game, 5, -6.4)
  checkGate(game, east, true)
  walk(game, 6, -11.5)
  wait(game)
  checkGate(game, east, false)
  checkGate(game, west, false)
  assert.ok(game.carInReach)
})

function driveTo(game: Session, u: number) {
  assert.ok(!game.walking)
  const { car } = game
  // Aim a car length ahead, holding each input for a tenth of a second.
  for (let i = 0; i < 200; i++) {
    const p = local(car.x, car.z)
    if (p.x <= u) return
    const goal = world(p.x - 3.5, p.x > -2 ? -6.3 : -7.1)
    const delta = turn(heading(goal.x - car.x, goal.z - car.z) - car.yaw)
    const input = { ...neutral(), gas: car.speed < 1.9 ? 1 : 0, steer: clamp(3 * delta, -1, 1) }
    for (let j = 0; j < 12; j++) {
      const { x, z } = car
      game.step(fixedDt, input)
      // Even a slow impact would push the car off its integrated trajectory.
      assert.ok(
        Math.hypot(car.x - x - car.vx * fixedDt, car.z - z - car.vz * fixedDt) < 1e-5,
        `collision near ${p.x}`,
      )
    }
  }
  assert.fail(`Could not drive to ${u}`)
}

test('turn in from Calle 16, park across the east gate, then drive through to the west street', () => {
  const game = visit()
  const { east, west } = game.garden
  game.exitOrEnter()
  driveTo(game, 3)
  checkGate(game, east, true)
  game.exitOrEnter()
  const door = local(game.walker.x, game.walker.z)
  walk(game, -6, door.z)
  wait(game)
  checkGate(game, east, true)
  assert.ok(game.physics.clear(game.car))
  walk(game, door.x, door.z)
  game.exitOrEnter()

  driveTo(game, -15)
  checkGate(game, east, false)
  checkGate(game, west, false)
  driveTo(game, -39.5)
  checkGate(game, west, true)
  driveTo(game, -46)
  wait(game)
  checkGate(game, west, false)
})

test('a sprint through Calle 14 clears the sliding leaf in either direction', () => {
  for (const direction of [-1, 1]) {
    const game = visit()
    const { walker, garden } = game
    const start = world(-39.5 - direction * 5.9, -7.1)
    const end = world(-39.5 + direction * 4, -7.1)
    Object.assign(walker, start, { yaw: heading(end.x - start.x, end.z - start.z) })
    checkGate(game, garden.west, false)
    const input = { ...neutral(), gas: 1, boost: true }
    for (let i = 0; i < 1.85 / fixedDt; i++) {
      const before = { x: walker.x, z: walker.z }
      game.step(fixedDt, input)
      assert.ok(Math.abs(distance(walker, before) - walker.speed * fixedDt) < 1e-6, 'runner caught the gate')
    }
    assert.ok(distance(walker, end) < 0.1)
  }
})

test('a sprint parallel to the west wall leaves the gate closed', () => {
  const game = visit()
  const start = world(-44, -4.5)
  const end = world(-44, -9.5)
  Object.assign(game.walker, start, { yaw: heading(end.x - start.x, end.z - start.z) })
  const input = { ...neutral(), gas: 1, boost: true }
  for (let i = 0; i < 0.96 / fixedDt; i++) {
    game.step(fixedDt, input)
    assert.equal(game.garden.west.offset, 0)
  }
  assert.ok(distance(game.walker, end) < 0.1)
})
