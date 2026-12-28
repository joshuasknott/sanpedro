import assert from 'node:assert/strict'
import test from 'node:test'
import { Ray, Triangle, Vector3 } from 'three'
import { centroid, edges } from '../src/math.ts'
import { elevations, reveals } from '../src/villas/facades.ts'
import { at, plan } from '../src/villas/plan.ts'
import { roof } from '../src/villas/roof.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

function hits(batch: Batch) {
  const g = batch.build(),
    index = g.index!
  const tri = new Triangle(),
    pt = new Vector3()
  return (ray: Ray) => {
    let d = Infinity
    for (let i = 0; i < index.count; i += 3) {
      tri.setFromAttributeAndIndices(g.attributes.position, index.getX(i), index.getX(i + 1), index.getX(i + 2))
      if (ray.intersectTriangle(tri.a, tri.b, tri.c, true, pt)) d = Math.min(d, pt.distanceTo(ray.origin))
    }
    return d
  }
}

test('the seven upstairs bays opposite the Calle 16 pavement have recessed live glass and staggered blinds', () => {
  const streets = loadStreets()
  const [floors, style, ...p] = streets.data.buildings.find((b) => b[2] === -1409.15 && b[3] === 1016.3)!
  let area = 0,
    lo = Infinity,
    hi = -Infinity
  edges(p, (x, z, a, b) => {
    area += (a * z - b * x) / 2
    const y = streets.height(x, z)
    lo = Math.min(lo, y)
    hi = Math.max(hi, y)
  })
  const v = plan({ ...centroid(p), area, base: lo + (hi - lo) * 0.43 + 0.12, p, floors, style }, streets)
  assert.equal(v.neighbour, 'solar')
  const rooms = new Batch(),
    wall = new Batch(),
    detail = new Batch()
  elevations(v, rooms, wall)
  reveals(v, detail)
  roof(v, wall, wall)
  const glass = hits(rooms),
    shell = hits(wall),
    trim = hits(detail)
  const x = -1388.691,
    z = 1000.342
  const eye = new Vector3(x, streets.surface(x, z) + 1.67, z)
  const y = v.base + v.floor
  let bays = 0
  const stops = new Set<number>()
  for (const s of v.tiers![1].sides) {
    if (![16, 20, 24, 28].includes(s.id)) continue
    for (let i = 0; i < s.bays; i++) {
      bays++
      const u = ((i + 0.5) * s.w) / s.bays + 0.27
      const target = new Vector3(...at(s, u, y + 1.42, -0.18))
      const ray = new Ray(eye, target.clone().sub(eye).normalize())
      const d = glass(ray)
      assert.ok(
        Math.abs(d - eye.distanceTo(target)) < 0.002 && shell(ray) > d && trim(ray) > d,
        'pavement sight line ' + [s.id, i],
      )
      // With backface culling, both jambs and the underside of the lintel
      // must face into the opening. Probe just in front of the blind.
      const centre = new Vector3(...at(s, u - 0.27, y + 1.42, -0.015))
      for (const sign of [-1, 1]) {
        const jamb = shell(new Ray(centre, new Vector3(sign * s.ux, 0, sign * s.uz)))
        assert.ok(jamb > 0.65 && jamb < 1.04)
      }
      assert.ok(Math.abs(shell(new Ray(centre, new Vector3(0, 1, 0))) - 1.16) < 0.002)
      const probe = (level: number) =>
        new Ray(new Vector3(...at(s, u, y + level, 0.5)), new Vector3(s.uz, 0, -s.ux))
      assert.ok(Math.abs(shell(probe(0.98)) - 0.35) < 0.002)
      let covered = 0
      for (let j = 0; j < 14; j++) {
        const check = probe(2.55 - j * 0.062)
        if (trim(check) < glass(check)) {
          assert.ok(shell(check) < glass(check), 'blind is present in both streaming layers')
          covered++
        }
      }
      stops.add(covered)
    }
  }
  assert.equal(bays, 7)
  assert.ok(stops.has(0) && stops.size >= 5 && Math.max(...stops) >= 10)
})
