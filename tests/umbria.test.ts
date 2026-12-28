import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { Work } from '../src/estates/finishes.ts'
import { umbria, umbriaSolids } from '../src/estates/umbria.ts'
import { Collision } from '../src/game/collision.ts'
import { inside } from '../src/math.ts'
import { colorMaterial } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const s = 0.06678,
  c = Math.sqrt(1 - s * s)
const world = (u: number, d: number): [number, number] => [-1066.241 + c * u - s * d, 1236.818 + s * u + c * d]
const material = colorMaterial()
const meshes = [false, true].map((fine) => {
  const work = new Work()
  umbria(streets, work, fine)
  return new Mesh(work.build(), material)
})
function hit(u: number, d: number, dy: number) {
  const [x, z] = world(u, d)
  const origin = new Vector3(x, dy > 0 ? streets.surface(x, z) + 1 : 17, z)
  return new Raycaster(origin, new Vector3(0, dy, 0)).intersectObjects(meshes, false)[0]
}

test('six graded footings leave the aisle, east walk and south drive clear', () => {
  const collision = new Collision(streets)
  collision.add(umbriaSolids)
  assert.equal(umbriaSolids.length, 6)
  for (const u of [8.96, 12.78])
    for (const d of [24.16, 28.16, 32.14]) {
      const [x, z] = world(u, d)
      assert.ok(collision.test(x, z, 0.02))
      assert.ok(!streets.inBuilding(x, z))
      assert.ok(!streets.data.parking.some((p) => inside(x, z, p)))
      assert.ok(streets.nearest(x, z, true, true)!.edge > 10)
      // Sample just outside the steel shoe, on the exposed stone.
      const ground = streets.surface(x, z)
      const pad = new Raycaster(
        new Vector3(x + 0.13 * c, ground + 0.5, z + 0.13 * s),
        new Vector3(0, -1, 0),
      ).intersectObjects(meshes, false)[0]
      assert.ok(Math.abs(pad.point.y - ground - 0.11) < 0.001)
      const post = new Raycaster(new Vector3(x, ground + 1, z), new Vector3(c, 0, s)).intersectObject(
        meshes[0],
        false,
      )[0]
      assert.ok(Math.abs(post.distance - 0.09) < 0.001)
    }
  for (let d = 23.72; d <= 35.28; d += 0.1) {
    assert.ok(!collision.test(...world(10.88, d), 1.12))
    assert.ok(!collision.test(...world(13.46, d), 0.385))
  }
  for (let u = 5; u <= 18; u += 0.1) assert.ok(!collision.test(...world(u, 34.1), 1.05))
})

test('four pitched PV rows have separate backs and open cross-strips', () => {
  for (const d of [23.84, 26.61, 29.42, 32.31])
    for (let j = 0; j < 4; j++) {
      const u = 9.72 + j * 1.12
      const back = hit(u, d + 0.6, 1),
        face = hit(u, d + 0.6, -1)
      assert.equal(back.object, meshes[1])
      assert.equal(face.object, meshes[0])
      assert.ok(Math.abs(face.point.y - back.point.y - 0.085) < 0.001)
      assert.ok(Math.abs(face.point.y - hit(u, d + 1.6, -1).point.y - 0.08) < 0.001)
    }
  for (const d of [26.32, 29.22, 31.98]) assert.ok(!hit(11, d, 1))
})

test('shade stays between the pergolas and house with vehicle headroom under both cantilevers', () => {
  for (const { geometry } of meshes) {
    const p = geometry.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i)
      const u = (x + 1066.241) * c + (z - 1236.818) * s,
        d = (z - 1236.818) * c - (x + 1066.241) * s
      assert.ok(u > 8.61 && u < 13.73 && d >= 23.68 && d < 35.3)
      if (umbriaSolids.every((a) => Math.hypot(a.x - x, a.z - z) > a.r))
        assert.ok(p.getY(i) > streets.surface(x, z) + 2.5)
    }
  }
  for (const u of [8.96, 12.78])
    for (let i = 0; i <= 145; i++) {
      const d = 32.36 + i * 0.02
      const clearance = hit(u, d, 1).point.y - streets.surface(...world(u, d))
      assert.ok(clearance >= (d >= 33 ? 2.7 : 2.52))
    }
})
