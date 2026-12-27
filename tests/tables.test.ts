import assert from 'node:assert/strict'
import test from 'node:test'
import { loadMap } from '../scripts/map/placements.ts'
import { layout } from '../src/roads/layout.ts'
import { shift } from '../src/roads/path.ts'
import { foot, halfLength, ramp, rise, tables, taper } from '../src/roads/tables.ts'
import { Batch } from '../src/world/batch.ts'
import { SurfaceIndex } from '../src/world/surface.ts'
import { town } from './fixture.ts'

const { streets, ground, projection } = loadMap()
const flat = town([])

test('all 12 Baja tables carry the ramps and plateau without gaps in the asphalt', () => {
  // Isolate the table rise on the compiled triangles from the slope of the
  // elevation survey. A missing triangle falls back to height with kind 0.
  const surface = new SurfaceIndex(ground, flat.height)
  const hit = { kind: 0 }
  assert.equal(tables.length, 12)
  assert.equal(rise, 0.1)
  for (const t of tables) {
    const mid = shift(t, 0, halfLength + ramp / 2)
    const gutter = shift(t, t.halfWidth + 0.05)
    assert.equal(flat.height(t.x, t.z), rise)
    assert.ok(Math.abs(flat.height(mid.x, mid.z) - rise / 2) < 1e-6)
    assert.equal(flat.height(gutter.x, gutter.z), 0)
    for (let i = -foot * 20; i <= foot * 20; i++) {
      for (let j = -t.halfWidth * 20; j <= t.halfWidth * 20; j++) {
        const p = shift(t, j / 20, i / 20)
        const y = surface.sample(p.x, p.z, hit)
        assert.equal(hit.kind, 1, String(t.node))
        // The 5 cm vertex grid can displace the steepest edge by half a diagonal.
        assert.ok(Math.abs(y - flat.height(p.x, p.z)) < (Math.SQRT2 * 0.025 * rise) / taper, String(t.node))
      }
    }
  }
})

test('zebra bands fit the plateau and uphill markings face each incoming lane', () => {
  const { marks } = layout(streets, projection.pavedLane)
  for (const t of tables) {
    const road = streets.data.roads.find((r) => r.id === t.road)!
    const local = marks.filter(({ a, b }) => Math.hypot((a.x + b.x) / 2 - t.x, (a.z + b.z) / 2 - t.z) < 4)
    const stripes = local.filter((m) => m.width === 0.5)
    assert.equal(stripes.length, road.one ? 4 : 6)
    for (const m of stripes) for (const end of [m.a, m.b]) assert.equal(flat.height(end.x, end.z), rise)
    const teeth = local.filter(({ b }) => Math.hypot(b.dx, b.dz) < 0.1)
    assert.equal(teeth.length, road.one ? 3 : 6)
    for (const { a, b } of teeth) {
      assert.ok(flat.height(b.x, b.z) > flat.height(a.x, a.z))
      if (road.one) assert.ok(a.dx * t.dx + a.dz * t.dz > 0.99)
      else assert.ok((a.z - t.z) * a.dx - (a.x - t.x) * a.dz > 0)
    }
    const bars = local.filter(({ width }) => width > 2)
    assert.equal(bars.length, road.one ? 1 : 2)
    for (const m of [...stripes, ...teeth, ...bars]) {
      const batch = new Batch()
      projection.stamp(batch, m)
      assert.ok(batch.count > 0)
      const { position } = batch.build().attributes
      for (let i = 0; i < position.count; i++) {
        const roadY = streets.surface(position.getX(i), position.getZ(i))
        assert.ok(Math.abs(position.getY(i) - roadY - 0.003) < 0.001)
      }
    }
  }
})
