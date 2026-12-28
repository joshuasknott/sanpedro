import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Triangle, Vector3 } from 'three'
import { bancal, bancalRings, bancalSolids } from '../src/estates/bancal.ts'
import { Work } from '../src/estates/finishes.ts'
import { layout, type Solid } from '../src/estates/layout.ts'
import { Collision } from '../src/game/collision.ts'
import { centroid, edges, inside, mix } from '../src/math.ts'
import { plantings } from '../src/trees/planting.ts'
import { at, plan } from '../src/villas/plan.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const main = new Work(),
  fine = new Work()
bancal(streets, main, false)
bancal(streets, fine, true)
const count = main.count + fine.count
const stone = new Mesh(main.build())
const paved = (x: number, z: number) => bancalRings.some((p) => inside(x, z, p))
function down(x: number, z: number) {
  const ray = new Raycaster(new Vector3(x, 40, z), new Vector3(0, -1, 0))
  return ray.intersectObject(stone)[0]?.point.y
}

test('the two landings and courtyard follow the masks and grade without burying the trim', () => {
  assert.ok(count < 1200)
  let target = 0,
    area = 0
  for (const ring of bancalRings) edges(ring, (x, z, u, v) => (target += (z * u - x * v) / 2))
  assert.ok(Math.abs(target - 232.525) < 0.01)
  for (const geo of [stone.geometry, fine.build()]) {
    const pos = geo.getAttribute('position'),
      ids = geo.getIndex()!.array
    for (let i = 0; i < ids.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(pos, ids[i + k]))
      const t = new Triangle(a, b, c),
        n = t.getNormal(new Vector3())
      assert.ok(t.getArea() > 1e-6)
      const { x, y, z } = t.getMidpoint(new Vector3())
      if (geo !== stone.geometry) {
        const gap = y - down(x, z)
        assert.ok(n.y > 0.99 && gap > 0.002 && gap < 0.009)
        continue
      }
      if (!paved(x, z) || Math.abs(n.y) < 0.01) continue
      assert.ok(n.y > 0.998 && !streets.inBuilding(x, z))
      area += n.y * t.getArea()
      for (const p of [
        t.getMidpoint(new Vector3()),
        a.clone().lerp(b, 0.5),
        b.clone().lerp(c, 0.5),
        c.clone().lerp(a, 0.5),
      ]) {
        const h = p.y - streets.surface(p.x, p.z)
        assert.ok(h > 0.014 && h < 0.032)
      }
    }
  }
  assert.ok(Math.abs(target - area) < 0.01)
  const x = -1377.414,
    z = 954.972
  assert.ok(!paved(x, z) && Math.abs(down(x, z) - streets.surface(x, z) - 0.141) < 0.003)
  assert.ok(bancalSolids.length > 0)
  for (const p of bancalSolids) assert.ok(Math.abs(down(p.x, p.z) - streets.surface(p.x, p.z) - 0.286) < 0.003)
})

test('the shuttered wings, canopy feet and west threshold retain a clear paved approach', () => {
  const [floors, style, ...p] = streets.data.buildings.find((b) => b[2] === -1403.7 && b[3] === 965.95)!
  let area = 0,
    lo = Infinity,
    hi = -Infinity
  edges(p, (x, z, a, b) => {
    area += (z * a - x * b) / 2
    lo = Math.min(lo, streets.height(x, z))
    hi = Math.max(hi, streets.height(x, z))
  })
  const villa = plan({ ...centroid(p), p, floors, style, area, base: mix(lo, hi, 0.43) + 0.12 }, streets)
  assert.equal(villa.neighbour, 'court')
  assert.equal(villa.entry.id, 22)
  const collision = new Collision(streets),
    walls: Solid[] = []
  layout(walls)
  const trees = plantings(streets)
  collision.add(walls)
  collision.add(trees.solids)
  collision.add(bancalSolids)
  for (const tree of trees.plants) assert.ok(!paved(tree.x, tree.z))
  const canopy = villa.sides.find((s) => s.id === 20)!
  for (let i = 0; i < 4; i++) {
    const [x, , z] = at(canopy, mix(1.15, canopy.w - 0.5, i / 3), 0, 1.41)
    assert.ok(paved(x, z) && down(x, z) > streets.surface(x, z))
    collision.add([{ x, z, r: 0.04 }])
  }
  const [x, , z] = at(villa.entry, villa.entry.w / 4, 0, 0.43)
  const step = villa.base + 0.08 - down(x, z)
  assert.ok(step > 0.025 && step < 0.055)
  function walk(route: number[][]) {
    for (let i = 1; i < route.length; i++) {
      const [a, b] = route[i - 1],
        [c, d] = route[i]
      for (let k = 0; k <= 40; k++) {
        const [x, , z] = at(canopy, mix(b, d, k / 40), 0, mix(a, c, k / 40))
        const rise = down(x, z) - streets.surface(x, z)
        assert.ok(paved(x, z) && rise > 0.012 && rise < 0.033, `paving at ${x}, ${z}`)
        assert.ok(!collision.test(x, z, 0.31), `clear at ${x}, ${z}`)
      }
    }
  }
  walk([
    [2.5, 0.58],
    [2.5, 11.3],
    [11.4, 11.3],
    [11.4, 1.7],
    [2.5, 1.7],
  ])
  walk([
    [7.2, 19.9],
    [7.2, 11.3],
    [2.5, 11.3],
    [2.5, 13.1],
    [-1.75, 13.1],
    [-2.6, 14.7],
    [-3.6, 16.7],
    [-6.8, 17],
  ])
})
