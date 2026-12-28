import assert from 'node:assert/strict'
import test from 'node:test'
import { Texture, Triangle, Vector3 } from 'three'
import { Collision } from '../src/game/collision.ts'
import { northernWorks, serviceAxis } from '../src/heritage/northern.ts'
import { workCabin } from '../src/heritage/workCabin.ts'
import { workTrack } from '../src/heritage/workTrack.ts'
import { Site, type Solid } from '../src/heritage/site.ts'
import { inside } from '../src/math.ts'
import { parking } from '../src/traffic/parking.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const lot = streets.data.parking.find((p) => inside(-1380, 1735, p))!
const solids: Solid[] = []
const site = new Site(streets, solids, 'hotel', -1360, 1860, 132)
northernWorks(site)
workCabin(site)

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
      assert.ok(h > -0.35 && h < 9.6)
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

test('physical hoarding protects the hotel approach and excludes parking on the building site', () => {
  const collision = new Collision(streets)
  collision.add(solids)
  for (const { x, z, r } of solids) {
    assert.ok(inside(x, z, lot))
    assert.ok(streets.nearest(x, z, true, true)!.edge - r > 3.5)
  }
  // Three distinct fenced concrete frames, on both sides of the lane.
  const structures = new Site(streets, [], 'frames', -1360, 1860, 132)
  northernWorks(structures)
  const geometry = structures.lime.build()
  const pos = geometry.getAttribute('position')
  for (const [u, v] of [
    [-6.36, 26.31],
    [-6.31, 45],
    [6.06, 46],
  ]) {
    const [x, , z] = serviceAxis(u, 0, v)
    assert.ok(collision.test(x + site.root.position.x, z + site.root.position.z, 0.31, false))
    // Find a roof corner within one structural bay of each barrier.
    let above = false
    for (let i = 0; i < pos.count && !above; i++) {
      if (Math.hypot(pos.getX(i) - x, pos.getZ(i) - z) > 5) continue
      above = pos.getY(i) - site.ground(pos.getX(i), pos.getZ(i)) > 6.25
    }
    assert.ok(above)
  }
  geometry.dispose()
  const parked = parking(streets).solids.filter(({ x, z }) => inside(x, z, lot))
  assert.equal(parked.length, 0)
  // The service lane starts at the mapped gate and runs towards the existing hotel entrance.
  for (let i = 0; i <= 70; i++) {
    const x = -1400.86 + (26.16 * i) / 70,
      z = 1700.71 + (61.19 * i) / 70
    assert.ok(!collision.test(x, z, 3.5, false))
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

test('the dusty service lane stays on grade and uses only its strip of the shared atlas', () => {
  const texture = new Texture()
  const { geometry, material } = workTrack(site, texture)
  const { position, uv, color } = geometry.attributes
  assert.equal(material.map, texture)
  assert.ok(material.transparent && !material.depthWrite)
  const index = geometry.getIndex()!
  let edge = 0,
    centre = 0
  for (let i = 0; i < position.count; i++) {
    assert.ok(inside(position.getX(i) + site.root.position.x, position.getZ(i) + site.root.position.z, lot))
    assert.ok(uv.getX(i) > 0 && uv.getX(i) < 1)
    assert.ok(uv.getY(i) > 0 && uv.getY(i) < 0.25)
    if (color.getW(i) === 0) edge++
    if (color.getW(i) === 1) centre++
  }
  assert.ok(edge > 100 && centre > 300)
  const triangle = new Triangle(),
    center = new Vector3()
  for (let i = 0; i < index.count; i += 3) {
    triangle.setFromAttributeAndIndices(position, index.getX(i), index.getX(i + 1), index.getX(i + 2))
    assert.ok(triangle.getNormal(new Vector3()).y > 0.98)
    triangle.getMidpoint(center)
    const gap = center.y - site.ground(center.x, center.z)
    assert.ok(gap > 0.012 && gap < 0.023)
  }
  material.dispose()
  geometry.dispose()
  texture.dispose()
})
