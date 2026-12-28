import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { house } from '../src/azahar/house.ts'
import { seating, terraceAccents } from '../src/azahar/seating.ts'
import { terrace } from '../src/azahar/terrace.ts'
import { Site, type Solid } from '../src/heritage/site.ts'
import { Batch, colorMaterial } from '../src/world/batch.ts'
import { town } from './fixture.ts'

test('the painted faces sit on plaster and face into the loggia, clear of the sliding glass', () => {
  const walls = new Site(town([]), [], 'walls', 0, 0, 54)
  const accents = new Site(town([]), [], 'prints', 0, 0, 54)
  house(walls, 0, new Batch())
  terraceAccents(accents, 0)
  const wall = new Mesh(walls.lime.build(), colorMaterial())
  const ray = new Raycaster(new Vector3(), new Vector3(), 0, 0.05)
  const panels = new Set<string>()
  for (const batch of [accents.main, accents.fine]) {
    const { position: p, normal: n } = batch.build().attributes
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        h = p.getY(i),
        z = p.getZ(i)
      if (h < 0.7 || Math.abs(n.getX(i)) < 0.99) continue
      const west = x < -15
      panels.add(west ? 'west' : h > 1.7 ? 'upper' : 'lower')
      assert.equal(n.getX(i), west ? 1 : -1)
      ray.ray.origin.set(x, h, z)
      ray.ray.direction.set(-n.getX(i), 0, 0)
      const hit = ray.intersectObject(wall, false)[0]
      assert.ok(hit && hit.distance > 0.039 && hit.distance < 0.044)
    }
  }
  assert.equal(panels.size, 3)
  wall.geometry.dispose()
  wall.material.dispose()
})

test('bench and lanterns leave the west approach and narrow walk by the water open', () => {
  const solids: Solid[] = []
  const site = new Site(town([]), solids, 'terrace', 0, 0, 54)
  terraceAccents(site, 0)
  assert.ok(site.main.count + site.fine.count + site.stone.count + site.veil.count < 500)
  seating(site, 0)
  house(site, 0, new Batch())
  terrace(site, 0, new Batch())
  const clearance = (x: number, z: number) => Math.min(...solids.map((p) => Math.hypot(x - p.x, z - p.z) - p.r))
  assert.ok(clearance(-20.195, 10.88) < 0)
  for (const z of [15.797, 19.365]) assert.ok(clearance(-8.47, z) < 0)
  for (let i = 0; i <= 100; i++) {
    const t = i / 100
    assert.ok(clearance(-9.09, 15 + 5 * t) > 0.31)
    assert.ok(clearance(-21.45 + 1.48 * t, 12.05) > 0.31)
    assert.ok(clearance(-19.97, 12.05 + 0.92 * t) > 0.31)
    assert.ok(clearance(-19.97 + 4 * t, 12.97) > 0.31)
  }
})
