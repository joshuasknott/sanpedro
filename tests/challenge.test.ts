import test from 'node:test'
import assert from 'node:assert/strict'
import { formatTime } from '../src/game/events.ts'
import { canShare, challengeLink, readChallenge, challengePace } from '../src/game/challenge.ts'
import { Session } from '../src/game/session.ts'
import { fixedDt } from '../src/game/physics.ts'
import { decodePace } from '../src/game/pace.ts'
import { data, loadStreets } from './fixture.ts'

const streets = loadStreets()
const runs = decodePace(Uint8Array.from(data('pace.bin')).buffer)
const sample = new Session(streets, runs)
const base = 'https://example.org/sanpedro/'
const course = sample.races[0]

test('An offline challenge points to the public course and excludes local paths', () => {
  const times = runs[course.id].splits
  const url = challengeLink('file:///home/player/games/San%20Pedro.html?lang=es', course, times)
  assert.equal(url, challengeLink('https://joshuasknott.github.io/sanpedro/', course, times))
  assert.equal(readChallenge(new URL(url).hash, sample.races)?.id, course.id)
})

test('The six challenge links retain every 120 Hz gate split and strip unrelated URL state', () => {
  let count = 0
  for (const event of sample.races) {
    const pace = runs[event.id]
    const original = pace.splits.map((s, i) => Math.round(s / fixedDt + i * 130) * fixedDt)
    const before = [...original]
    const url = new URL(challengeLink(base + '?campaign=example#old', event, original))
    assert.equal(url.origin + url.pathname, base)
    assert.equal(url.search, '')
    assert.ok(!url.hash.includes('example'))
    assert.ok(!url.hash.includes('old#'))
    assert.ok(url.href.length < 768)
    const challenge = readChallenge(url.hash, sample.races)!
    assert.equal(challenge.id, event.id)
    assert.deepEqual(challenge.splits, original)
    assert.deepEqual(original, before)
    for (let i = 0; i < original.length; i++) {
      const s = original[i]
      const frame = challengePace(s, challenge, pace.splits)!
      assert.ok(Math.abs(frame.seconds - pace.splits[i]) < 1e-7)
      assert.ok(frame.ratio > 0)
      if (i > 0) assert.ok(challengePace(s - 0.0001, challenge, pace.splits)!.seconds < frame.seconds)
      count++
    }
    assert.equal(challengePace(challenge.time + fixedDt, challenge, pace.splits), undefined)
  }
  assert.equal(count, 140)
})

test('Invalid, stale, wrongly sized or impossible splits cannot affect gameplay', () => {
  const valid = new URL(challengeLink(base, course, runs.baja.splits)).hash
  assert.throws(() => challengeLink(base, course, [0]))
  const head = valid.slice(0, valid.lastIndexOf('/') + 1)
  const times = valid.slice(head.length).split('-')
  const bad = (i: number, v: string) => head + times.map((t, k) => (k === i ? v : t)).join('-')
  for (const hash of [
    '',
    valid + '-9394',
    valid.slice(0, valid.lastIndexOf('-')),
    valid.replace('baja', 'constructor'),
    valid.replace('baja', 'links'),
    bad(0, '01'),
    bad(0, '1'),
    bad(0, '-1'),
    bad(0, '2.8'),
    bad(0, '0'),
    bad(1, times[0]),
    bad(1, 'NaN'),
    bad(2, '<button>'),
    bad(0, '3'.repeat(900)),
    bad(times.length - 1, '5000000'),
  ]) {
    assert.equal(readChallenge(hash, sample.races), undefined, hash.slice(0, 80))
  }
})

