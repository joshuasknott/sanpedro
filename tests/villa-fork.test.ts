import assert from 'node:assert/strict'
import test from 'node:test'
import { Ray, Triangle, Vector3 } from 'three'
import { centroid, edges, inside } from '../src/math.ts'
import { elevations, reveals } from '../src/villas/facades.ts'
import { at, houseSurvey, plan, type Villa } from '../src/villas/plan.ts'
import { roof } from '../src/villas/roof.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const sites = streets.data.buildings.flatMap(([floors, style, ...p]) => {
  if (!houseSurvey(p)) return []
  let area = 0
  edges(p, (x, z, u, w) => (area += (z * u - x * w) * 0.5))
  const v = plan({ ...centroid(p), p, floors, style, base: streets.height(p[0], p[1]), area }, streets)
  if (!v.fork) return []
  assert.equal(v.p, p)
  assert.equal(v.floors, floors)
  return [v]
})
function villa(key: NonNullable<Villa['fork']>) {
  const v = sites.find((v) => v.fork === key)
  assert.ok(v)
  return v
}

function faces(batch: Batch) {
  if (!batch.count) return []
  const mesh = batch.build(),
    index = mesh.index!
  return Array.from({ length: index.count / 3 }, (_, i) => {
    const t = new Triangle().setFromAttributeAndIndices(
      mesh.attributes.position,
      index.getX(3 * i),
      index.getX(3 * i + 1),
      index.getX(3 * i + 2),
    )
    assert.ok(Number.isFinite(t.getArea()) && t.getArea() > 0)
    return t
  })
}

function distance(triangles: Triangle[], ray: Ray) {
  const pt = new Vector3()
  let nearest = Infinity
  for (const t of triangles)
    if (ray.intersectTriangle(t.a, t.b, t.c, false, pt)) nearest = Math.min(nearest, ray.origin.distanceTo(pt))
  return nearest
}

test('four fitted houses keep surveyed setbacks and bounded geometry without extra porches', () => {
  assert.equal(sites.length, 4)
  for (const v of sites) {
    assert.equal(v.porches.length, 0)
    const masonry = new Batch(),
      tiles = new Batch(),
      windows = new Batch(),
      trim = new Batch()
    roof(v, masonry, tiles)
    elevations(v, windows, masonry)
    reveals(v, trim)
    assert.ok(trim.count < 1200 && masonry.count + tiles.count + windows.count < 850, v.fork)
    const seen = new Set<string>()
    for (const b of [masonry, tiles, windows, trim])
      for (const t of faces(b)) {
        const key = [t.a, t.b, t.c]
          .map((p) => p.toArray().join(','))
          .sort()
          .join('|')
        assert.ok(!seen.has(key), v.fork)
        seen.add(key)
      }
  }
  const v = villa('ironwork')
  const room = v.tiers![1]
  let area = 0
  edges(room.p, (x, z, u, w) => (area += (z * u - x * w) * 0.5))
  // Surveyed upper part: 32.5957 m². Its four corners lie on the 5 cm
  // grid after simplification. Check against the survey before rounding.
  assert.ok(Math.abs(area - 32.5957) < 0.2)
  const street = v.entry
  for (const s of room.sides) assert.ok((s.x - street.x) * street.uz - (s.z - street.z) * street.ux > 5)
})

test('the raised flat ends do not carry tile and the adjoining low wings keep their pitch', () => {
  for (const [v, end, wing] of [
    [villa('ironwork'), 14, 10],
    [villa('plinth'), 10, 4],
    [villa('ceramic'), null, 32],
  ] as const) {
    const solid = new Batch(),
      tiled = new Batch()
    roof(v, solid, tiled)
    const tiles = faces(tiled),
      caps = faces(solid)
    const probe = (id: number) => {
      const s = v.sides.find((q) => q.id === id)!
      return new Ray(new Vector3(...at(s, s.w * 0.44, v.base + v.floor + 2, -1)), new Vector3(0, -1, 0))
    }
    if (end !== null) {
      assert.equal(distance(tiles, probe(end)), Infinity)
      assert.ok(distance(caps, probe(end)) < 1.6)
    }
    assert.ok(Math.abs(distance(tiles, probe(wing)) - 1.785) < 0.01)
  }
})

test('the circular light fits on the upper deck, the north canopy has a recessed bay', () => {
  const v = villa('oculus')
  const cap = new Batch(),
    tile = new Batch(),
    glass = new Batch(),
    wall = new Batch()
  roof(v, cap, tile)
  assert.equal(tile.count, 0)
  const upper = v.tiers![1]
  const rim = faces(cap)
    .flatMap((t) => [t.a, t.b, t.c])
    .filter((p) => p.y > v.top + 0.5)
  assert.ok(rim.length > 48 && rim.every((p) => inside(p.x, p.z, upper.p)))
  elevations(v, glass, wall)
  const s = v.sides.find((s) => s.id === 28)!
  const ray = new Ray(new Vector3(...at(s, s.w / 2, v.base + 1.5, 1)), new Vector3(s.uz, 0, -s.ux))
  assert.ok(Math.abs(distance(faces(glass), ray) - 1.81) < 0.002)
  assert.ok(distance(faces(wall), ray) > 1.81)
})
