import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { centroid, edges, inside } from '../src/math.ts'
import { elevations, reveals } from '../src/villas/facades.ts'
import { apartmentFront } from '../src/villas/lobbies.ts'
import { estate, plan, at } from '../src/villas/plan.ts'
import { terraces, joinery } from '../src/villas/porches.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

test('Calle 10 and 12 lobbies are recessed behind clear, grounded landings', () => {
  const streets = loadStreets()
  let blocks = 0,
    doors = 0
  for (const [floors, style, ...p] of streets.data.buildings) {
    const { x, z } = centroid(p)
    if (x < -1370 || x > -1130 || z < 1650 || z > 1850) continue
    const heights: number[] = []
    let area = 0
    edges(p, (a, b, c, d) => {
      area += (c * b - a * d) / 2
      heights.push(streets.height(a, b))
    })
    const min = Math.min(...heights)
    const lot = { x, z, p, floors, style, area, base: min + 0.43 * (Math.max(...heights) - min) + 0.12 }
    const v = plan(lot, streets)
    const front = apartmentFront(v)
    if (!front) continue
    assert.ok(estate(lot) && !v.pueblo && !inside(-1244, 1768, p))
    blocks++
    const b = new Batch()
    elevations(v, b, b)
    terraces(v, b, b)
    reveals(v, b)
    joinery(v, b, b)
    const mesh = new Mesh(b.build())
    for (const s of v.sides) {
      const entrance = front[s.id]
      if (!entrance) continue
      doors++
      const [bay, rise, step = 0] = entrance
      const u = ((bay + 0.5) * s.w) / s.bays
      const sill = v.base + rise
      const point = (offset: number, y: number, d: number) => new Vector3(...at(s, u + offset, sill + y, d))
      // A window, a generic door or uncut backing across the opening would be hit first.
      for (const offset of [-0.52, 0.52]) {
        const ray = new Raycaster(point(offset, 1.2, 1.6), new Vector3(s.uz, 0, -s.ux))
        const hit = ray.intersectObject(mesh)[0]
        assert.ok(hit && hit.distance > 1.8 && hit.distance < 2.1)
      }
      for (const d of step ? [0.85, 1.2] : [0.85]) {
        const hit = new Raycaster(point(0, 1, d), new Vector3(0, -1, 0)).intersectObject(mesh)[0]
        assert.ok(hit && Math.abs(hit.distance - 1 - (d > 1 ? step : 0)) < 0.001)
      }
      for (const offset of [-1.4, 0, 1.4]) {
        const { x, z } = point(offset, 0, step ? 1.35 : 1.02)
        const drop = sill - step - streets.surface(x, z)
        assert.ok(drop > 0 && drop < 0.21)
        assert.ok(!streets.inBuilding(x, z) && !streets.data.parking.some((lot) => inside(x, z, lot)))
      }
    }
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
  assert.equal(blocks, 6)
  assert.equal(doors, 15)
})
