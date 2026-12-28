import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { canalFloor, canalPath, canalRim } from '../src/estates/canal-site.ts'
import { centroid, edges, inside } from '../src/math.ts'
import { elevations, reveals } from '../src/villas/facades.ts'
import { at, plan, roofPitch } from '../src/villas/plan.ts'
import { roof } from '../src/villas/roof.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
function building(x: number, z: number) {
  const [floors, style, ...p] = streets.data.buildings.find((b) => b[2] === x && b[3] === z)!
  let area = 0
  const heights: number[] = []
  edges(p, (x, z, u, w) => {
    area += (z * u - x * w) * 0.5
    heights.push(streets.height(x, z))
  })
  const low = Math.min(...heights)
  const base = low + 0.43 * (Math.max(...heights) - low) + 0.12
  const v = plan({ ...centroid(p), p, floors, style, area, base }, streets)
  const glass = new Batch(),
    solid = new Batch(),
    tile = new Batch(),
    trim = new Batch()
  elevations(v, glass, solid)
  roof(v, solid, tile)
  reveals(v, trim)
  return {
    v,
    glass: new Mesh(glass.build()),
    solid: new Mesh(solid.build()),
    tile: new Mesh(tile.build()),
    trim: new Mesh(trim.build()),
  }
}
const house = building(-1474.1, 953.65)
const west = building(-1466, 958.15)
const east = building(-1447.45, 952.85)

test('lot 389 upper hips cover the surveyed plate, with three collectors clear of the central hip', () => {
  const { v, tile, solid } = house
  const upper = v.tiers![1],
    s = upper.sides[3]
  const g = tile.geometry,
    p = g.getAttribute('position'),
    index = g.getIndex()!
  let area = 0,
    projected = 0
  edges(upper.p, (x, z, u, w) => (area += (z * u - x * w) * 0.5))
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(p, index.getX(i + k)))
    if (Math.min(a.y, b.y, c.y) < v.top - 0.001) continue
    const twice = b.sub(a).cross(c.sub(a)).y
    assert.ok(twice > 0)
    projected += twice / 2
  }
  assert.ok(Math.abs(area - projected) < 0.005)
  const height = (mesh: Mesh, u: number, run: number) => {
    const ray = new Raycaster(new Vector3(...at(s, u, v.top + 5, -run)), new Vector3(0, -1, 0))
    return ray.intersectObject(mesh)[0]?.point.y ?? -Infinity
  }
  assert.ok(height(tile, 13.2, 3.86) > height(tile, 8, 3.15) + 0.4)
  for (const left of [17.41, 18.43, 19.45]) {
    for (const run of [0.5, 2.05]) {
      for (const u of [left + 0.08, left + 0.94]) {
        const y = height(tile, u, run)
        assert.ok(Math.abs(y - v.top - roofPitch(v) * run) < 0.002)
        assert.ok(Math.abs(height(solid, u, run) - y - 0.104) < 0.002)
      }
      assert.ok(Math.abs(height(solid, left + 0.01, run) - height(tile, left + 0.01, run) - 0.09) < 0.002)
    }
  }
})

test('garden arches are recessed and the canal landing has a single low step and clear headroom', () => {
  for (const [site, id, entry] of [
    [house, 20, 44],
    [west, 4, 2],
    [east, 0, 2],
  ] as const) {
    const { v, glass, solid, tile, trim } = site
    assert.equal(v.entry.id, entry)
    const s = v.sides.find((s) => s.id === id)!
    for (const offset of [-0.36, 0.36]) {
      const ray = new Raycaster(
        new Vector3(...at(s, s.w / 2 + offset, v.base + 1.32, 1)),
        new Vector3(s.uz, 0, -s.ux),
      )
      const hit = ray.intersectObjects([glass, solid, trim])[0]
      assert.equal(hit.object, glass)
      assert.ok(Math.abs(hit.distance - 1.364) < 0.002)
    }
    for (const mesh of [glass, solid, tile, trim]) {
      const p = mesh.geometry.getAttribute('position')
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          z = p.getZ(i)
        assert.ok(!inside(x, z, canalRim))
        if (!inside(x, z, canalPath)) continue
        const rise = p.getY(i) - canalFloor(x, z, streets)!.y
        assert.ok(rise < 0.18 || rise > 2.12)
      }
    }
  }
  const { v, trim } = house
  const s = v.sides.find((s) => s.id === 20)!
  const [x, y, z] = at(s, s.w / 2, v.base + 1, 0.074)
  const ray = new Raycaster(new Vector3(x, y, z), new Vector3(0, -1, 0))
  const step = ray.intersectObject(trim)[0].point.y - canalFloor(x, z, streets)!.y
  assert.ok(step > 0.07 && step < 0.18)
})
