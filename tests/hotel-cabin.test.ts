import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Triangle, Vector3 } from 'three'
import { Collision } from '../src/game/collision.ts'
import { frame, Site, type Solid } from '../src/heritage/site.ts'
import { workCabin } from '../src/heritage/workCabin.ts'
import { inside } from '../src/math.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const lot = streets.data.parking.find((p) => inside(-1380, 1735, p))!
const solids: Solid[] = []
const site = new Site(streets, solids, 'hotel', -1360, 1860, 132)
workCabin(site)

function inYard(x: number, z: number, r = 0) {
  assert.ok(x - r >= -1388 && x + r <= -1367 && z - r >= 1767.4 && z + r <= 1776.5)
  assert.ok(inside(x, z, lot) && !streets.inBuilding(x, z))
}

test('both site cabins share existing hotel batches and stand on the southern asphalt', () => {
  const batches = [site.lime, site.main, site.fine, site.panels]
  assert.ok(batches.reduce((n, b) => n + b.count, 0) < 1850)
  assert.equal(site.stone.count + site.veil.count, 0)
  assert.deepEqual(site.root.children, [site.near])
  assert.equal(site.near.children.length, 0)
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const origin = site.root.position
  const face = new Triangle()
  for (const batch of batches) {
    const geometry = batch.build()
    const pos = geometry.getAttribute('position')
    const index = geometry.getIndex()!
    for (let i = 0; i < pos.count; i++) {
      const x = origin.x + pos.getX(i),
        z = origin.z + pos.getZ(i)
      inYard(x, z)
      const h = origin.y + pos.getY(i) - streets.surface(x, z)
      assert.ok(h > -0.12 && h < 3.6)
    }
    for (let i = 0; i < index.count; i += 3) {
      face.setFromAttributeAndIndices(pos, index.getX(i), index.getX(i + 1), index.getX(i + 2))
      assert.ok(face.getArea() > 0)
    }
    if (batch === site.main) {
      const mesh = new Mesh(geometry, material)
      mesh.position.copy(origin)
      mesh.updateMatrixWorld()
      // Both steel frames are level while their individual pads reach the slope.
      const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
      for (const x of [-1380, -1374]) {
        ray.ray.origin.set(x, origin.y + 20, 1771.8)
        const roof = ray.intersectObject(mesh, false)[0].point.y
        assert.ok(Math.abs(roof - streets.surface(-1377.2, 1771.8) - 3.05) < 0.04)
      }
      const at = frame(-1377.2, 1771.8, Math.PI - 0.1)
      for (const u of [-5.98, 5.98]) {
        for (const side of [-1, 1]) {
          const [x, , z] = at(u, 0, side * 1.13)
          const y = streets.surface(x, z) + 0.04
          ray.ray.origin.set(...at(u, y, side * 1.6))
          ray.ray.direction.set(x, y, z).sub(ray.ray.origin).normalize()
          ray.far = 0.47
          assert.ok(ray.intersectObject(mesh, false).length, 'missing support just above the asphalt')
        }
      }
    }
    geometry.dispose()
  }
  material.dispose()
})

test('walls, steps, skirting and concrete barriers stop the walker and leave the service lane clear', () => {
  const collision = new Collision(streets)
  for (const { x, z, r } of solids) inYard(x, z, r)
  collision.add(solids)
  for (const [x, z] of [
    [-1382, 1772.3],
    [-1372, 1771.3],
    [-1378.56, 1769.55],
    [-1381.5, 1770.12],
    [-1373.3, 1769.3],
    [-1384.21, 1769.46],
    [-1370.84, 1768.24],
  ])
    assert.ok(collision.test(x, z, 0.31, false), `missing contact at ${x}, ${z}`)
  for (let i = 0; i <= 70; i++) {
    assert.ok(!collision.test(-1400.86 + (26.16 * i) / 70, 1700.71 + (61.19 * i) / 70, 3.5, false))
  }
  assert.ok(!collision.test(-1378.6, 1768.4, 0.31, false))
})
