import assert from 'node:assert/strict'
import test from 'node:test'
import { Collision } from '../src/game/collision.ts'
import { rounds } from '../src/game/courier.ts'
import { spots } from '../src/game/events.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import type { Route } from '../src/game/route.ts'
import { Session } from '../src/game/session.ts'
import { addWater } from '../src/game/water.ts'
import { placeBanks } from '../src/golf/river.ts'
import { createLie } from '../src/links/lie.ts'
import { distance, heading } from '../src/math.ts'
import { data, loadStreets, town } from './fixture.ts'

const streets = loadStreets()
const fairways = new Uint8Array(data('fairways.bin')).buffer
const lie = createLie(fairways, streets)
// Isolate new walls from unrelated buildings along the outside of bends.
const water = new Collision(town([]))
addWater(water, fairways)

test('the Riviera and walker stay dry under sustained input at the river, pond and stream', () => {
  const game = new Session(streets)
  addWater(game.physics, fairways)
  const input = { ...neutral(), gas: 1, boost: true }
  for (const [x, z, xx, zz, kind] of [
    [-1513.73, 2022.94, -1554, 2110, 8],
    [-1561.55, 1419.88, -1718.98, 1507.16, 9],
    [-704, 795, -645, 795, 8],
  ]) {
    const yaw = heading(xx - x, zz - z)
    const range = Math.hypot(xx - x, zz - z)
    const dx = -Math.sin(yaw),
      dz = -Math.cos(yaw)
    let first = 0
    while (first < range && lie(x + first * dx, z + first * dz).kind !== kind) first += 0.1
    assert.ok(first > 5 && first < range)
    const bank = { x: x + first * dx, z: z + first * dz }
    for (const walking of [false, true]) {
      game.roam(0)
      game.navigate()
      game.walking = walking
      if (walking) Object.assign(game.walker, { x, z, yaw, speed: 0 })
      else game.car.place({ x, z, yaw })
      const actor = walking ? game.walker : game.car
      let closest = Infinity,
        impact = 0
      for (let i = 0; i < 4200 && distance(actor, { x, z }) < range; i++) {
        game.step(fixedDt, input)
        assert.ok(lie(actor.x, actor.z).kind < 8, 'entered water at ' + actor.x + ', ' + actor.z)
        closest = Math.min(closest, distance(actor, bank))
        impact = Math.max(impact, game.car.impact)
      }
      assert.ok(closest < 5, 'must reach the tested bank')
      if (!walking) assert.ok(impact > 0)
    }
  }
})

test('banks meet end to end or terminate against a solid bridge rail', () => {
  const rails = new Collision(town([]))
  placeBanks({
    streets,
    solid(x, z, r) {
      rails.add([{ x, z, r }])
    },
    main() {},
    close() {},
    text() {},
  })
  const ends = new Map<string, { x: number; z: number }>()
  const walls = new Set([...water.walls.cells.values()].flat())
  assert.equal(water.props.cells.size, 0)
  for (const { x, z, dx, dz, il } of walls) {
    assert.ok(Number.isFinite(il) && il > 0)
    for (const [a, b] of [
      [x, z],
      [x + dx, z + dz],
    ]) {
      const key = a + ',' + b
      if (!ends.delete(key)) ends.set(key, { x: a, z: b })
    }
    const steps = Math.ceil(Math.hypot(dx, dz) / 0.25)
    for (let i = 0; i <= steps; i++) {
      for (const r of [0.31, 0.91]) {
        assert.ok(water.test(x + (dx * i) / steps, z + (dz * i) / steps, r, false))
      }
    }
  }
  for (const { x, z } of ends.values()) assert.ok(rails.test(x, z, 0.31, false), 'gap at ' + x + ', ' + z)
  // An internal tile seam across the tidal reach must not create a wall.
  assert.equal(lie(-1600, 1872.25).kind, 8)
  assert.equal(water.test(-1600, 1872.25, 0.91), undefined)
})

test('road bridges and timber decks remain open between their rails', () => {
  const physics = new Collision(streets)
  addWater(physics, fairways)
  placeBanks({
    streets,
    solid(x, z, r) {
      physics.add([{ x, z, r }])
    },
    main() {},
    close() {},
    text() {},
  })
  const roads = streets.data.roads.filter((r) => [77958890, 77958896, 147414635].includes(r.id))
  assert.equal(roads.length, 3)
  for (const [x, z, xx, zz] of [
    ...roads.map((r) => r.p),
    [-1249.31, -606.96, -1238.49, -610.32],
    [-1230.74, -554.26, -1238.13, -544.55],
    [-1267.58, -329.51, -1262.65, -311.42],
    [-1058.89, 152.86, -1061.74, 146.94],
    [-1027.93, 297.89, -1024.93, 292.58],
    [-678.08, 806.23, -670.38, 805.66],
  ]) {
    const yaw = heading(xx - x, zz - z)
    const n = Math.ceil(Math.hypot(xx - x, zz - z) * 10)
    for (let i = 0; i <= n; i++) {
      const a = x + ((xx - x) * i) / n,
        b = z + ((zz - z) * i) / n
      assert.ok(physics.clear({ x: a, z: b, yaw }))
      for (const d of [-0.6, 0, 0.6]) {
        assert.ok(!physics.test(a + d * Math.cos(yaw), b - d * Math.sin(yaw), 0.31, false))
      }
    }
  }
})

test('races, courier legs and all postcard drives retain lane clearance', () => {
  const game = new Session(streets)
  function check(route: Route | undefined, name: string) {
    assert.ok(route, name)
    const steps = Math.ceil(route.length * 2)
    for (let i = 0; i <= steps; i++) {
      const p = route.at((route.length * i) / steps)
      for (const d of [-1.6, -0.8, 0, 0.8, 1.6]) {
        const x = p.x + d * Math.cos(p.yaw),
          z = p.z - d * Math.sin(p.yaw)
        assert.ok(!water.touch({ x, z, yaw: p.yaw }, false), name)
      }
    }
    return route.at(route.length)
  }
  for (const race of game.races) check(race.route, race.id)
  for (const round of rounds) {
    let from = round.start
    for (const stop of round.stops) {
      from = check(game.nav.via([from, stop]), stop.name)
    }
  }
  game.roam()
  for (const [i, spot] of spots.entries()) {
    game.navigate(i)
    check(game.trip, spot.name)
  }
})

test('all fast travel walks still reach the postcard, including the full beach path', () => {
  const game = new Session(streets)
  addWater(game.physics, fairways)
  for (const [i, spot] of spots.entries()) {
    game.roam(i)
    game.exitOrEnter()
    const path = game.trail
    assert.ok(path?.length && distance(path.at(-1)!, spot) <= spot.radius, spot.name)
    if (i === 0) assert.deepEqual(path.slice(-game.beachPath!.length), game.beachPath)
    for (const [j, b] of path.entries()) {
      const a = path[j - 1] ?? b,
        n = Math.max(1, Math.ceil(distance(a, b) * 10))
      for (let k = 0; k <= n; k++) {
        assert.ok(!water.test(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n, 0.31, false), spot.name)
      }
    }
  }
})
