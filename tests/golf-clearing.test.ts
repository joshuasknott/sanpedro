import assert from 'node:assert/strict'
import test from 'node:test'
import { Work } from '../src/estates/finishes.ts'
import { layout, type Solid } from '../src/estates/layout.ts'
import { putScreen, siteScreen } from '../src/estates/works.ts'
import { distance } from '../src/math.ts'
import { loadStreets } from './fixture.ts'

test('the cleared lot on Calle 9A has an unbroken screen clear of the pavement', () => {
  const streets = loadStreets()
  const solids: Solid[] = []
  layout(solids)
  const { barriers } = siteScreen
  for (const p of [barriers[0], barriers.at(-1)!]) {
    assert.ok(
      solids.some((s) => distance(s, p) <= s.r + p.r),
      'screen must meet the existing posts',
    )
  }
  for (const [i, p] of barriers.entries()) {
    if (i) assert.ok(distance(p, barriers[i - 1]) <= p.r + barriers[i - 1].r)
    assert.ok(streets.nearest(p.x, p.z)!.edge - p.r >= 1.5)
  }
  assert.ok(!streets.inBuilding(-1465.6, 1937))
  const work = new Work()
  putScreen(streets, work)
  assert.ok(work.count > 0 && work.count < 540)
  const mesh = work.build()
  const pos = mesh.attributes.position
  const hit = { kind: 0 }
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i)
    streets.index!.sample(x, z, hit)
    assert.notEqual(hit.kind, 5)
    assert.ok(Math.abs(pos.getY(i) - streets.surface(x, z)) < 2.3)
    assert.ok(streets.nearest(x, z)!.edge >= 1.75)
  }
  mesh.dispose()
})
