import assert from 'node:assert/strict'
import test from 'node:test'
import { Ray, Triangle, Vector3 } from 'three'
import { centroid, edges, inside } from '../src/math.ts'
import { elevations, reveals } from '../src/villas/facades.ts'
import { at, houseSurvey, plan, roofPitch } from '../src/villas/plan.ts'
import { roof } from '../src/villas/roof.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const sites = streets.data.buildings.flatMap(([floors, style, ...p]) => {
  if (!houseSurvey(p)) return []
  let area = 0
  edges(p, (x, z, u, w) => (area += (z * u - x * w) * 0.5))
  const lot = { ...centroid(p), floors, style, p, base: streets.height(p[0], p[1]), area }
  const villa = plan(lot, streets)
  return villa.neighbour ? [{ lot, villa }] : []
})

test('fitted exteriors select only their surveyed wings and leave the footprint intact', () => {
  const houses = sites.filter(({ villa }) => !villa.annex)
  assert.deepEqual(houses.map(({ villa }) => villa.neighbour).sort(), [
    'apricot',
    'court',
    'cream',
    'cypress',
    'ivy',
    'ochre',
    'solar',
    'walnut',
  ])
  assert.equal(sites.length, houses.length + 2)
  for (const { lot, villa: v } of sites) {
    assert.equal(v.p, lot.p)
    assert.equal(v.floors, lot.floors)
    assert.equal(v.modern, false)
    assert.equal(v.porches.length, 0)
    if (v.annex) assert.equal(v.neighbour, 'cream')
    else {
      assert.equal(v.tiers![0].p, lot.p)
      assert.deepEqual(
        v.tiers!.map((t) => [t.start, t.count]),
        [
          [0, 1],
          [1, 1],
        ],
      )
    }
  }
})

function triangles(batch: Batch) {
  if (!batch.count) return []
  const g = batch.build(),
    p = g.getAttribute('position'),
    index = g.getIndex()!
  const result: Triangle[] = []
  for (let i = 0; i < index.count; i += 3) {
    const t = new Triangle().setFromAttributeAndIndices(p, index.getX(i), index.getX(i + 1), index.getX(i + 2))
    assert.ok(t.getArea() > 0 && Number.isFinite(t.getArea()))
    result.push(t)
  }
  return result
}

test('both levels have pitched tile, supported stacks and bounded non-duplicated trim', () => {
  for (const { villa: v } of sites) {
    const walls = new Batch(),
      masonry = new Batch(),
      tiles = new Batch(),
      trim = new Batch()
    elevations(v, walls, masonry)
    roof(v, masonry, tiles)
    reveals(v, trim)
    assert.ok(trim.count > 0 && trim.count < 1800, v.neighbour)
    assert.ok(masonry.count + tiles.count + walls.count < 1200, v.neighbour)
    const pitched = triangles(tiles)
    const shell = triangles(masonry)
    const seen = new Set()
    for (const t of [...pitched, ...shell, ...triangles(walls), ...triangles(trim)]) {
      const key = [t.a, t.b, t.c]
        .map((p) => p.toArray().join(','))
        .sort()
        .join('|')
      assert.ok(!seen.has(key), v.neighbour)
      seen.add(key)
    }
    if (v.annex) continue
    assert.ok(
      pitched.some((t) => t.a.y > v.top + 0.3),
      v.neighbour,
    )
    assert.ok(
      pitched.some((t) => t.a.y > v.base + v.floor + 0.25 && t.a.y < v.top - 1),
      v.neighbour,
    )
    for (const t of shell)
      for (const p of [t.a, t.b, t.c]) {
        if (p.y > v.top + 0.15) assert.ok(inside(p.x, p.z, v.tiers![1].p), v.neighbour)
      }
  }
})

test('the solar frames sit on the two actual slopes rather than crossing a hip', () => {
  const v = sites.find((s) => s.villa.neighbour === 'solar')!.villa
  const tiles = new Batch(),
    solid = new Batch()
  roof(v, solid, tiles)
  const slopes = triangles(tiles)
  const surfaces = triangles(solid)
  const ray = new Ray(new Vector3(), new Vector3(0, -1, 0))
  const height = (mesh: Triangle[]) =>
    Math.max(...mesh.map((t) => ray.intersectTriangle(t.a, t.b, t.c, false, new Vector3())?.y ?? -Infinity))
  for (const [id, left, right, ridge] of [
    [4, 0.48, 6.6, 3.82],
    [14, 2.52, 9.66, 2.37],
  ]) {
    const s = v.tiers![1].sides.find((edge) => edge.id === id)!
    for (const u of [left + 0.15, (left + right) / 2, right - 0.15])
      for (const run of [ridge - 1.55, ridge - 0.12]) {
        ray.origin.set(...at(s, u, v.top + 6, -run))
        const tile = height(slopes)
        assert.ok(Math.abs(tile - v.top - roofPitch(v) * run) < 0.002)
        const gap = height(surfaces) - tile
        assert.ok(gap > 0.085 && gap < 0.11)
      }
  }
})
