import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Triangle, Vector3 } from 'three'
import { azotea } from '../src/estates/azotea.ts'
import { centroid, edges, inside } from '../src/math.ts'
import { plan } from '../src/villas/plan.ts'
import { Batch, colorMaterial } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const [floors, style, ...p] = streets.data.buildings.find((b) => b[2] === -1043.45 && b[3] === 1238.9)!
let area = 0
edges(p, (x, z, a, b) => (area += (a * z - b * x) / 2))
const villa = plan({ ...centroid(p), p, floors, style, area, base: streets.height(p[0], p[1]) }, streets)
const upper = villa.tiers![1].p
const batch = new Batch()
assert.equal(azotea(villa, upper, batch, villa.top), true)
const mesh = new Mesh(batch.build(), colorMaterial())

test('only the stepped upper roof receives the array and shades, entirely over the house', () => {
  const skip = new Batch()
  assert.equal(azotea(villa, p, skip, villa.top), false)
  assert.equal(azotea(villa, [upper[0] + 1, ...upper.slice(1)], skip, villa.top), false)
  assert.equal(skip.count, 0)
  assert.ok(mesh.geometry.index!.count / 3 <= 190)
  const positions = mesh.geometry.attributes.position,
    index = mesh.geometry.index!
  const tri = new Triangle()
  for (let i = 0; i < index.count; i += 3) {
    tri.setFromAttributeAndIndices(positions, index.getX(i), index.getX(i + 1), index.getX(i + 2))
    assert.ok(tri.getArea() > 0.00001)
    for (const v of [tri.a, tri.b, tri.c]) {
      assert.ok(v.x > -1054 && inside(v.x, v.z, p))
      assert.ok(v.y > villa.top - villa.floor - 0.001 && v.y < villa.top + 0.9)
      if (v.y < villa.top - 1) assert.ok(!inside(v.x, v.z, upper))
    }
  }
})

test('seventeen south-facing modules retain the gap in the second row and clear the west terrace', () => {
  const ray = new Raycaster()
  function height(u: number, d: number) {
    const turn = Math.atan2(1.95, 25.85)
    const x = -1052 + u * Math.cos(turn) - d * Math.sin(turn)
    const z = 1238.25 + u * Math.sin(turn) + d * Math.cos(turn)
    ray.set(new Vector3(x, villa.top + 1, z), new Vector3(0, -1, 0))
    const hit = ray.intersectObject(mesh, false)[0]
    return hit ? hit.point.y - villa.top : -Infinity
  }
  for (const d of [1.4, 4.03]) {
    for (let j = 0; j < 9; j++) {
      const u = 2.52 + j * 1.1
      if (d > 3 && j === 2) {
        assert.ok(height(u, d) < 0.65)
        continue
      }
      const north = height(u, d - 0.82),
        south = height(u, d + 0.82)
      assert.ok(north > 0.82 && south > 0.69 && north - south > 0.11)
      assert.ok(height(u, d) > height(u - 0.55, d) + 0.008)
    }
  }
  for (const d of [6, 12, 17]) {
    assert.equal(height(1, d), -Infinity)
    assert.ok(Math.abs(height(5, d) + 0.145) < 0.002)
    assert.equal(height(9, d), -Infinity)
  }
  assert.ok(height(15, 22) > 0.6)
  assert.ok(height(14, 9) < 0.2 && height(14, 9) > 0)
})
