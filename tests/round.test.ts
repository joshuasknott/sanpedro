import test from 'node:test'
import assert from 'node:assert/strict'
import { data, loadStreets } from './fixture.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { Session } from '../src/game/session.ts'
import { createLie } from '../src/links/lie.ts'
import { Round, golfStars, holes } from '../src/links/round.ts'

const streets = loadStreets(),
  bytes = data('fairways.bin')
const sample = createLie(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer,
  streets,
)

test('a timed swing at each range mark finishes all four holes and banks a result', () => {
  const g = new Session(streets)
  g.teeOff(sample)
  const r = g.golf!
  assert.equal(g.screen, 'clubhouse')
  g.screen = 'golf'
  const idle = neutral(),
    pressed = { ...idle, slide: true }
  const step = (down = false) => g.step(fixedDt, down ? pressed : idle)
  const tap = () => {
    step(true)
    step()
  }
  step()
  for (let i = 0; i < holes.length; i++) {
    assert.equal(r.index, i)
    assert.equal(r.lie.kind, 2)
    let shots = 0
    while (r.phase !== 'score' && ++shots <= 6) {
      assert.equal(r.phase, 'address')
      // Players can tap twice for power or hold the club button until release.
      const tapMode = shots % 2 === 0
      if (tapMode) tap()
      else step(true)
      assert.equal(r.phase, 'charge')
      let n = 0
      while (r.power < r.mark && n++ < 300) step(!tapMode)
      if (tapMode) tap()
      else step()
      assert.equal(String(r.phase), 'swing')
      let ticks = 0
      while (['swing', 'flight', 'settle'].includes(r.phase) && ticks++ < 3600) step()
      assert.ok(ticks < 3600)
    }
    assert.equal(r.phase, 'score')
    assert.ok(r.scores[i] > 0 && r.scores[i] < 6)
    tap()
  }
  assert.equal(String(g.screen), 'scorecard')
  assert.equal(g.save.golf, r.total)
  assert.equal(g.points, golfStars(r.total))
  assert.equal(golfStars(r.total), 3)
  console.log('Par 12, timed strokes by hole', r.scores)
  g.title()
  assert.equal(g.golf, undefined)
  g.roam()
  assert.ok(g.active && !g.walking)
})

test('aiming, changing club, planning and cancelling a swing leave the lie untouched', () => {
  const r = new Round(sample, []),
    start = { ...r.ball },
    yaw = r.yaw,
    club = r.club
  r.shift(1)
  assert.notEqual(r.club, club)
  r.pan(0.21)
  assert.ok(Math.abs(r.yaw - yaw) > 0.1)
  r.survey()
  assert.ok(r.viewFromAbove)
  r.press()
  assert.ok(!r.viewFromAbove)
  r.interrupt()
  assert.equal(r.phase, 'address')
  r.reset()
  assert.equal(r.yaw, yaw)
  assert.deepEqual(r.ball, start)
  assert.equal(r.strokes, 0)
})

test('misses incur a penalty and the stroke limit advances to the next tee', () => {
  const r = new Round(sample, [])
  const tick = () => r.step(fixedDt, neutral())
  tick()
  for (let i = 0; i < 3; i++) {
    r.pan(Math.PI / 2)
    r.strike(1)
    let n = 0
    while (!r.ready && String(r.phase) !== 'score' && n++ < 500) {
      if (r.moving) r.press()
      tick()
    }
    assert.equal(r.strokes, (i + 1) * 2)
    if (i < 2) assert.deepEqual(r.origin, r.hole.start)
  }
  assert.equal(r.phase, 'score')
  r.press()
  assert.equal(r.index, 1)
  assert.equal(r.strokes, 0)
  assert.deepEqual(r.scores, [6])
})
