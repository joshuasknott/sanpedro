import assert from 'node:assert/strict'
import test from 'node:test'
import { Triangle, Vector3 } from 'three'
import { reeds } from '../src/mouth/plants.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

test('narrow reed faces leave headroom beside the east lagoon stand', () => {
  const streets = loadStreets()
  const canes = new Batch(),
    blades = new Batch()
  reeds(streets, canes, blades)
  const eye = new Vector3(-1521.5, streets.surface(-1521.5, 2094.75) + 1.64, 2094.75)
  const face = new Triangle(),
    nearest = new Vector3()
  let clearance = Infinity
  for (const batch of [canes, blades]) {
    const geometry = batch.build(),
      ids = geometry.index!.array
    const p = geometry.attributes.position
    for (let i = 0; i < ids.length; i += 3) {
      const { a, b, c } = face
      a.fromBufferAttribute(p, ids[i])
      b.fromBufferAttribute(p, ids[i + 1])
      c.fromBufferAttribute(p, ids[i + 2])
      // Altitude to the longest side measures breadth independently of
      // the stem lean and the orientation of each rolled blade.
      const length = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a))
      const breadth = (2 * face.getArea()) / length
      assert.ok(breadth > 0 && breadth < 0.05)
      clearance = Math.min(clearance, face.closestPointToPoint(eye, nearest).distanceTo(eye))
    }
  }
  assert.ok(clearance > 0.5 && clearance < 2)
})
