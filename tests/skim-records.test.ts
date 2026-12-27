import test from 'node:test'
import assert from 'node:assert/strict'
import { Journal } from '../src/game/save.ts'

function storage(t: test.TestContext) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const values = new Map<string, string>()
  const localStorage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage } })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'window', previous)
    else Reflect.deleteProperty(globalThis, 'window')
  })
  return localStorage
}

test('skips rank first, with ties decided at the displayed tenth of a metre', (t) => {
  storage(t)
  const journal = new Journal()
  assert.equal(journal.saveThrow(0, 12), false)
  assert.equal(journal.saveThrow(4, 40), true)
  assert.equal(journal.saveThrow(5, 21.01), true)
  assert.equal(journal.saveThrow(4, 50), false)
  assert.equal(journal.saveThrow(5, 21.04), false)
  assert.equal(journal.saveThrow(5, 21.06), true)
  assert.deepEqual(new Journal().skim, { count: 5, metres: 21.1 })
})

test('stale tabs preserve a newer skim during unrelated saves and compare throws against it', (t) => {
  storage(t)
  const other = new Journal()
  const stale = new Journal()
  new Journal().saveThrow(6, 32)
  other.golf = 11
  other.persist()
  assert.equal(stale.saveThrow(6, 31), false)
  const loaded = new Journal()
  assert.deepEqual(loaded.skim, { count: 6, metres: 32 })
  assert.equal(loaded.golf, 11)
})

test('a failed read keeps a personal best in memory without overwriting unseen progress', (t) => {
  const store = storage(t)
  const journal = new Journal()
  new Journal().saveThrow(4, 20)
  const read = store.getItem
  store.getItem = () => {
    throw new Error('unavailable')
  }
  assert.equal(journal.saveThrow(5, 25), true)
  assert.equal(journal.saved, false)
  assert.deepEqual(journal.skim, { count: 5, metres: 25 })
  store.getItem = read
  assert.deepEqual(new Journal().skim, { count: 4, metres: 20 })
  journal.persist()
  assert.deepEqual(new Journal().skim, journal.skim)
})

test('invalid stored skims are ignored without losing other progress', (t) => {
  const store = storage(t)
  for (const [count, metres] of [
    [0, 12],
    [2.5, 12],
    [19, 12],
    [3, 0],
    [3, 200],
    [3, '12'],
  ]) {
    store.setItem('alcantara.riviera.1', JSON.stringify({ skim: { count, metres }, golf: 11 }))
    const loaded = new Journal()
    assert.equal(loaded.skim, undefined, JSON.stringify({ count, metres }))
    assert.equal(loaded.golf, 11)
  }
})
