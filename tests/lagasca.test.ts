import assert from 'node:assert/strict'
import test from 'node:test'
import { layout } from '../src/roads/layout.ts'
import { shift } from '../src/roads/path.ts'
import { loadStreets } from './fixture.ts'

test('Calle Lagasca has one zebra on the surveyed footway, clear of both kerbs', () => {
  const streets = loadStreets()
  const bands = layout(streets).marks.filter(
    ({ a, width }) => width === 0.5 && Math.hypot(a.x + 115.47, a.z + 272.86) < 10,
  )
  assert.equal(bands.length, 5)
  const { a, b } = bands[2]
  assert.ok(Math.hypot((a.x + b.x) / 2 + 115.47, (a.z + b.z) / 2 + 272.86) < 0.01)
  const hit = { kind: 0 }
  for (const band of bands) {
    for (const end of [band.a, band.b]) {
      for (const offset of [-0.35, 0.35]) {
        const p = shift(end, offset)
        streets.index!.sample(p.x, p.z, hit)
        assert.equal(hit.kind, 1)
      }
    }
  }
})
