import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { species } from '../src/trees/crowns.ts'
import { geometry } from '../src/trees/geometry.ts'

test('edge fading follows flat and folded sprays and leaves stems and palms opaque', () => {
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    plane = new Vector3()
  for (const kind of species) {
    const broadleaf = ['pine', 'gum', 'carob', 'orange'].includes(kind)
    const shrub = ['hedge', 'bougainvillea', 'oleander'].includes(kind)
    for (const level of [0, 1] as const) {
      const g = geometry(kind, level)
      const { position, treeShape, treePlane } = g.attributes
      const index = g.getIndex()!
      assert.equal(treePlane.count, position.count)
      let sprays = 0
      for (let i = 0; i < index.count; i += 3) {
        const ia = index.getX(i),
          ib = index.getX(i + 1),
          ic = index.getX(i + 2)
        const spray = broadleaf && treeShape.getW(ia) > 0
        if (spray) {
          a.fromBufferAttribute(position, ia)
          b.fromBufferAttribute(position, ib).sub(a)
          c.fromBufferAttribute(position, ic).sub(a)
          b.cross(c).normalize()
          sprays++
        }
        for (const j of [ia, ib, ic]) {
          plane.fromBufferAttribute(treePlane, j)
          if (spray) assert.ok(plane.distanceTo(b) < 0.008, kind)
          else if (shrub) {
            // A folded crown shares vertices on either side of each fold.
            a.fromBufferAttribute(g.attributes.normal, j)
            assert.ok(plane.distanceTo(a) < 0.008 && plane.lengthSq() > 0.95, kind)
          } else assert.equal(plane.lengthSq(), 0, kind)
        }
      }
      assert.equal(sprays > 0, broadleaf)
      g.dispose()
    }
  }
})
