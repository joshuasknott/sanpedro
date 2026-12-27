import assert from 'node:assert/strict'
import test from 'node:test'
import { seating } from '../src/azahar/seating.ts'
import { Site, type Solid } from '../src/heritage/site.ts'
import { town } from './fixture.ts'

const solids: Solid[] = []
const site = new Site(town([]), solids, 'porch', 0, 0, 45)
const y = 1.37
seating(site, y)
const batches = [site.main, site.stone, site.fine]

test('porch furniture and rooftop groups respect the bay and railing clearances', () => {
  assert.ok(batches.reduce((n, b) => n + b.count, 0) < 5000)
  const groups = new Set<string>()
  for (const batch of batches) {
    const p = batch.build().attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        h = p.getY(i) - y
      assert.ok(h >= 0.03499 && h <= 5.16001)
      if (x >= -20 && x <= -15.86 && z >= 10 && z <= 12.95) {
        groups.add(h > 2 ? 'pendant' : 'dining')
      } else if (h < 3.55 - 1e-5) {
        assert.ok(x >= -13.52 && x <= -8.4 && z >= 10.08 && z <= 12.95 && h < 1)
        groups.add('lounge')
      } else if (x < -28.6) {
        assert.ok(x >= -33.19 && z >= 5.45 && z <= 10.35)
        groups.add('west')
      } else {
        assert.ok(x >= (z < 13.68 ? -15.39 : -7.48) && x <= -0.23 && z >= 10.2 && z <= 20.86)
        groups.add('east')
      }
    }
  }
  assert.equal(groups.size, 5)
})

test('only the two ground groups block walkers, leaving the front and central aisles open', () => {
  const clearance = (x: number, z: number) => Math.min(...solids.map((p) => Math.hypot(x - p.x, z - p.z) - p.r))
  assert.ok(clearance(-18, 11.45) < 0 && clearance(-10.96, 11.73) < 0)
  for (const { x, z, r } of solids) {
    assert.ok(z - r >= 10 && z + r <= 12.95)
    assert.ok((x - r >= -20 && x + r <= -15.86) || (x - r >= -13.52 && x + r <= -8.4))
    assert.ok(z + r + 0.31 < 13.25 && Math.abs(x + 14.5) > r + 0.31)
  }
})
