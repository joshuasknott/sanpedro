import assert from 'node:assert/strict'
import test from 'node:test'
import { fairway } from '../src/estates/crossing.ts'
import { Work } from '../src/estates/finishes.ts'
import { entrance } from '../src/estates/gates.ts'
import { layout, type Solid } from '../src/estates/layout.ts'
import { walls } from '../src/estates/walls.ts'
import { distance, mix } from '../src/math.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const solids: Solid[] = []
const crossing = layout(solids).filter((p) => p.style.crossing)

test('Calle 9A street walls and gate aprons stay behind the pavement and outside the houses', () => {
  assert.deepEqual(crossing.map((p) => p.style.crossing).sort(), [
    'bend',
    'bend',
    'court',
    'fairway',
    'fairway',
    'slats',
    'slats',
  ])
  const hit = { kind: 0 }
  let triangles = 0
  for (const p of crossing) {
    if (p.gate) {
      const width = p.style.crossing === 'slats' ? 3.2 : 3.9
      assert.ok(Math.abs(2 * p.gate.half - p.gate.post - width) < 1e-6)
    }
    for (const fine of [false, true]) {
      const work = new Work()
      walls(streets, p, work, fine)
      if (p.gate) entrance(streets, p.gate, p.style, work, fine)
      triangles += work.count
      const g = work.build()
      const pos = g.attributes.position
      const ix = g.index!.array
      // The apron at the bins bridges a slight bend. Check the span,
      // since checking just the corners would miss an encroachment.
      for (let i = 0; i < ix.length; i++) {
        const a = ix[i],
          b = ix[i % 3 === 2 ? i - 2 : i + 1]
        const n = Math.max(1, Math.ceil(Math.hypot(pos.getX(a) - pos.getX(b), pos.getZ(a) - pos.getZ(b)) * 4))
        for (let j = 0; j < n; j++) {
          const x = mix(pos.getX(a), pos.getX(b), j / n),
            z = mix(pos.getZ(a), pos.getZ(b), j / n)
          streets.index!.sample(x, z, hit)
          assert.notEqual(hit.kind, 5)
          assert.ok(streets.nearest(x, z)!.edge >= 1.75)
          assert.ok(!streets.inBuilding(x, z))
        }
      }
      g.dispose()
    }
  }
  // The seven previous generic elevations used 3,251 triangles.
  assert.ok(triangles > 0 && triangles <= 3251, String(triangles))
})

test('the clipped garden return closes both sides of the fairway corner, clear of the bins', () => {
  const nearby = solids.filter((p) => p.z > 1897 && p.z < 1913 && p.x < -1485 && p.x > -1506)
  for (let i = 1; i < fairway.length; i++) {
    const a = fairway[i - 1],
      b = fairway[i]
    for (let step = 0; step <= 100; step++) {
      const p = { x: mix(a.x, b.x, step / 100), z: mix(a.z, b.z, step / 100) }
      assert.ok(nearby.some((s) => distance(p, s) <= s.r))
      assert.ok(streets.nearest(p.x, p.z)!.edge >= 2.05 && !streets.inBuilding(p.x, p.z))
    }
  }
  for (const u of [-2.66, -1.97, -0.74, 0.74]) {
    const bin = { x: -1483.8 + 0.58517 * u, z: 1903.14 - 0.81091 * u }
    assert.ok(nearby.every((s) => distance(bin, s) > 1.15))
  }
})
