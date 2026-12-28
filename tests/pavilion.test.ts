import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Triangle, Vector3 } from 'three'
import { Work } from '../src/estates/finishes.ts'
import { layout, type Solid } from '../src/estates/layout.ts'
import { pavilion, pavilionSolids } from '../src/estates/pavilion.ts'
import { pavilionPaving } from '../src/estates/pavilion-site.ts'
import { court, pools, poolTerraces } from '../src/estates/pools.ts'
import { Collision } from '../src/game/collision.ts'
import { inside } from '../src/math.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const fixed: Solid[] = []
layout(fixed)
const tee = pools(streets, fixed).find((p) => Math.hypot(p.x + 1427, p.z - 1234) < 3)!
const [pad] = pavilionPaving
const along = Math.atan2(1.5, 12.85)
function at(u: number, d: number) {
  const x = -1425.575 + u * Math.cos(along) - d * Math.sin(along)
  const z = 1220.8 + u * Math.sin(along) + d * Math.cos(along)
  return { x, z, y: streets.surface(x, z) }
}
const material = new MeshBasicMaterial({ side: DoubleSide })
const [structure, details] = [false, true].map((fine) => {
  const m = new Work()
  pavilion(m, streets, fine)
  return new Mesh(m.build(), material)
})

test('paving meets the T pool mitres with both shoulders kept outside the raised deck', () => {
  const deck = poolTerraces(streets).find((p) => inside(tee.x, tee.z, p))!
  assert.equal(tee.width, 1.92)
  for (let i = 0; i < 4; i++) {
    const j = (6 - i) * 2
    assert.ok(Math.hypot(pad[16 + 2 * i] - deck[j], pad[17 + 2 * i] - deck[j + 1]) < 1e-5)
  }
  for (const { x, z } of pavilionSolids) {
    assert.ok(inside(x, z, pad))
    assert.ok(!inside(x, z, deck))
  }
  for (const u of [-7, 7]) {
    const { x, z } = at(u, 9.7)
    assert.ok(inside(x, z, pad))
  }
})

test('posts, planters, lounges and masts leave clear passages between pool houses and along the T', () => {
  const world = new Collision(streets)
  world.add([...fixed, ...pavilionSolids])
  function clear(u: number, d: number) {
    const { x, z } = at(u, d)
    assert.ok(!world.test(x, z, 0.31), 'blocked at ' + [u, d])
  }
  for (let i = -60; i <= 60; i++) clear(i / 10, -3)
  for (const u of [-1.36, 0, 1.36]) for (let i = -70; i <= 58; i++) clear(u, i / 10)
  for (const sign of [-1, 1]) {
    for (let i = 39; i <= 97; i++) clear(sign * 7, i / 10)
    for (const [u, d] of [
      [2.12, 1.78],
      [4.07, 1.71],
      [4.26, 4.45],
      [5.55, 5.68],
      [4.12, 5.74],
    ]) {
      const { x, z } = at(sign * u, d)
      assert.ok(world.test(x, z, 0.1))
    }
  }
})

test('each collision centre has a foot, plinth or planter grounded on the local slope', () => {
  for (const { x, z, r } of pavilionSolids) {
    const ground = streets.surface(x, z)
    const supported = [along, along + Math.PI / 2, along + Math.PI, along - Math.PI / 2].some((angle) => {
      const ray = new Raycaster(
        new Vector3(x, ground + 0.064, z),
        new Vector3(Math.cos(angle), 0, Math.sin(angle)),
        0,
        r + 0.05,
      )
      return ray.intersectObject(structure).length > 0
    })
    assert.ok(supported, 'missing support at ' + [x, z])
  }
})

test('continuous overhead shade in three bays and two high parasols over the deck', () => {
  const m = new Work()
  court(streets, tee, m, new Batch())
  const raised = new Mesh(m.build(), material)
  const up = new Vector3(0, 1, 0)
  function clearance(u: number, d: number, aboveDeck = false) {
    const { x, y, z } = at(u, d)
    const base = aboveDeck
      ? new Raycaster(new Vector3(x, y + 2, z), new Vector3(0, -1, 0)).intersectObject(raised)[0].point.y
      : y
    const ray = new Raycaster(new Vector3(x, base + 0.12, z), up)
    const hit = ray.intersectObjects([structure, details])[0]
    assert.ok(hit && hit.point.y > base + 2.15 && hit.point.y < base + 3.4, 'unexpected clearance at ' + [u, d])
  }
  for (const u of [-4.13, 0.25, 4.21]) {
    for (const d of [-5.67, -3, -1, 0]) clearance(u, d)
  }
  for (const sign of [-1, 1]) {
    clearance(sign * 4.12, 6.78, true)
    clearance(sign * 3.24, 7.07, true)
  }
})

test('geometry stays between the end buildings and within the two batch budgets', (t) => {
  for (const mesh of [structure, details]) {
    const g = mesh.geometry,
      index = g.index!,
      p = g.getAttribute('position')
    const count = index.count / 3
    t.diagnostic((mesh === structure ? 'permanent ' : 'detail ') + count)
    assert.ok(count < (mesh === structure ? 1200 : 2000))
    const tri = new Triangle()
    for (let i = 0; i < index.count; i += 3) {
      tri.a.fromBufferAttribute(p, index.getX(i))
      tri.b.fromBufferAttribute(p, index.getX(i + 1))
      tri.c.fromBufferAttribute(p, index.getX(i + 2))
      assert.ok(tri.getArea() > 1e-7)
      for (const v of [tri.a, tri.b, tri.c]) {
        const u = (v.x + 1425.575) * Math.cos(along) + (v.z - 1220.8) * Math.sin(along)
        assert.ok(Math.abs(u) < 6.15)
      }
    }
  }
})
