import assert from 'node:assert/strict'
import test from 'node:test'
import { loadMap } from '../scripts/map/placements.ts'
import { distance } from '../src/math.ts'
import { layout } from '../src/roads/layout.ts'
import { shift } from '../src/roads/path.ts'
import { foot, tables } from '../src/roads/tables.ts'
import { patina, wearUV } from '../src/roadwear/patina.ts'
import { details } from '../src/roadwear/placement.ts'
import { pavingStyle } from '../src/world/pavers.ts'

test('roadwear atlas cells keep their pixel dimensions and do not overlap', () => {
  const occupied = new Set<number>()
  for (let slot = 0; slot < 16; slot++) {
    const [u, v] = wearUV(slot, 0, 0),
      [s, t] = wearUV(slot, 1, 1)
    const x = Math.round(u * 1024),
      y = Math.round(v * 640)
    const w = Math.round((s - u) * 1024),
      h = Math.round((t - v) * 640)
    assert.deepEqual([w, h], slot < 8 ? [256, 256] : slot < 10 ? [128, 128] : [256, 64])
    assert.ok(x >= 0 && y >= 0 && x + w <= 1024 && y + h <= 640)
    for (let i = x; i < x + w; i += 64)
      for (let j = y; j < y + h; j += 64) {
        const key = i + j * 1024
        assert.ok(!occupied.has(key))
        occupied.add(key)
      }
  }
})

test('Baja weathering follows the kerb and keeps the marked approaches clear', () => {
  const { streets, projection } = loadMap()
  const paint = layout(streets, projection.pavedLane).marks.map(({ a, b, width }) => ({
    x: (a.x + b.x) / 2,
    z: (a.z + b.z) / 2,
    radius: Math.hypot(width, distance(a, b)) / 2,
  }))
  const variants = new Set<number>()
  const hit = { kind: 0 }
  for (const anchor of details(streets)) {
    const snap = streets.nearest(anchor.x, anchor.z)!
    if (!pavingStyle(snap.segment)) continue
    const finish = patina(anchor, snap)
    assert.deepEqual(patina(anchor, snap), finish)
    const { main, gutter } = finish
    assert.equal(distance(main, anchor), 0)
    assert.ok(main.width <= anchor.width && main.length <= anchor.length)
    variants.add(main.slot)
    if (!gutter) continue
    variants.add(gutter.slot)
    const radius = Math.hypot(gutter.width, gutter.length) / 2
    for (const t of tables) assert.ok(distance(gutter, t) > radius + Math.hypot(foot, t.halfWidth))
    for (const m of paint) assert.ok(distance(gutter, m) > radius + m.radius)
    if (snap.segment.road.name === 'Calle 16' || snap.segment.road.name === 'Calle 14') {
      const rim = shift(gutter, 0.38)
      streets.index!.sample(rim.x, rim.z, hit)
      assert.equal(hit.kind, 2)
      streets.index!.sample(gutter.x, gutter.z, hit)
      assert.equal(hit.kind, 1)
    }
  }
  for (let i = 6; i < 16; i++) assert.ok(variants.has(i))
})
