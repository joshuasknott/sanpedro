import test from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync, inflateSync } from 'node:zlib'
import { Trial } from '../src/game/trial.ts'
import { Session } from '../src/game/session.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { Journal } from '../src/game/save.ts'
import { spots, medal, formatTime } from '../src/game/events.ts'
import { data, loadStreets } from './fixture.ts'

const streets = loadStreets()
const game = new Session(streets)
const event = game.races[0]

test('timed starts, pause, and reset do not award a checkpoint', () => {
  game.race()
  const p = game.car,
    start = { x: p.x, z: p.z }
  for (let n = 0; n < 359; n++) game.step(fixedDt, { ...neutral(), gas: 1 })
  assert.equal(p.x, start.x)
  assert.equal(p.z, start.z)
  const race = game.trial!,
    cost = race.time
  game.open('pause')
  game.step(fixedDt, { ...neutral(), gas: 1 })
  assert.equal(race.time, cost)
  game.screen = 'drive'
  game.rescue()
  assert.deepEqual({ x: p.x, z: p.z }, start)
  assert.equal(race.time, cost)
  assert.equal(race.perfect, true)
  game.step(fixedDt, neutral())
  game.step(fixedDt, neutral())
  assert.ok(race.time >= 0)
  game.rescue()
  assert.equal(race.index, 0)
  assert.equal(race.perfect, false)
  game.exitOrEnter()
  assert.equal(game.walking, false)
})

test('wrong direction, bypassed flags and parallel roads give no credit', () => {
  const save = new Journal(),
    t = new Trial(event, save)
  t.time = 3
  const g = t.route.at(t.next)
  const past = t.route.at(t.next + 14)
  for (const p of [
    { ...g, yaw: g.yaw + Math.PI },
    past,
    t.route.at(t.route.length),
    { ...g, x: g.x + 14, z: g.z + 14 },
  ]) {
    t.update(fixedDt, p, save)
    assert.equal(t.index, 0)
  }
  assert.equal(t.update(fixedDt, g, save), 'gate')
  assert.equal(t.index, 1)
  t.update(fixedDt, g, save)
  assert.equal(t.index, 1)
})

test('all six trials record splits, award medals and preserve the best result', () => {
  const save = new Journal()
  for (const event of game.races) {
    const run = (time: number) => {
      const t = new Trial(event, save)
      for (const [i, gate] of event.gates.entries()) {
        t.time = (time * (i + 1)) / event.gates.length - fixedDt
        t.update(fixedDt, t.route.at(gate, 1), save)
      }
      assert.ok(t.finished)
      assert.equal(t.splits.length, event.gates.length)
      return t
    }
    const bronze = run(event.targets[2] - 0.01)
    assert.equal(bronze.medal, 1)
    const gold = run(event.targets[0] - 0.01)
    assert.ok(gold.best)
    assert.equal(gold.medal, 3)
    assert.equal(run(event.targets[1]).best, false)
    assert.equal(save.records[event.id].time, gold.time)
    assert.equal(medal(event, 0), 0)
  }
  assert.equal(save.points(game.races), 18)
  assert.equal(formatTime(59.999), '1:00.00')
})

test('ghost interpolation crosses the wrap at 180° without spinning', () => {
  const save = new Journal()
  save.loadGhost = () => [-200, 40, 3130, -100, 80, -3130]
  const t = new Trial(event, save)
  t.time = 0.05
  const ghost = t.ghost()!
  assert.equal(ghost.x, -7.5)
  assert.equal(ghost.z, 3)
  assert.ok(Math.abs(ghost.yaw - Math.PI) < 1e-6)
  t.time = 1
  assert.equal(t.ghost(), undefined)
})

test('passing the beach stop restores road directions without losing the postcard target', () => {
  const g = new Session(streets)
  g.roam()
  const access = g.trip!.at(g.trip!.length, 1)
  g.car.place(access)
  g.gps = g.trip!.length - 1
  g.step(fixedDt, neutral())
  const stop = g.message
  assert.equal(g.nearBeach, true)
  assert.ok(g.beachPath)
  // Pull onto the clear verge about 24 m from the entrance.
  g.car.place({ x: access.x - 9, z: access.z - 22, yaw: Math.PI / 8 })
  g.step(fixedDt, neutral())
  assert.equal(g.nearBeach, true)
  assert.equal(g.trip, undefined)
  g.exitOrEnter()
  assert.ok(g.walking)
  g.exitOrEnter()
  g.step(fixedDt, neutral())
  assert.equal(g.walking, false)
  assert.equal(g.nearBeach, true)
  assert.equal(g.trip, undefined)
  // This bend on Calle 9A is far from the access, but within 260 m of the sea.
  g.car.place({ x: -1475.62, z: 1901.95, yaw: 0 })
  g.step(fixedDt, neutral())
  assert.equal(g.nearBeach, false)
  assert.equal(g.trail, undefined)
  assert.notEqual(g.message, stop)
  assert.equal(g.target, 0)
  assert.ok(g.guide && g.guide.length > 125)
  assert.ok(g.instruction)
  g.car.place(access)
  g.navigate(0)
  assert.equal(g.nearBeach, true)
  g.exitOrEnter()
  assert.ok(g.walking && g.trail?.length)
  g.exitOrEnter()
  assert.equal(g.walking, false)
  assert.equal(g.nearBeach, true)
  g.navigate(1)
  assert.equal(g.nearBeach, false)
  assert.equal(g.trail, undefined)
  assert.ok(g.guide)
})