test('Challenge overrides the ghost only in its own trial and only the player can win a medal', () => {
  const g = new Session(streets, runs)
  g.options.rival = 'Solo'
  const split = runs.baja.splits.map((s) => s * 1.4)
  g.challenge = readChallenge(new URL(challengeLink(base, course, split)).hash, g.races)
  g.race(0)
  const trial = g.trial!
  assert.equal(trial.rivalName, 'Challenge')
  assert.ok(trial.ghost())
  for (const [i, gate] of course.gates.entries()) {
    trial.time = trial.challenge!.splits[i]
    const p = trial.ghost()!,
      ref = runs.baja.sample(runs.baja.splits[i])
    assert.ok(Math.hypot(p.x - ref.x, p.z - ref.z) < 0.01)
    assert.equal(g.points, 0)
    trial.time = trial.challenge!.splits[i] + 1 - fixedDt
    trial.update(fixedDt, trial.route.at(gate), g.save)
    assert.ok(Math.abs(trial.gap - 1) < 1e-6)
  }
  assert.equal(trial.finished, true)
  assert.equal(g.save.records.baja.time, trial.time)
  assert.equal(g.points, trial.medal)
  g.restart()
  assert.equal(g.trial!.challenge, g.challenge)
  assert.equal(g.trial!.rivalName, 'Challenge')
  g.race(0, true)
  assert.ok(!g.trial!.challenge && !g.trial!.ghost())
  g.race(1)
  assert.ok(!g.trial!.challenge && !g.trial!.ghost())
  assert.equal(g.options.rival, 'Solo')
})

test('dismissing a completed challenge preserves its result but clears the retry target', () => {
  const g = new Session(streets, runs)
  const hash = new URL(challengeLink(base, course, runs.baja.splits)).hash
  const original = readChallenge(hash, g.races)!
  g.challenge = original
  g.race(0)
  const trial = g.trial!
  const start = { x: g.car.x, z: g.car.z }
  g.rescue()
  assert.deepEqual({ x: g.car.x, z: g.car.z }, start)
  assert.equal(trial.perfect, true)
  for (const [i, gate] of course.gates.entries()) {
    trial.time = original.splits[i] - fixedDt
    trial.update(fixedDt, trial.route.at(gate), g.save)
  }
  assert.ok(trial.finished)
  // Returning to the original hash creates a fresh object with the same splits.
  g.challenge = readChallenge(hash, g.races)
  g.dismissChallenge()
  assert.equal(trial.challenge, original)
  g.restart()
  assert.equal(g.trial!.challenge, undefined)
})

test('Dismiss switches the active challenge ghost back to the configured rival', () => {
  const g = new Session(streets, runs)
  g.options.rival = 'Gold'
  g.challenge = readChallenge(new URL(challengeLink(base, course, runs.baja.splits)).hash, g.races)
  g.race(0)
  const trial = g.trial!
  trial.progress = 83
  g.saySplit('Challenge', -0.25)
  g.dismissChallenge()
  assert.equal(trial.rivalName, 'Gold')
  assert.equal(trial.progress, 83)
  assert.equal(g.message, undefined)
  assert.equal(g.challenge, undefined)
  assert.equal(trial.challenge, undefined)
  g.restart()
  assert.equal(g.trial!.rivalName, 'Gold')
})

test('new links cannot replace the active challenge or turn a plain restart into a challenge', () => {
  const g = new Session(streets, runs)
  const link = (index: number, scale = 1) => {
    const event = g.races[index]
    const splits = runs[event.id].splits.map((t) => t * scale)
    return readChallenge(new URL(challengeLink(base, event, splits)).hash, g.races)!
  }
  const first = link(0)
  g.challenge = first
  g.race(0)
  for (const pending of [link(1), link(0, 1.2)]) {
    g.challenge = pending
    const selected = g.races.findIndex((r) => r.id === pending.id)
    g.selection = selected
    g.restart()
    assert.equal(g.selection, selected)
    assert.equal(g.trial!.challenge, first)
    assert.equal(g.challenge, pending)
    g.dismissChallenge()
    assert.equal(g.challenge, undefined)
    assert.equal(g.trial!.challenge, first)
    g.restart()
    assert.equal(g.trial!.rivalName, 'Challenge')
  }
  for (const duel of [false, true]) {
    g.challenge = undefined
    g.race(0, duel)
    g.challenge = first
    g.restart()
    assert.equal(!!g.trial!.duel, duel)
    assert.equal(g.trial!.challenge, undefined)
    assert.equal(g.challenge, first)
    g.race(0)
    assert.equal(g.trial!.challenge, first)
  }
})

test('Link and finish display ties on the same centisecond', () => {
  let t = -3
  for (let i = 0; i < 15369 + 360; i++) t += fixedDt
  assert.equal(formatTime(15369 * fixedDt), '2:08.08')
  assert.equal(formatTime(t), formatTime(15369 * fixedDt))
  const long = [...runs.baja.splits]
  long[long.length - 1] = 36001
  assert.equal(canShare(course, long), false)
  assert.throws(() => challengeLink(base, course, long))
})
