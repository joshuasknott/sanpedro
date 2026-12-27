import test from 'node:test'
import assert from 'node:assert/strict'
import { decodePace } from '../src/game/pace.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { Journal } from '../src/game/save.ts'
import { Session } from '../src/game/session.ts'
import { distance } from '../src/math.ts'
import { data, loadStreets } from './fixture.ts'

const streets = loadStreets()
const pace = decodePace(Uint8Array.from(data('pace.bin')).buffer)
const idle = neutral()

test('head-to-head countdown holds both cars and restart preserves the actual race type', () => {
  const game = new Session(streets, pace)
  game.race(0, true)
  const first = game.trial!,
    opponent = first.duel!.rival
  const a = { ...game.car },
    b = { ...opponent }
  assert.ok(distance(a, b) >= 2)
  assert.equal(first.ghost(), undefined)
  assert.equal(first.rivalName, '')
  for (let t = 0; t < 2.9; t += fixedDt) game.step(fixedDt, { ...idle, gas: 1 })
  assert.equal(distance(game.car, a), 0)
  assert.equal(distance(opponent, b), 0)
  for (let t = 0; t < 2; t += fixedDt) game.step(fixedDt, idle)
  assert.ok(distance(b, opponent) > 2)
  game.headToHead = false
  game.selection = 2
  game.restart()
  assert.equal(game.selection, 0)
  assert.equal(game.headToHead, true)
  assert.ok(game.trial!.duel)
  assert.notEqual(game.trial!.duel, first.duel)
  assert.equal(game.trial!.time, -3)
  assert.equal(distance(game.trial!.duel!.rival, b), 0)
  game.race(1)
  assert.ok(!game.trial!.duel)
  assert.ok(game.trial!.ghost())
})

test('opponent contact breaks a clean run and triggers the crash cue', () => {
  const game = new Session(streets, pace)
  game.race(0, true)
  const trial = game.trial!
  trial.time = 0
  game.car.place(trial.route.at(14))
  trial.duel!.rival.place(trial.route.at(18.2))
  game.car.vx = -Math.sin(game.car.yaw) * 14
  game.car.vz = -Math.cos(game.car.yaw) * 14
  game.car.speed = 14
  game.step(fixedDt, idle)
  assert.equal(trial.hits, 1)
  assert.equal(trial.perfect, false)
  assert.ok(game.cues.includes('crash'))
})

test('only wins post rival records, preserving the time-trial ghost, splits and medals', () => {
  const game = new Session(streets, pace)
  const event = game.races[0],
    id = event.id
  game.save.records[id] = { time: event.targets[1], splits: pace[id].splits }
  const original = structuredClone(game.save.records),
    points = game.points
  // Gate sequencing and persistence in isolation. The driving tests exercise
  // navigation, physical contact and the full rival under wheel input.
  const finish = (seconds: number, otherTime: number) => {
    game.race(0, true)
    const t = game.trial!
    t.time = 0
    t.duel!.finish = otherTime
    const ticks = t.event.gates.length
    for (const gate of t.event.gates) t.update(seconds / ticks, t.route.at(gate), game.save)
    assert.equal(t.finished, true)
    assert.equal(t.trace.length, 0)
    assert.deepEqual(game.save.records, original)
    assert.equal(game.points, points)
    return t
  }
  assert.equal(finish(88, 85).victory, false)
  assert.equal(game.wins, 0)
  assert.equal(finish(90, 0).best, true)
  assert.equal(game.wins, 1)
  assert.equal(finish(92, 0).best, false)
  assert.equal(finish(78, 78).victory, true)
  assert.equal(finish(72, 70).best, false)
  assert.ok(Math.abs(game.save.wins[id] - 78) < 1e-6)
})

test('saved head-to-head wins keep the fastest valid time when tabs share progress', (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const storage = new Map<string, string>()
  const localStorage = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, v),
  }
  Object.defineProperty(globalThis, 'window', { value: { localStorage }, configurable: true })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'window', previous)
    else Reflect.deleteProperty(globalThis, 'window')
  })
  const one = new Journal(),
    two = new Journal()
  one.wins = { baja: 86, villas: 99, invalid: -12 }
  one.persist()
  two.wins = { baja: 92, river: 134 }
  two.persist()
  assert.deepEqual(new Journal().wins, { baja: 86, villas: 99, river: 134 })
})

test('winning each unique course unlocks stripes without changing the 42-star score', () => {
  const g = new Session(streets, pace)
  const count = g.races.length
  g.options.racingStripes = true
  g.save.wins.unknown = 9
  for (const race of g.races) {
    assert.equal(g.livery, false)
    assert.equal(g.champion, false)
    g.save.wins[race.id] = race.targets[1]
  }
  assert.equal(g.wins, count)
  assert.equal(g.points, 0)
  assert.equal(g.champion, true)
  assert.equal(g.livery, true)
  g.options.racingStripes = false
  assert.equal(g.livery, false)
})
