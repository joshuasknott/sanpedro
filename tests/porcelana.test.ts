import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Triangle, Vector3 } from 'three'
import { Work } from '../src/estates/finishes.ts'
import { court, pools, poolTerraces } from '../src/estates/pools.ts'
import { porcelana, porcelanaRings } from '../src/estates/porcelana.ts'
import { Collision, type Disc } from '../src/game/collision.ts'
import { inside } from '../src/math.ts'
import { nearPolygon } from '../src/trees/siting.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const [ring] = porcelanaRings
const [main, detail] = [false, true].map((fine) => {
  const work = new Work()
  porcelana(streets, work, fine)
  return work.build()
})
const fixed: Disc[] = []
const basins = pools(streets, fixed)
const decks = poolTerraces(streets)
const i = decks.findIndex((p) => inside(-1630.26, 1197.83, p))
const villa = streets.data.buildings.find((b) => b[2] === -1634.25 && b[3] === 1183.15)!.slice(2)
const mat = new MeshBasicMaterial({ side: DoubleSide })
const stone = new Mesh(main, mat)
const pool = new Work()
court(streets, basins[i], pool, new Batch())
const coping = new Mesh(pool.build(), mat)
const along = Math.atan2(5.15, 13.11)
function at(u: number, d: number) {
  const x = -1626.715 + u * Math.cos(along) + d * Math.sin(along)
  const z = 1196.435 - u * Math.sin(along) + d * Math.cos(along)
  return { x, z, y: streets.surface(x, z) }
}
function height(u: number, d: number, m = stone) {
  const { x, y, z } = at(u, d)
  const ray = new Raycaster(new Vector3(x, y + 1, z), new Vector3(0, -1, 0), 0, 1)
  const hit = ray.intersectObject(m)[0]
  assert.ok(hit, 'exposed lawn at ' + [u, d])
  return hit.point.y
}

test('Calle 4C stone stops outside the raised skirt and inside the three villa returns', (t) => {
  let triangles = 0
  for (const g of [main, detail]) {
    const v = g.getAttribute('position'),
      idx = g.index!
    t.diagnostic((g === main ? 'main ' : 'detail ') + idx.count / 3)
    triangles += idx.count / 3
    for (let k = 0; k < v.count; k++) {
      const x = v.getX(k),
        z = v.getZ(k)
      assert.ok(!nearPolygon(x, z, decks[i], 0.002))
      assert.ok(!nearPolygon(x, z, villa, 0.018))
      assert.ok(nearPolygon(x, z, ring, 0.001))
    }
    const tri = new Triangle()
    for (let j = 0; j < idx.count; j += 3) {
      tri.a.fromBufferAttribute(v, idx.getX(j))
      tri.b.fromBufferAttribute(v, idx.getX(j + 1))
      tri.c.fromBufferAttribute(v, idx.getX(j + 2))
      assert.ok(tri.getArea() > 1e-7)
    }
  }
  assert.ok(triangles < 1000)
  for (const d of [-7.1, -4, -1.75, 1.6, 3.4, 7.2]) {
    assert.ok(Math.abs(height(0.59, d) - height(0.576, d, coping)) < 0.001)
  }
})

test('the entire paving mask has supported flagstones and keeps the pale inset below the landings', () => {
  for (let u = -3.84; u < 5.925; u += 0.31)
    for (let d = -9.18; d < 9.573; d += 0.29) {
      const { x, y, z } = at(u, d)
      if (!inside(x, z, ring)) continue
      const lift = height(u, d) - y
      assert.ok(lift > 0.025 && lift < 0.35)
    }
  const rim = height(0.576, 0, coping)
  assert.ok(height(1, 0) < rim - 0.06 && height(1, 2) > rim)
  for (const u of [2.44, 2.89, 3.34, 3.79]) assert.ok(height(u, 0) > height(u - 0.12, 0) + 0.02)
  assert.ok(height(4, 4) > height(3.7, 4) + 0.1)
})

test('both descents stay walkable and reach the lawn within a final low step', () => {
  const world = new Collision(streets)
  world.add(fixed)
  function clear(u: number, d: number) {
    const { x, z } = at(u, d)
    assert.ok(!world.test(x, z, 0.31), 'blocked at ' + [u, d])
  }
  for (let d = -8.4; d <= 8.5; d += 0.1) clear(1.65, d)
  for (const d of [-8.44, 8.59]) {
    let last = height(1.65, d),
      steps = 0
    for (let u = 1.65; u > -3.9; u -= 0.07) {
      clear(u, d)
      const y = height(u, d)
      assert.ok(last - y < 0.11 && last >= y - 0.001)
      if (last - y > 0.08) steps++
      last = y
    }
    assert.equal(steps, d < 0 ? 2 : 3)
    assert.ok(last - at(-3.91, d).y < 0.1)
    clear(-4.1, d)
  }
})