test('default route and the final walk reach Playa de Guadalmina', () => {
  game.title()
  game.roam()
  assert.equal(game.target, 0)
  assert.ok(game.trip && game.trip.length > 700)
  const end = game.trip.at(game.trip.length, 1)
  game.car.place(end)
  game.gps = game.trip.length - 1
  game.step(fixedDt, neutral())
  assert.equal(game.nearBeach, true)
  assert.ok(!game.trip)
  game.exitOrEnter()
  assert.ok(game.walking)
  const path = game.beachPath!
  // The first point is the parked car. Aim for the first bend beyond its bonnet.
  for (const next of path.slice(1)) {
    for (let i = 0; i < 1200; i++) {
      const p = game.walker
      if (Math.hypot(next.x - p.x, next.z - p.z) < 0.35) break
      p.yaw = Math.atan2(p.x - next.x, p.z - next.z)
      game.step(fixedDt, { ...neutral(), gas: 1, boost: true })
    }
    assert.ok(
      Math.hypot(next.x - game.walker.x, next.z - game.walker.z) < 0.4,
      JSON.stringify([next, game.walker, game.car.x, game.car.z]),
    )
  }
  assert.ok(game.save.found.has(0))
  assert.equal(game.destination, undefined)
  game.exitOrEnter()
  assert.ok(game.walking)
  game.rescue()
  assert.ok(!game.walking)
})

test('each postcard counts once and the film of a run can be reloaded', () => {
  const data = new Map<string, string>()
  const store = {
    setItem(k: string, v: string) {
      data.set(k, v)
    },
    getItem(k: string) {
      return data.get(k)
    },
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage: store } })
  try {
    const s = new Journal()
    s.options.camera = 2
    s.records.baja = { time: 80, splits: [12, 80] }
    s.found.add(1).add(1)
    s.persist()
    s.saveGhost('baja', 80, [2, 25, 4])
    const loaded = new Journal()
    assert.equal(loaded.options.camera, 2)
    assert.equal(loaded.points(game.races), 4)
    assert.deepEqual(loaded.loadGhost('baja'), [2, 25, 4])
    loaded.records.baja.time = 75
    assert.deepEqual(loaded.loadGhost('baja'), [])
    store.setItem(
      'alcantara.riviera.1',
      JSON.stringify({
        options: { paint: 500, camera: -2, quality: 'none', steering: 'foo' },
        records: { baja: { time: -12, splits: [null] }, river: { time: 25, splits: ['0'] } },
        found: [1, 1, -1, spots.length, 999, null, true, '2'],
      }),
    )
    const invalid = new Journal()
    assert.equal(invalid.options.camera, 0)
    assert.equal(invalid.options.quality, 'Auto')
    assert.equal(invalid.options.steering, true)
    assert.equal(invalid.points(game.races), 1)
    store.setItem('alcantara.riviera.1', '{')
    assert.equal(new Journal().saved, false)
    store.setItem = () => {
      throw new Error('quota')
    }
    s.persist()
    assert.equal(s.saved, false)
    assert.doesNotThrow(() => s.saveGhost('baja', 10, []))
  } finally {
    Reflect.deleteProperty(globalThis, 'window')
  }
})

test('packed terrain has bounded tile indices and complete compressed streams', () => {
  const relief = data('region.bin')
  assert.equal(relief.length, 297 * 277 * 2)
  for (let i = 0; i < relief.length; i += 2) {
    if (relief.readUInt16LE(i) > 18000) assert.fail('spurious terrain spike')
  }
  const fairways = data('fairways.bin')
  let tiles = 0
  for (let offset = 0; offset < fairways.length; tiles++) {
    const n = fairways.readUInt16LE(offset + 4),
      bytes = fairways.readUInt32LE(offset + 6)
    assert.ok(n > 0 && offset + 10 + bytes <= fairways.length)
    const block = inflateSync(fairways.subarray(offset + 10, offset + 10 + bytes))
    assert.ok(block.length > 9 * n && (block.length - 9 * n) % 6 === 0)
    offset += 10 + bytes
  }
  assert.equal(tiles, 47)
  const inflated = gunzipSync(data('surface.bin'))
  const words = new Int16Array(inflated.buffer, inflated.byteOffset, inflated.length / 2)
  let i = 0
  while (i < words.length) {
    const n = words[i + 2],
      tri = words[i + 3]
    i += 4 + 3 * n
    for (let j = 0; j < tri * 3; j++) {
      const index = words[i++]
      if (index < 0 || index >= n) assert.fail('terrain references a missing vertex')
    }
  }
  assert.equal(i, words.length)
})
