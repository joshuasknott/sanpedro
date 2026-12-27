import assert from 'node:assert/strict'
import test from 'node:test'
import { Ray, Triangle, Vector3 } from 'three'
import { centroid, edges, inside } from '../src/math.ts'
import { isCalle10 } from '../src/villas/calle10.ts'
import { estate, plan } from '../src/villas/plan.ts'
import { joinery, terraces } from '../src/villas/porches.ts'
import { roof } from '../src/villas/roof.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const blocks = streets.data.buildings.filter((b) => isCalle10(b.slice(2)))
assert.equal(blocks.length, 1)
const [floors, style, ...p] = blocks[0]
const lot = streets.lots.at(-1275, 1737).find((b) => inside(-1275, 1737, b.p))!
assert.deepEqual(p, lot.p)
const heights: number[] = []
let area = 0
edges(p, (x, z, xx, zz) => {
  heights.push(streets.height(x, z))
  area += (xx * z - x * zz) / 2
})
const low = Math.min(...heights)
const h = { ...centroid(p), floors, style, p, area, base: low + (Math.max(...heights) - low) * 0.43 + 0.12 }
const villa = plan(h, streets)

function triangles(batch: Batch) {
  const g = batch.build()
  const positions = g.getAttribute('position'),
    index = g.getIndex()!
  const faces: Triangle[] = []
  for (let i = 0; i < index.count; i += 3) {
    const face = new Triangle().setFromAttributeAndIndices(
      positions,
      index.getX(i),
      index.getX(i + 1),
      index.getX(i + 2),
    )
    assert.ok(Number.isFinite(face.getArea()) && face.getArea() > 0)
    faces.push(face)
  }
  return faces
}

test('Calle 10 keeps four full floors and a stepped fifth under the camera limit', () => {
  assert.ok(estate(h) && !villa.pueblo)
  assert.deepEqual(villa.p, lot.p)
  assert.equal(villa.floors, 4)
  const caps = new Batch()
  roof(villa, caps, new Batch())
  let upper = 0
  for (const face of triangles(caps)) {
    for (const q of [face.a, face.b, face.c]) {
      assert.ok(q.y <= lot.roof)
      if (q.y > villa.top + 1) assert.ok(inside(q.x, q.z, p))
    }
    if (face.getMidpoint(new Vector3()).y > villa.top + 2 && face.getNormal(new Vector3()).y > 0.99)
      upper += face.getArea()
  }
  // Two adjoining cadastral parts, 186.00 and 31.34 square metres.
  assert.ok(Math.abs(upper - 217.34) < 1)
})

test('the garden balconies step out at the centre and leave the ground clear', () => {
  const solid = new Batch()
  terraces(villa, solid, new Batch())
  joinery(villa, solid, new Batch())
  const faces = triangles(solid)
  const hit = new Vector3()
  for (const face of faces) assert.ok(Math.min(face.a.y, face.b.y, face.c.y) > villa.base + 2.5)
  // Trace both end bays and the projecting central bay, outside the collision shell.
  for (const [x, z] of [
    [-1299.98, 1768.86],
    [-1266.72, 1748.47],
    [-1242.38, 1713.2],
  ]) {
    assert.ok(!inside(x, z, p))
    const ray = new Ray(new Vector3(x, lot.roof, z), new Vector3(0, -1, 0))
    const levels = new Set<number>()
    for (const { a, b, c } of faces)
      if (ray.intersectTriangle(a, b, c, true, hit)) levels.add(Math.round((hit.y - villa.base) / villa.floor))
    assert.deepEqual(levels, new Set([1, 2, 3, 4]))
  }
})
