import test from 'node:test'
import assert from 'node:assert/strict'
import { spots } from '../src/game/events.ts'
import { fixedDt, neutral, type Input } from '../src/game/physics.ts'
import { Session } from '../src/game/session.ts'
import { Interface } from '../src/ui/panel.ts'
import { sampleSea } from '../src/world/waves.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const sea = sampleSea(streets)
const game = new Session(streets)
// Exercise the menu commands without mounting the HUD.
const ui: Interface = Object.assign(Object.create(Interface.prototype), {
  game,
  show() {},
  notify() {},
  flushInput() {},
})

function ticks(n: number, input: Partial<Input> = {}) {
  const held = { ...neutral(), ...input }
  for (let i = 0; i < n; i++) game.step(fixedDt, held)
}

function beach(name = 'Playa de Guadalmina') {
  const spot = spots.find((p) => p.name === name)!
  game.title()
  game.time = 0
  game.roam()
  game.navigate()
  game.exitOrEnter()
  assert.ok(game.walking)
  Object.assign(game.walker, { x: spot.x, z: spot.z, yaw: Math.PI })
  ticks(12, { gas: 1 })
  assert.equal(game.skimSpot?.name, name)
  ui.command('horn')
  assert.equal(game.screen, 'skim')
  return game.skim!
}

test('the beach game requires a nearby walker, even if the car is at the beach', () => {
  game.title()
  game.roam()
  game.navigate()
  game.exitOrEnter()
  assert.ok(game.walking)
  game.startSkimming()
  assert.equal(game.skim, undefined)
  game.exitOrEnter()
  assert.equal(game.walking, false)
  const { x, z } = spots[0]
  game.car.place({ x, z, yaw: 0 })
  Object.assign(game.walker, { x, z })
  game.startSkimming()
  assert.equal(game.skim, undefined)
})

test('pausing cancels a charge and a held input cannot throw on resume', () => {
  const s = beach()
  ticks(48, { slide: true, slideAt: 100, steer: 1 })
  assert.ok(s.power > 0)
  assert.notEqual(s.yaw, s.site.yaw)
  const { time } = game
  ui.command('cancel')
  assert.equal(game.screen, 'skimPause')
  ticks(60, { slide: true })
  assert.equal(game.time, time)
  ui.command('cancel')
  assert.equal(game.screen, 'skim')
  ticks(42, { slide: true })
  ticks(40)
  assert.equal(s.phase, 'ready')
  assert.equal(s.power, 0)
  assert.equal(s.throws, 0)
  ticks(36, { slide: true })
  assert.equal(s.phase, 'charge')
  ticks(1, { slideCancelled: true })
  ticks(40)
  assert.equal(s.phase, 'ready')
  assert.equal(s.power, 0)
  assert.equal(s.throws, 0)
})

test('event timestamps distinguish a tap from a hold within the same 120 Hz tick', () => {
  for (const ms of [239, 240]) {
    const s = beach()
    ticks(29, { slide: true, slideAt: 100 })
    const power = s.power
    ticks(1, { slideAt: 100 + ms })
    if (ms === 239) {
      ticks(32)
      assert.equal(s.phase, 'charge')
      assert.ok(s.power > power)
      ticks(2, { slide: true, slideAt: 610 })
      assert.equal(s.phase, 'charge')
      ticks(1, { slideAt: 628 })
    } else assert.equal(s.power, power)
    assert.equal(s.phase, 'cast')
    assert.equal(s.throws, 0)
    ticks(32)
    assert.equal(s.throws, 1)
  }
})

function throwStone(sweet: boolean) {
  const s = game.skim!
  ticks(1)
  ticks(36, { slide: true })
  if (sweet) {
    for (let i = 0; i < 240 && s.power < s.target; i++) ticks(1, { slide: true })
    assert.ok(Math.abs(s.power - s.target) < 0.02)
  } else assert.ok(s.power < s.target / 2)
  ticks(1)
  assert.equal(s.phase, 'cast')
  let range = 0
  for (let i = 0; i < 1200 && !s.flight?.sunk; i++) {
    ticks(1)
    const f = s.flight
    if (!f) continue
    assert.ok([f.x, f.y, f.z, f.range, f.rotation].every(Number.isFinite))
    assert.ok(f.range > range)
    range = f.range
  }
  assert.equal(s.phase, 'result')
  const f = s.flight!
  assert.ok(f.sunk)
  assert.equal(f.hits.length, f.count + 1)
  let previous = 0
  for (const [i, hit] of f.hits.entries()) {
    assert.ok(hit.at > previous && hit.at <= game.time)
    assert.ok(hit.z > streets.shore(hit.x))
    assert.equal(hit.y, sea(hit.x, hit.z, hit.at))
    assert.equal(hit.last, i === f.count)
    previous = hit.at
  }
  return f
}

for (const name of ['Playa de Guadalmina', 'Calle 12']) {
  test(name + ' restores the walker on exit and rewards a well-timed release on replay', () => {
    const first = beach(name)
    const walker = { ...game.walker }
    assert.equal(first.site.name, name)
    assert.equal(game.focus, first.site)
    const weak = throwStone(false)
    ui.command('cancel')
    assert.equal(game.screen, 'skimPause')
    ui.handle('skimLeave')
    assert.equal(game.screen, 'drive')
    assert.equal(game.skim, undefined)
    assert.ok(game.walking)
    assert.deepEqual(game.focus, walker)
    ui.command('horn')
    assert.equal(game.screen, 'skim')
    const next = game.skim!
    assert.deepEqual(next.site, first.site)
    assert.equal(next.phase, 'ready')
    assert.equal(next.flight, undefined)
    assert.equal(next.throws, 0)
    const good = throwStone(true)
    assert.ok(good.count >= 5 && good.count > weak.count)
    assert.ok(good.range > weak.range)
    ticks(60)
    ticks(1, { slide: true })
    ticks(1)
    assert.equal(next.phase, 'ready')
    assert.equal(next.flight, undefined)
    assert.equal(next.throws, 1)
  })
}
