import assert from 'node:assert/strict'
import test from 'node:test'
import { Work } from '../src/estates/finishes.ts'
import { fronts, profiles } from '../src/estates/fronts.ts'
import { entrance } from '../src/estates/gates.ts'
import { layout } from '../src/estates/layout.ts'
import { dressNeighbour } from '../src/estates/neighbours.ts'
import { walls } from '../src/estates/walls.ts'
import { loadStreets } from './fixture.ts'

const selected = new Map([
  [15013, 'pyramids'],
  [14597, 'railings'],
  [49696, 'planter'],
  [50415, 'ochre'],
  [60646, 'fluted'],
  [35976, 'portico'],
  [458, 'courtyard'],
])

const plots = layout([])
const standard = profiles.filter(([key, era]) => key !== 53967 || era <= 0)
const surveyed = plots.slice(fronts.length - profiles.length)

test('only the seven street elevations receive custom joinery, including their corner returns', () => {
  assert.equal(surveyed.length, standard.length)
  assert.equal(profiles.length - standard.length, 2) // The through plot has its own street walls.
  assert.ok(plots.slice(0, -standard.length).every((p) => p.style.frontage === undefined))
  const gates = new Set<number>()
  for (const [i, { style, gate }] of surveyed.entries()) {
    const [key, era, , width] = standard[i]
    const expected = era > 0 ? selected.get(key) : undefined
    assert.equal(style.frontage, expected, String(key))
    if (!selected.has(key)) {
      // A previously unselected key must leave even the random finishes
      // and gate crown intact. This includes the separately built home.
      const original = structuredClone({ style, gate })
      dressNeighbour(key, original.style, original.gate)
      assert.deepEqual(original, { style, gate })
    }
    if (!expected || !gate) continue
    assert.ok(!gates.has(key))
    gates.add(key)
    assert.ok(Math.abs(2 * gate.half - gate.post - width / 10) < 1e-6)
    const copy = { ...gate, x: gate.x + 1, inset: gate.inset + 0.21, height: 0, crown: 1 }
    const expectedGate = { ...copy, height: gate.height, crown: gate.crown }
    dressNeighbour(key, { ...style }, copy)
    assert.deepEqual(copy, expectedGate)
  }
  assert.deepEqual(gates, new Set(selected.keys()))
  assert.ok(profiles.some(([key]) => key === 53967))
})

test('the neighbouring walls and recessed gates fit behind the footway at both detail levels', () => {
  const streets = loadStreets()
  let triangles = 0
  for (const plot of surveyed) {
    if (!plot.style.frontage) continue
    for (const fine of [false, true]) {
      const work = new Work()
      walls(streets, plot, work, fine)
      if (plot.gate) entrance(streets, plot.gate, plot.style, work, fine)
      triangles += work.count
      const geometry = work.build()
      const p = geometry.getAttribute('position')
      assert.ok(p.count > 0)
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          z = p.getZ(i),
          h = p.getY(i) - streets.height(x, z)
        assert.ok(h > -0.3 && h < 3.8, plot.style.frontage)
        const road = streets.nearest(x, z)
        assert.ok(road && road.edge >= 1.75, plot.style.frontage)
      }
      assert.ok(geometry.getAttribute('uv').array.every(Number.isFinite))
      geometry.dispose()
    }
  }
  // The previous generic fronts used roughly 7,800 triangles in total.
  assert.ok(triangles > 0 && triangles <= 7800, String(triangles))
})
