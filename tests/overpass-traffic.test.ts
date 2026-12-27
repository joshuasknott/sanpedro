import assert from 'node:assert/strict'
import test from 'node:test'
import { createOverpass } from '../src/centro/overpass-walk.ts'
import { distance } from '../src/math.ts'
import { Flow } from '../src/traffic/flow.ts'
import { loadStreets } from './fixture.ts'

test('A-7 drivers pass under a walker on the Guadalmina span but stop at road level', () => {
  const streets = loadStreets()
  const flow = new Flow(streets)
  const walker = { x: -1405.75, z: 702.17 }
  const { x, z } = walker
  const deck = createOverpass(streets.surface).deck(walker)
  assert.ok(deck !== undefined)
  const clearance = deck - streets.surface(x, z)
  assert.ok(clearance > 6)

  for (const height of [0, 0.15, clearance]) {
    flow.reset(x, z)
    let passed = false
    for (let i = 0; i < 100; i++) {
      flow.update(x, z, 0.1, undefined, height)
      if (flow.moving.some((d) => distance(d, walker) < d.r)) passed = true
    }
    assert.equal(passed, height === clearance)
    if (height !== clearance) assert.ok(flow.drivers.some((a) => distance(a.path, walker) < 12 && a.waiting > 2))
  }
})
