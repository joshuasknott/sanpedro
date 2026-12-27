import assert from 'node:assert/strict'
import test from 'node:test'
import { Ray, Triangle, Vector3 } from 'three'
import { centroid, edges } from '../src/math.ts'
import { elevations, reveals } from '../src/villas/facades.ts'
import { at, plan, type Villa } from '../src/villas/plan.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

function facade(v: Villa) {
  const panes = new Batch(),
    wall = new Batch(),
    trim = new Batch()
  elevations(v, panes, wall)
  reveals(v, trim)
  const count = panes.count + wall.count + trim.count
  return { count, glass: panes.build(), plaster: wall.build(), detail: trim.build() }
}

test('a single window is recessed into the upper return and clear on both street approaches', () => {
  const streets = loadStreets()
  const [floors, style, ...p] = streets.data.buildings.find((b) => b[2] === -1274.9 && b[3] === 1107.7)!
  let area = 0
  edges(p, (x, z, u, w) => (area += (z * u - x * w) * 0.5))
  const v = plan({ ...centroid(p), p, floors, style, area, base: streets.height(p[0], p[1]) }, streets)
  const s = v.tiers![1].sides[1]
  const fitted = facade(v)
  const plain = facade({ ...v, p: [p[0] + 1, ...p.slice(1)] })
  assert.equal(fitted.glass.attributes.position.count, plain.glass.attributes.position.count + 4)
  assert.ok(fitted.count - plain.count < 100)
  const aim = new Vector3(...at(s, s.w / 2 + 0.16, v.base + v.floor + 2.04, -0.112))
  for (const [x, z, h] of [
    [-1284.55, 1110.98, 1.67],
    [-1310.506, 1093.516, 2.8],
  ]) {
    const eye = new Vector3(x, streets.surface(x, z) + h, z)
    const ray = new Ray(eye, aim.clone().sub(eye).normalize())
    const firstHit = (mesh: typeof fitted.glass) => {
      const t = new Triangle(),
        pt = new Vector3(),
        ix = mesh.index!
      let distance = Infinity
      for (let i = 0; i < ix.count; i += 3) {
        t.setFromAttributeAndIndices(mesh.attributes.position, ix.getX(i), ix.getX(i + 1), ix.getX(i + 2))
        if (ray.intersectTriangle(t.a, t.b, t.c, false, pt)) distance = Math.min(distance, pt.distanceTo(eye))
      }
      return distance
    }
    const glass = firstHit(fitted.glass)
    assert.ok(Math.abs(eye.distanceTo(aim) - glass) < 0.002)
    assert.ok(firstHit(fitted.plaster) > glass && firstHit(fitted.detail) > glass)
    assert.ok(firstHit(plain.plaster) < glass)
  }
})
