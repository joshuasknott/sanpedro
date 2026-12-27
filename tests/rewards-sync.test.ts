import test from 'node:test'
import assert from 'node:assert/strict'
import { decodePace } from '../src/game/pace.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { Journal } from '../src/game/save.ts'
import { Session } from '../src/game/session.ts'
import { data, loadStreets } from './fixture.ts'

const streets = loadStreets()
const pace = decodePace(Uint8Array.from(data('pace.bin')).buffer)
const idle = neutral()
const progressKey = 'alcantara.riviera.1'
const optionsKey = progressKey + '.options'

function tabs(t: test.TestContext) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const values = new Map<string, string>()
  const localStorage = {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage } })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'window', previous)
    else Reflect.deleteProperty(globalThis, 'window')
  })
  return { g: new Session(streets, pace), other: new Journal(), localStorage }
}

function finish(g: Session, time: number) {
  const trial = g.trial!
  for (const [i, gate] of trial.event.gates.entries()) {
    trial.time = (time * (i + 1)) / trial.event.gates.length - fixedDt
    g.car.place(trial.route.at(gate, 1))
    g.step(fixedDt, idle)
  }
  assert.equal(g.screen, 'result')
  return trial
}

test('a storage read failure still lets the player earn a local result', (t) => {
  const { g, localStorage } = tabs(t)
  g.race(0)
  localStorage.getItem = () => {
    throw Error('unavailable')
  }
  assert.ok(finish(g, 85).best)
  assert.equal(g.save.saved, false)
  assert.equal(g.points, 3)
  assert.equal(g.reward?.need, 3)
})

test('a failed progress read cannot replace a faster replay from another tab', (t) => {
  const { g, other, localStorage } = tabs(t)
  g.race(0)
  other.records.baja = { time: 81, splits: [12, 81] }
  other.persist()
  other.saveGhost('baja', 81, [1, 2, 3])
  const read = localStorage.getItem
  localStorage.getItem = (key) => {
    if (key === progressKey) throw Error('unavailable')
    return read(key)
  }
  assert.ok(finish(g, 120).best)
  assert.equal(g.save.saved, false)
  assert.ok(g.save.loadGhost('baja').length)
  localStorage.getItem = read
  const loaded = new Journal()
  assert.equal(loaded.records.baja.time, 81)
  assert.deepEqual(loaded.loadGhost('baja'), [1, 2, 3])
})

test('a faster save between the record and ghost writes keeps the faster ghost', (t) => {
  const { g, other } = tabs(t)
  g.save.records.baja = { time: 120, splits: [20, 120] }
  g.save.persist()
  other.records.baja = { time: 81, splits: [12, 81] }
  other.persist()
  other.saveGhost('baja', 81, [1, 2, 3])
  g.save.saveGhost('baja', 120, [4, 5, 6])
  assert.deepEqual(new Journal().loadGhost('baja'), [1, 2, 3])
})

test('settings survive reload before the first drive and a stale tab finishing a race', (t) => {
  const { g, other, localStorage } = tabs(t)
  assert.equal(other.options.rain, false)
  other.options.rain = true
  other.options.haptics = false
  other.options.units = 'mph'
  other.persistOptions()
  assert.equal(localStorage.getItem(progressKey), null)
  assert.equal(new Journal().options.units, 'mph')
  g.race(0)
  finish(g, 81)
  const loaded = new Journal()
  assert.equal(loaded.options.units, 'mph')
  assert.equal(loaded.options.rain, true)
  assert.equal(loaded.options.haptics, false)
  assert.equal(loaded.points(g.races), 3)
})

test('a settings write cannot erase a race finished during the write', (t) => {
  const { g, other, localStorage } = tabs(t)
  g.race(0)
  const write = localStorage.setItem
  localStorage.setItem = (key, value) => {
    localStorage.setItem = write
    finish(g, 81)
    return write(key, value)
  }
  other.options.muted = true
  other.persistOptions()
  const loaded = new Journal()
  assert.equal(loaded.options.muted, true)
  assert.equal(loaded.records.baja.time, 81)
  assert.ok(loaded.loadGhost('baja').length)
  assert.equal(loaded.points(g.races), 3)
})

test('missing, corrupt or unreadable preferences fall back to legacy options without losing progress', (t) => {
  const { localStorage } = tabs(t)
  localStorage.setItem(progressKey, JSON.stringify({ options: { camera: 2 }, golf: 11 }))
  assert.equal(new Journal().options.camera, 2)
  localStorage.setItem(optionsKey, '{')
  assert.equal(new Journal().options.camera, 2)
  const read = localStorage.getItem
  localStorage.getItem = (key) => {
    if (key === optionsKey) throw Error('unavailable')
    return read(key)
  }
  const loaded = new Journal()
  assert.equal(loaded.options.camera, 2)
  assert.equal(loaded.golf, 11)
  assert.equal(loaded.saved, true)
})

