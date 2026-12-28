import assert from 'node:assert/strict'
import test from 'node:test'
import { contactHeight } from '../src/azahar/floor.ts'
import { canalFloor, canalPoint, drop, recliners, stage } from '../src/estates/canal-site.ts'
import { createEstates } from '../src/estates/index.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { Session } from '../src/game/session.ts'
import { clamp, distance, heading, inside, turn, type Point } from '../src/math.ts'
import { parking } from '../src/traffic/parking.ts'
import { plantings } from '../src/trees/planting.ts'
import { urbanLayout } from '../src/urban/layout.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

function at(u: number, v: number) {
  const [x, z] = canalPoint(u, v)
  return { x, z }
}

const streets = loadStreets()
const basin = streets.data.pools.find((r) => r[0] === -1443.06 && r[1] === 963.86)!
const centre = at(0, 0)
const obstacles = [
  createEstates({ streets } as Assets),
  plantings(streets),
  parking(streets),
  urbanLayout(streets),
].flatMap((layer) => layer.solids.filter((s) => distance(s, centre) < 22))

function onFoot(from: Point, towards: Point) {
  const game = new Session(streets)
  game.physics.add(obstacles)
  game.roam()
  game.navigate()
  game.exitOrEnter()
  assert.ok(game.walking)
  assert.ok(!game.physics.test(from.x, from.z, 0.31))
  // Start inside the private garden. All subsequent movement goes through the controls.
  Object.assign(game.walker, from, { speed: 0, yaw: heading(towards.x - from.x, towards.z - from.z) })
  return game
}

// House landing, west path, narrow return behind the pool, down to the lawn
// and back up the same steps, then past the loungers to the east path.
const circuit = [
  at(0, -13.36),
  at(0, -12.6),
  at(-2.36, -12.6),
  at(-8.28, -6.3),
  at(-7.1, -3.57),
  at(-6.82, -2.6),
  at(-7.36, 1.5),
  at(-7.35, 3.2),
  at(-7.53, 6.72),
  at(-7.42, 7.68),
  at(-0.12, 7.74),
  at(-0.12, 9.93),
  at(-0.12, 7.74),
  at(4.86, 7.4),
  at(7.36, 6.23),
  at(7.25, 4.08),
  at(7.34, 2.4),
  at(7.3, 0.26),
  at(8.18, -2.53),
  at(8.9, -4.77),
  at(8.68, -5.9),
  at(2.28, -12.57),
  at(0, -12.57),
  at(0, -13.36),
]
const levels = ['path', 1, 0, 1, 2, 3, 'lawn', 3, 2, 1, 0, 'path']

for (const side of ['west', 'east']) {
  test(`lot 389 walk from the ${side} path around the channel and back to the house`, () => {
    const route = side === 'west' ? circuit : circuit.toReversed()
    const game = onFoot(route[0], route[1])
    const p = game.walker
    const crossed: (string | number)[] = []
    let prior = contactHeight(streets, p.x, p.z)
    for (const target of route.slice(1)) {
      for (let tick = 0; distance(p, target) > 0.065; tick++) {
        assert.ok(tick < 6 / fixedDt, `stuck at ${p.x}, ${p.z}`)
        const { x, z } = p
        const angle = turn(heading(target.x - x, target.z - z) - p.yaw)
        const steer = clamp(angle / (2.12 * fixedDt), -1, 1)
        const gas = Math.abs(angle) < 0.1 ? clamp(distance(p, target) * 1.5) : 0
        game.step(fixedDt, { ...neutral(), steer, gas })
        // An obstacle can deflect the walker even if steering eventually recovers.
        const stride = p.speed * fixedDt
        const shift = Math.hypot(p.x - x + Math.sin(p.yaw) * stride, p.z - z + Math.cos(p.yaw) * stride)
        assert.ok(shift < 1e-6, `collision at ${p.x}, ${p.z}`)
        assert.ok(!inside(p.x, p.z, basin))
        assert.equal(game.deck, undefined)
        const y = contactHeight(streets, p.x, p.z)
        assert.ok(Math.abs(y - prior) < 0.16, `height jump at ${p.x}, ${p.z}`)
        prior = y
        const floor = canalFloor(p.x, p.z, streets)
        const level = !floor ? 'lawn' : floor.sound === 'asphalt' ? 'path' : Math.round((stage - y) / drop)
        if (crossed.at(-1) !== level) crossed.push(level)
      }
    }
    assert.deepEqual(crossed, side === 'west' ? levels : levels.toReversed())
  })
}

function sprint(from: Point, target: Point) {
  const game = onFoot(from, target)
  const p = game.walker
  let contact = from
  for (let tick = 0; tick < 1 / fixedDt; tick++) {
    game.step(fixedDt, { ...neutral(), gas: 1, boost: true })
    assert.ok(!inside(p.x, p.z, basin), `entered water at ${p.x}, ${p.z}`)
    if (tick === Math.round(0.75 / fixedDt)) contact = { x: p.x, z: p.z }
    if (tick > 0.75 / fixedDt) {
      // Adjacent collision discs can alternate under sustained pressure at the lip.
      const forward = (contact.x - p.x) * Math.sin(p.yaw) + (contact.z - p.z) * Math.cos(p.yaw)
      assert.ok(Math.abs(forward) < 0.002, 'continued through contact under sustained input')
      assert.ok(distance(contact, p) < 0.02, 'slid along obstacle')
    }
  }
  assert.ok(distance(from, p) > 0.45)
  return p
}

test('lot 389 channel stops a sprint from the house and both banks', () => {
  for (const from of [at(0, -12.6), at(-2.6, -8), at(2.6, -8)]) {
    const stopped = sprint(from, at(0, -8))
    const travel = distance(from, stopped)
    assert.ok(travel > 1 && travel < 1.6, `expected contact at channel lip after ${travel} m`)
  }
})

test('lot 389 loungers each stop a sprint across their broad side', () => {
  assert.equal(recliners.length, 4)
  for (const [i, [u, v, yaw]] of recliners.entries()) {
    const offset = [-1.21, 1.21, 1.21, -1.21][i]
    const from = at(u - offset * Math.sin(yaw), v + offset * Math.cos(yaw))
    const target = at(u, v)
    const stopped = sprint(from, target)
    assert.ok(Math.abs(distance(stopped, target) - 0.7) < 0.01, `lounger ${i + 1}`)
  }
})
