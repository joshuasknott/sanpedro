import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3, Triangle } from 'three'
import { gardenFloor, contactHeight } from '../src/azahar/floor.ts'
import { canalPoint, canalRim, canalPath, canalSolids, stage, drop } from '../src/estates/canal-site.ts'
import { canal } from '../src/estates/canal.ts'
import { Work } from '../src/estates/finishes.ts'
import { pools, poolTerraces } from '../src/estates/pools.ts'
import { inside, edges } from '../src/math.ts'
import { plantings } from '../src/trees/planting.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const courts = pools(streets, [])
const index = courts.findIndex(({ ring }) => ring[0].x === -1442.83 && ring[0].z === 965.01)
const pool = courts[index],
  rim = poolTerraces(streets)[index]
const water = pool.ring.flatMap((c) => [c.x, c.z])
function garden(fine: boolean) {
  const work = new Work()
  canal(streets, pool, work, fine)
  return new Mesh(work.build(), new MeshBasicMaterial({ side: DoubleSide }))
}

test('the long branch of the surveyed pool stays open through the stepped deck at both detail levels', () => {
  let area = 0
  edges(water, (x, z, u, w) => {
    area += x * w - z * u
  })
  assert.ok(Math.abs(Math.abs(area / 2) - 82.28) < 0.01)
  assert.equal(pool.width, 0.28)
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  for (const mesh of [garden(false), garden(true)]) {
    const g = mesh.geometry,
      p = g.getAttribute('position'),
      idx = g.index!
    assert.ok(idx.count && idx.count / 3 < 1000)
    const tri = new Triangle(),
      mid = new Vector3()
    for (let i = 0; i < idx.count; i += 3) {
      tri.a.fromBufferAttribute(p, idx.getX(i))
      tri.b.fromBufferAttribute(p, idx.getX(i + 1))
      tri.c.fromBufferAttribute(p, idx.getX(i + 2))
      tri.getMidpoint(mid)
      assert.ok(tri.getArea() > 5e-7)
      assert.ok(!inside(mid.x, mid.z, water) && !streets.inBuilding(mid.x, mid.z))
    }
    let count = 0
    for (let u = -8; u <= 9; u += 0.31)
      for (let v = -11.72; v < 8; v += 0.28) {
        const [x, z] = canalPoint(u, v)
        if (!inside(x, z, water)) continue
        ray.ray.origin.set(x, 27, z)
        assert.equal(ray.intersectObject(mesh, false).length, 0)
        assert.equal(gardenFloor(x, z, streets), undefined)
        count++
      }
    assert.ok(count > 900)
  }
  for (const { x, z } of plantings(streets).plants) assert.ok(!inside(x, z, canalRim) && !inside(x, z, canalPath))
})

test('foot contacts follow the stone paths, timber treads and rising terrain to within 8 mm', () => {
  const mesh = garden(false)
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  const levels = new Set<number>()
  let samples = 0,
    paved = 0,
    bank = 0
  for (let u = -9.971; u < 14; u += 0.19)
    for (let v = -14.183; v < 10; v += 0.19) {
      const [x, z] = canalPoint(u, v)
      if (!inside(x, z, canalRim) && !inside(x, z, canalPath)) continue
      if (inside(x, z, rim) || canalSolids.some((a) => Math.hypot(x - a.x, z - a.z) < 0.61)) continue
      ray.ray.origin.set(x, 27, z)
      const hit = ray.intersectObject(mesh, false)[0]
      assert.ok(hit, `hole at ${x}, ${z}`)
      const visible = Math.max(streets.surface(x, z), hit.point.y)
      const e = contactHeight(streets, x, z) - visible
      assert.ok(Math.abs(e) < 0.008, `contact error ${e} at ${x}, ${z}`)
      const foot = gardenFloor(x, z, streets)
      if (foot?.sound === 'bridge') {
        const i = Math.round((stage - foot.y) / drop)
        assert.ok(Math.abs(foot.y - (stage - i * drop)) < 1e-5)
        levels.add(i)
      } else if (foot?.sound === 'asphalt') paved++
      else if (!foot) bank++
      samples++
    }
  assert.deepEqual(levels, new Set([0, 1, 2, 3]))
  assert.ok(samples > 5500 && paved > 500 && bank > 450)
})
