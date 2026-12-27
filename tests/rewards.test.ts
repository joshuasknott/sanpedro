import { strict as assert } from 'node:assert'
import test from 'node:test'
import { loadStreets } from './fixture.ts'
import { paints, spots } from '../src/game/events.ts'
import { rounds } from '../src/game/courier.ts'
import { Session } from '../src/game/session.ts'
import { neutral, fixedDt, type Input } from '../src/game/physics.ts'

const streets = loadStreets()
test('the Calle 8 finish requires every star, including the South Course', () => {
  const g = new Session(streets)
  assert.equal(g.points, 0)
  for (const event of g.races) g.save.records[event.id] = { time: event.targets[0], splits: [] }
  for (const job of rounds) g.save.deliveries[job.id] = { rating: 3, score: 3500 }
  g.save.found = new Set(spots.map((_, i) => i))
  g.save.golf = 13
  const top = paints.at(-1)!
  assert.equal(g.points, 41)
  assert.ok(top.need > g.points)
  g.save.golf = 12
  assert.equal(g.points, 42)
  assert.equal(g.points, top.need)
  assert.ok(top.stripes)
})

test('a clean slide is banked when the driver steps out before the timer ends', () => {
  const g = new Session(streets)
  g.roam()
  const play = (seconds: number, input: Partial<Input>) => {
    const controls = { ...neutral(), ...input }
    for (let i = 0; i < Math.round(seconds / fixedDt); i++) g.step(fixedDt, controls)
  }
  play(2.2, { gas: 1 })
  for (const [t, steer] of [
    [0.5, 1],
    [0.8, -1],
    [0.4, 1],
  ])
    play(t, { gas: 1, slide: true, steer })
  play(0.8, { brake: 1 })
  const score = Math.floor(g.combo)
  assert.ok(score > 50)
  assert.ok(g.chainTime > 0)
  g.exitOrEnter()
  assert.ok(g.walking)
  assert.equal(g.save.bestSlide, score)
  assert.equal(g.chainTime, 0)
  assert.equal(g.combo, 0)
  assert.equal(g.multiplier, 1)
})
