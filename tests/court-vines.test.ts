import assert from 'node:assert/strict'
import test from 'node:test'
import { courtVines } from '../src/estates/court-vines.ts'
import { Work } from '../src/estates/finishes.ts'
import { layout } from '../src/estates/layout.ts'

test('Calle 7 and 8 vines leave the door reveals and public walk clear', () => {
  const plots = layout([])
  for (const court of ['timber', 'orchard']) {
    const { style } = plots.find((plot) => plot.style.court === court)!
    const work = new Work()
    courtVines(work, style, (u, h, d) => [u, h, d])
    const geometry = work.build()
    const p = geometry.attributes.position
    let high = 0
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i),
        h = p.getY(i),
        d = p.getZ(i)
      assert.ok(d <= (h < 1.1 ? 0.3 : 0.42))
      // The arched door springs at 1.65 m. Both leaves are 1.12 m wide.
      const clearance = court === 'orchard' ? Math.hypot(u, Math.max(0, h - 1.65)) : Math.abs(u)
      assert.ok(clearance > 0.6)
      high = Math.max(high, h)
    }
    assert.ok(high > (court === 'orchard' ? 3 : 1.65))
    geometry.dispose()
  }
})
