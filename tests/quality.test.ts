import assert from 'node:assert/strict'
import test from 'node:test'
import { AutoQuality } from '../src/view/quality.ts'

function run(q: AutoQuality, rate: number, seconds: number) {
  for (let i = 0; i < rate * seconds; i++) q.update(1 / rate)
}

test('60 Hz users recover from a slow section without exceeding their initial preset', () => {
  for (const mobile of [true, false]) {
    const q = new AutoQuality(mobile)
    q.update(NaN)
    q.update(Infinity)
    q.update(-1)
    run(q, 60, 18)
    assert.equal(q.level, q.initial)
    run(q, 25, 6)
    assert.ok(q.level < q.initial)
    run(q, 60, 6)
    assert.ok(q.level < q.initial)
    run(q, 60, 45)
    assert.equal(q.level, q.initial)
  }
})

test('small-memory desktops earn the first post-processing targets from actual frame times', () => {
  for (const hint of [undefined, NaN, 0, 8, 16]) assert.equal(new AutoQuality(false, hint).level, 2)
  for (const hint of [0.5, 1, 2, 4]) {
    const q = new AutoQuality(false, hint)
    assert.equal(q.level, 1)
    run(q, 46, 24)
    assert.equal(q.level, 1)
    run(q, 60, 12)
    assert.equal(q.level, 2)
    run(q, 18, 1.5)
    assert.equal(q.level, 1)
    run(q, 60, 12)
    assert.equal(q.level, 1)
  }
  const phone = new AutoQuality(true, 4)
  run(phone, 60, 20)
  assert.equal(phone.level, 1)
})

test('sustained low frame rate drops a level quickly without reacting to an isolated hitch', () => {
  for (const hz of [7, 12, 20]) {
    const q = new AutoQuality(false)
    run(q, hz, 1.45)
    assert.equal(q.level, 1)
    run(q, hz, 1.45)
    assert.equal(q.level, 0)
  }
  const q = new AutoQuality(false)
  for (let i = 0; i < 6; i++) {
    q.update(0.23)
    run(q, 60, 0.9)
  }
  assert.equal(q.level, 2)
})

test('short stalls, warps and fast refresh are bounded', () => {
  const q = new AutoQuality(false)
  for (let i = 0; i < 100; i++) {
    q.reset()
    q.update(20)
    run(q, 8, 0.75)
  }
  assert.equal(q.level, 2)
  run(q, 120, 60)
  assert.equal(q.level, 3)
  run(q, 10, 26)
  assert.equal(q.level, 0)
  run(q, 50, 60)
  assert.equal(q.level, 0)
})

test('do not repeatedly probe a struggling preset in the same neighbourhood', () => {
  const q = new AutoQuality(false)
  run(q, 25, 4)
  run(q, 60, 15)
  assert.equal(q.level, 2)
  run(q, 25, 4)
  assert.equal(q.level, 1)
  run(q, 60, 14)
  assert.equal(q.level, 1)
  run(q, 60, 16)
  assert.equal(q.level, 2)
})

test('a stable lower level does not erase the backoff for an expensive upgrade', () => {
  const q = new AutoQuality(true)
  const probes: number[] = []
  for (let t = 0; t < 310;) {
    const previous = q.level
    const dt = previous === 0 ? 1 / 60 : 1 / 25
    t += dt
    q.update(dt)
    if (q.level > previous) probes.push(t)
  }
  // After the early retries, each failed upgrade waits the full 90 s.
  assert.ok(probes.length >= 5 && probes.length <= 6, String(probes))
  assert.ok(probes[3] - probes[2] >= 90)
  assert.ok(probes[4] - probes[3] >= 90)
  run(q, 60, 150)
  assert.equal(q.level, q.initial)
  // A genuinely successful upgrade should let the next recovery probe early.
  run(q, 25, 5)
  assert.equal(q.level, 0)
  run(q, 60, 16)
  assert.equal(q.level, q.initial)
})
