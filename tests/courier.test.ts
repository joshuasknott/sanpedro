import test from 'node:test'
import assert from 'node:assert/strict'
import { distance } from '../src/math.ts'
import { Collision } from '../src/game/collision.ts'
import { Courier, deliveryRadius, rounds } from '../src/game/courier.ts'
import { fixedDt } from '../src/game/physics.ts'
import { Navigator } from '../src/game/route.ts'
import { loadStreets } from './fixture.ts'

const parked = (run: Courier) => ({ ...run.target, speed: 0, impact: 0 })
const deliver = (run: Courier) => run.update(0.65, parked(run))

test('only a continuous slow stop at the current address counts', () => {
  const run = new Courier(rounds[0]),
    car = parked(run)
  run.update(1, { ...car, ...run.round.stops[1] })
  assert.equal(run.delivered, 0)
  for (const miss of [{ speed: 1.6 }, { speed: -1.6 }, { x: car.x + deliveryRadius + 0.01 }]) {
    run.update(0.325, car)
    assert.equal(run.hold, 0.5)
    run.update(fixedDt, { ...car, ...miss })
    assert.equal(run.hold, 0)
  }
  car.x += deliveryRadius
  car.speed = -1
  for (let i = 0; i < 77; i++) assert.equal(run.update(fixedDt, car), undefined)
  assert.equal(run.update(fixedDt, car), 'delivery')
  assert.equal(run.hold, 0)
  assert.equal(run.target, run.round.stops[1])
  run.update(1, car)
  assert.equal(run.delivered, 1)
  assert.equal(run.rating, 0)
})

test('an impact cancels the handoff and breaks the streak until the next clean leg', () => {
  const run = new Courier(rounds[0])
  deliver(run)
  const first = run.score
  assert.equal(run.streak, 1)
  run.update(0.6, parked(run))
  assert.equal(run.update(0.05, { ...parked(run), impact: 4 }), 'impact')
  assert.equal(run.condition, 92)
  assert.equal(run.streak, 0)
  assert.equal(run.hits, 1)
  assert.equal(run.hold, 0)
  assert.equal(run.score, first)
  deliver(run)
  assert.equal(run.streak, 0)
  assert.ok(run.lastAward < first)
  assert.equal(run.score, first + run.lastAward)
  assert.equal(deliver(run), 'finish')
  assert.equal(run.streak, 1)
  assert.equal(run.rating, 3)
})

test('earlier handoffs earn more and clean bonuses cap at three stops', () => {
  const fast = new Courier(rounds[2]),
    slow = new Courier(rounds[2])
  slow.update(60, { ...slow.round.start, speed: 0, impact: 0 })
  for (let i = 1; i <= 5; i++) {
    deliver(fast)
    deliver(slow)
    assert.ok(fast.lastAward > slow.lastAward)
    assert.equal(fast.lastAward, 700 + 100 * Math.min(i, 3) + Math.round((500 * fast.remaining) / fast.round.limit))
  }
  assert.ok(fast.score > slow.score)
  assert.equal(fast.target, fast.round.stops.at(-1))
  const score = fast.score
  assert.equal(fast.update(1000, { ...parked(fast), impact: 40 }), undefined)
  assert.equal(fast.score, score)
  assert.equal(fast.hits, 0)
})

test('ratings require a complete round, good condition and a fifth of the clock for gold', () => {
  function finish(impact: number, secondsLeft: number) {
    const run = new Courier(rounds[0])
    run.update(run.remaining - secondsLeft - 3 * 0.65, { ...run.round.start, speed: 0, impact })
    for (const _ of run.round.stops) deliver(run)
    return run.rating
  }
  assert.equal(finish(5, 39), 3)
  assert.equal(finish(0, 38.99), 2)
  assert.equal(finish(5.5, 90), 2)
  assert.equal(finish(12.5, 90), 2)
  assert.equal(finish(13, 90), 1)
  const run = new Courier(rounds[0])
  for (let i = 1; i <= 4; i++) {
    run.update(1, { ...parked(run), impact: 55 })
    assert.equal(run.condition, Math.max(0, 100 - i * 35))
  }
})

test('a last-tick finish counts but late arrivals cannot extend the clock', () => {
  for (const late of [0, fixedDt]) {
    const run = new Courier(rounds[0])
    deliver(run)
    deliver(run)
    run.update(run.remaining - 0.65 + late, { ...parked(run), speed: 7 })
    assert.equal(deliver(run), late ? 'timeout' : 'finish')
    assert.equal(run.finished, true)
    assert.equal(run.remaining, 0)
    assert.equal(run.rating, late ? 0 : 2)
    assert.equal(deliver(run), undefined)
    assert.equal(run.delivered, late ? 2 : 3)
  }
})

test('all addresses connect in both directions with room to stop and continue forward', () => {
  const streets = loadStreets(),
    nav = new Navigator(streets),
    collision = new Collision(streets)
  assert.deepEqual(
    rounds.map((r) => r.stops.length),
    [3, 4, 5],
  )
  assert.equal(new Set(rounds.map((r) => r.id)).size, rounds.length)
  for (const round of rounds) {
    assert.ok(distance(round.start, collision.spawn(round.start)) < 0.1)
    let from = round.start
    for (const stop of round.stops) {
      const route = nav.via([from, stop])
      assert.ok(route && route.length > 200, stop.name)
      assert.ok(nav.via([stop, from]), stop.name)
      assert.ok(Math.cos(route.at(0).yaw - from.yaw) > 0.99, stop.name)
      const end = route.at(route.length)
      assert.ok(distance(end, stop) < 0.1)
      for (const lane of [-1, 0, 1]) {
        for (let s = 0; s <= 2 * deliveryRadius; s++) {
          const pose = route.at(route.length - s, lane)
          assert.ok(collision.clear(pose), stop.name)
          assert.ok((streets.nearest(pose.x, pose.z)?.edge ?? 0) < -0.91, stop.name)
        }
      }
      from = end
    }
  }
})