test('settings can be saved and loaded even when progress cannot be read', (t) => {
  const { localStorage } = tabs(t)
  const read = localStorage.getItem
  localStorage.getItem = (key) => {
    if (key === progressKey) throw Error('unavailable')
    return read(key)
  }
  const current = new Journal()
  current.options.quality = 'Eco'
  current.persistOptions()
  assert.equal(current.saved, false)
  const loaded = new Journal()
  assert.equal(loaded.saved, false)
  assert.equal(loaded.options.quality, 'Eco')
})

test('a faster time posted during a trial keeps its ghost and does not award another best or paint', (t) => {
  const { g, other } = tabs(t)
  g.race(0)
  other.records.baja = { time: 81, splits: [12, 81] }
  other.persist()
  other.saveGhost('baja', 81, [1, 2, 3, 4, 5, 6])
  const trial = finish(g, 120)
  assert.equal(trial.medal, 1)
  assert.equal(trial.best, false)
  assert.equal(g.points, 3)
  assert.equal(g.reward, undefined)
  assert.deepEqual(new Journal().loadGhost('baja'), [1, 2, 3, 4, 5, 6])
})

test('only stars added by this finish unlock a paint, even if the record improves', (t) => {
  const { g, other } = tabs(t)
  g.race(0)
  other.found.add(1).add(2).add(3)
  other.persist()
  assert.ok(finish(g, 120).best)
  assert.equal(g.points, 4)
  assert.equal(g.reward?.need, undefined)
  g.restart()
  assert.ok(finish(g, 85).best)
  assert.equal(g.points, 6)
  assert.equal(g.reward?.need, 6)
  other.found.add(4).add(5).add(6).add(7)
  other.persist()
  g.save.persist()
  assert.equal(g.points, 10)
  assert.equal(g.reward?.need, 6)
})

test('winning a duel after another tab wins faster leaves the best win intact', (t) => {
  const { g, other } = tabs(t)
  g.race(0, true)
  other.wins.baja = 85
  other.persist()
  const trial = finish(g, 90)
  assert.equal(trial.victory, true)
  assert.equal(trial.best, false)
  assert.equal(g.save.wins.baja, 85)
  assert.equal(g.wins, 1)
  assert.equal(g.points, 0)
})

test('courier compares both score and rating with the latest completed round', (t) => {
  const { g, other } = tabs(t)
  g.deliver(0)
  const job = g.job!
  other.deliveries[job.round.id] = { score: 3500, rating: 3 }
  other.persist()
  job.remaining = 20
  for (const stop of job.round.stops) {
    g.car.place({ ...stop, yaw: 0 })
    for (let i = 0; i < 78; i++) g.step(fixedDt, idle)
  }
  assert.equal(g.screen, 'receipt')
  assert.equal(job.rating, 2)
  assert.equal(g.bestDelivery, false)
  assert.equal(g.reward, undefined)
  assert.deepEqual(g.save.deliveries, other.deliveries)
})

test('golf compares a finished round against the latest score once', (t) => {
  const { g, other } = tabs(t)
  g.teeOff(() => ({ kind: 3, y: 0, dx: 0, dz: 0 }))
  g.screen = 'golf'
  other.golf = 11
  other.persist()
  const r = g.golf!
  r.index = 3
  r.scores.push(3, 3, 3)
  r.strokes = 5
  r.strike(0.01)
  for (let i = 0; i < 500 && r.phase !== 'score'; i++) {
    if (r.moving) r.press()
    g.step(fixedDt, idle)
  }
  assert.equal(r.phase, 'score')
  assert.equal(r.total, 15)
  assert.equal(r.best, false)
  assert.equal(g.reward, undefined)
  assert.equal(g.save.golf, 11)
})

test('a postcard and drift already banked elsewhere do not announce duplicate rewards', (t) => {
  const { g, other } = tabs(t)
  g.roam(7)
  other.found.add(0).add(1).add(7)
  other.bestSlide = 200
  other.persist()
  g.combo = 125
  g.chainTime = fixedDt
  g.step(fixedDt, idle)
  assert.equal(g.save.bestSlide, 200)
  assert.notEqual(g.message?.text, 'New drift best')
  g.roam(9)
  other.found.add(9)
  other.persist()
  for (let i = 0; i < 12; i++) g.step(fixedDt, idle)
  assert.ok(g.save.found.has(9))
  assert.ok(!g.cues.includes('collect'))
})
