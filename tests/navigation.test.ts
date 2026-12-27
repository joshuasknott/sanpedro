import test from 'node:test'
import assert from 'node:assert/strict'
import { Navigator } from '../src/game/route.ts'
import { distance } from '../src/math.ts'
import { road, town } from './fixture.ts'

test('one-way streets force a detour even along a single segment', () => {
  const n = new Navigator(
    town([road([0, 0, 0, -100], true), road([0, -100, 12, -100, 12, 0, 0, 0], true, 'Calle 9')]),
  )
  const a = { x: 0.5, z: -20 },
    b = { x: 0, z: -73 }
  for (let i = 0; i < 10; i++) {
    const outbound = n.via([a, b])!,
      returning = n.via([b, a])!
    assert.equal(outbound.length, 53)
    assert.equal(returning.length, 171)
    assert.equal(returning.turns[0].name, 'Calle 9')
    assert.ok(returning.turns[0].delta < 0)
    assert.equal(returning.at(31).z, -100)
  }
})

test('no invented connections between disconnected roads or opposite-way edges', () => {
  const n = new Navigator(town([road([0, 0, 0, -100], true), road([24, 0, 24, -100])]))
  assert.equal(
    n.via([
      { x: 0, z: -5 },
      { x: 24, z: -33 },
    ]),
    undefined,
  )
  assert.equal(
    n.via([
      { x: 0, z: -96 },
      { x: 0, z: -5 },
    ]),
    undefined,
  )
  assert.equal(
    n.via([
      { x: 0, z: -5 },
      { x: 0, z: -96 },
    ])?.length,
    91,
  )
})

test('right lane, clamping and near-point projection on a bent road', () => {
  const n = new Navigator(town([road([0, 0, 0, -100, 35, -100])]))
  const r = n.via([
    { x: 0, z: -10 },
    { x: 32, z: -100 },
  ])!
  assert.deepEqual(r.closest({ x: 3, z: -75 }), { s: 65, distance: 3 })
  assert.equal(r.closest({ x: 3, z: -75 }, 0, 60).s, 60)
  assert.equal(r.closest({ x: 3, z: -75 }, 80, 121).s, 80)
  assert.ok(r.at(27, 1).x > 1)
  assert.ok(r.at(100, 1).z > -99)
  assert.ok(distance(r.at(-99), { x: 0, z: -10 }) < 0.01)
  assert.ok(distance(r.at(500), { x: 32, z: -100 }) < 0.01)
})
