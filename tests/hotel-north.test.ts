import assert from 'node:assert/strict'
import test from 'node:test'
import { Triangle, Vector3 } from 'three'
import { Collision } from '../src/game/collision.ts'
import { northernWorks } from '../src/heritage/northern.ts'
import { Site, type Solid } from '../src/heritage/site.ts'
import { inside } from '../src/math.ts'
import { parking } from '../src/traffic/parking.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const lot = streets.data.parking.find((p) => inside(-1380, 1735, p))!
const solids: Solid[] = []
const site = new Site(streets, solids, 'hotel', -1360, 1860, 132)
northernWorks(site)

test('Calle 10 works stay inside the mapped lot and follow its falling grade', () => {
  const { x, y, z } = site.root.position
  let low = Infinity,
    high = -Infinity,
    surface = 0
  for (const batch of [site.lime, site.main, site.fine, site.panels, site.veil]) {
    const geometry = batch.build(),
      pos = geometry.getAttribute('position'),
      index = geometry.getIndex()!
    for (let i = 0; i < pos.count; i++) {
      const u = x + pos.getX(i),
        v = z + pos.getZ(i)
      assert.ok(inside(u, v, lot))
      const ground = streets.surface(u, v),
        h = y + pos.getY(i) - ground
      assert.ok(h > -0.35 && h < 2.65)
    }
    for (let i = 0; i < index.count; i += 3) {
      const face = new Triangle().setFromAttributeAndIndices(
        pos,
        index.getX(i),
        index.getX(i + 1),
        index.getX(i + 2),
      )
      const area = face.getArea()
      assert.ok(Number.isFinite(area) && area > 0)
      if (batch !== site.lime) continue
      const center = face.getMidpoint(new Vector3())
      const ground = streets.surface(x + center.x, z + center.z)
      const clearance = y + center.y - ground
      if (clearance > 0.015 && clearance < 0.06) {
        surface += area
        low = Math.min(ground, low)
        high = Math.max(ground, high)
      }
    }
    geometry.dispose()
  }
  assert.ok(surface > 1500 && high - low > 1.3)
})

test('physical hoarding keeps the parallel bays, hotel approach and parked cars clear', () => {
  const collision = new Collision(streets)
  collision.add(solids)
  for (const { x, z, r } of solids) {
    assert.ok(inside(x, z, lot))
    assert.ok(streets.nearest(x, z, true, true)!.edge - r > 3.5)
  }
  const parked = parking(streets).solids.filter(({ x, z }) => inside(x, z, lot))
  for (const { x, z, r } of parked) assert.ok(!collision.test(x, z, r + 0.42, false))
  // The service lane starts at the mapped gate and runs towards the existing hotel entrance.
  for (let i = 0; i <= 70; i++) {
    const x = -1400.86 + (26.16 * i) / 70,
      z = 1700.71 + (61.19 * i) / 70
    assert.ok(!collision.test(x, z, 3.5, false))
  }
  collision.add(parked)
  for (let i = 0; i <= 70; i++) {
    const x = -1400.86 + (26.16 * i) / 70,
      z = 1700.71 + (61.19 * i) / 70
    assert.ok(!collision.test(x, z, 1, false))
  }
  for (const [x, z] of [
    [-1408, 1712],
    [-1390, 1708],
    [-1356.95, 1722.83],
    [-1345.86, 1738.32],
  ]) {
    assert.ok(collision.test(x, z, 0.36, false))
  }
})
