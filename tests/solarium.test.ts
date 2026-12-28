import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Triangle, Vector3 } from 'three'
import { Work } from '../src/estates/finishes.ts'
import { pools, poolTerraces } from '../src/estates/pools.ts'
import { solarium, solariumRing, solariumSolids } from '../src/estates/solarium.ts'
import { Collision, type Disc } from '../src/game/collision.ts'
import { edges, inside } from '../src/math.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const fixed: Disc[] = []
const active = pools(streets, fixed)
const index = active.findIndex((p) => Math.hypot(p.x + 1001.81, p.z - 1043.95) < 0.1)
const pool = active[index]
const deck = poolTerraces(streets)[index]
const [, , x0, z0, x1, z1] = deck
const length = Math.hypot(x1 - x0, z1 - z0)
const ux = (x1 - x0) / length,
  uz = (z1 - z0) / length
function at(u: number, d: number) {
  const x = x0 + u * ux + d * uz,
    z = z0 + u * uz - d * ux
  return new Vector3(x, streets.surface(x, z), z)
}

const material = new MeshBasicMaterial({ side: DoubleSide })
const [main, near] = [false, true].map((fine) => {
  const work = new Work()
  solarium(streets, pool, work, fine)
  return new Mesh(work.build(), material)
})

test('only the east side of this Calle 7C pool receives the apron, with no overlap at the mitres', () => {
  const elsewhere = new Work()
  for (const p of active)
    if (p !== pool) {
      solarium(streets, p, elsewhere, false)
      solarium(streets, p, elsewhere, true)
    }
  assert.equal(elsewhere.count, 0)
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(solariumRing[i] - deck[i + 2]) < 1e-5)
  assert.ok(!inside(pool.x, pool.z, solariumRing))
  let twiceArea = 0
  edges(solariumRing, (x, z, a, b) => {
    twiceArea += x * b - a * z
  })
  const geometry = main.geometry
  const p = geometry.attributes.position,
    ids = geometry.index!
  const tri = new Triangle()
  let paved = 0
  for (let i = 0; i < ids.count; i += 3) {
    const vertices = [tri.a, tri.b, tri.c]
    for (const [j, v] of vertices.entries()) v.fromBufferAttribute(p, ids.getX(i + j))
    // Exclude the vertical skirts, legs and furnishings.
    if (!vertices.every((v) => Math.abs(v.y - streets.surface(v.x, v.z)) < 0.03)) continue
    for (const v of vertices) assert.ok((v.x - x0) * uz - (v.z - z0) * ux > -0.0001)
    const centre = tri.getMidpoint(new Vector3())
    assert.ok(inside(centre.x, centre.z, solariumRing))
    assert.ok(!inside(centre.x, centre.z, deck))
    const n = tri.getNormal(new Vector3())
    assert.ok(n.y > 0.99)
    paved += tri.getArea() * n.y
    for (let j = 0; j <= 4; j++)
      for (let k = 0; k <= 4 - j; k++) {
        const v = tri.a
          .clone()
          .multiplyScalar((4 - j - k) / 4)
          .addScaledVector(tri.b, j / 4)
          .addScaledVector(tri.c, k / 4)
        const step = v.y - streets.surface(v.x, v.z)
        assert.ok(step > 0.005 && step < 0.022, 'Unseated paving at ' + [v.x, v.z])
      }
  }
  assert.ok(paved > 50 && Math.abs(paved - Math.abs(twiceArea) / 2) < 0.002)
})

test('a walker can pass the shaded seats, turn the corner and reach the south lawn', () => {
  const world = new Collision(streets)
  world.add([...fixed, ...solariumSolids])
  function pass(u: number, d: number) {
    const { x, z } = at(u, d)
    assert.ok(!world.test(x, z, 0.35), 'Blocked lane at ' + [u, d])
  }
  for (let u = 0; u < length; u += 0.1) for (const d of [0.45, 0.75, 1.03]) pass(u, d)
  for (let d = -5.5; d < 2.7; d += 0.1) pass(length + 0.5, d)
  for (let d = 0.45; d < 3.5; d += 0.1) pass(8.3, d)
  for (const u of [12, 12.43, 12.83]) {
    const v = at(u, 0.96)
    const hits = new Raycaster(v.clone().add(new Vector3(0, 0.06, 0)), new Vector3(0, 1, 0)).intersectObjects([
      main,
      near,
    ])
    assert.ok(hits.length && hits[0].point.y - v.y > 2.15 && hits[0].point.y - v.y < 3.1)
  }
})

test('the four loungers, shade table and pot have matching collisions and grounded supports', () => {
  for (const { x, z } of solariumSolids) {
    const v = new Vector3(x, streets.surface(x, z) + 1.3, z)
    const ray = new Raycaster(v, new Vector3(0, -1, 0), 0, 1.2)
    assert.ok(ray.intersectObject(main).length, 'Empty obstacle at ' + [x, z])
  }
  const p = main.geometry.attributes.position
  for (const [u, d] of [
    [10.62, 1.93],
    [14.24, 1.88],
    [21.23, -2.92],
    [21.47, -1.65],
  ]) {
    for (const s of [-0.81, 0.81])
      for (const t of [-0.32, 0.32]) {
        const v = at(u + s, d + t)
        const onApron = inside(v.x, v.z, solariumRing)
        let feet = 0
        for (let i = 0; i < p.count; i++) {
          if (Math.hypot(p.getX(i) - v.x, p.getZ(i) - v.z) > 0.055) continue
          const h = p.getY(i) - v.y - (onApron ? 0.015 : 0)
          if (h >= -0.02 && h <= 0) feet++
        }
        assert.ok(feet >= 4, 'Unsupported lounger at ' + [u + s, d + t])
      }
  }
})

test('the main and near batches share the triangle budget without duplicate or degenerate faces', (t) => {
  const faces = new Set<string>()
  for (const { geometry } of [main, near]) {
    const p = geometry.attributes.position,
      ids = geometry.index!
    const tri = new Triangle()
    t.diagnostic((geometry === main.geometry ? 'main ' : 'near ') + ids.count / 3)
    for (let i = 0; i < ids.count; i += 3) {
      const vertices = [tri.a, tri.b, tri.c]
      for (const [j, v] of vertices.entries()) {
        v.fromBufferAttribute(p, ids.getX(i + j))
        const h = v.y - streets.surface(v.x, v.z)
        if (h > 0.04 && h < 2.15)
          assert.ok(solariumSolids.some((s) => Math.hypot(s.x - v.x, s.z - v.z) < s.r + 0.18))
      }
      assert.ok(tri.getArea() > 1e-7)
      const key = vertices
        .map((v) => v.toArray().join(','))
        .sort()
        .join('|')
      assert.ok(!faces.has(key))
      faces.add(key)
    }
  }
  assert.ok(faces.size < 1500)
})
