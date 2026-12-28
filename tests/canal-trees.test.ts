import assert from 'node:assert/strict'
import test from 'node:test'
import { canalPath, canalPoint, canalRim } from '../src/estates/canal-site.ts'
import { geometry } from '../src/trees/geometry.ts'
import { plantings } from '../src/trees/planting.ts'
import { nearPolygon } from '../src/trees/siting.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const { plants, solids } = plantings(streets)
const trees = [[-1458.4, 964.2], canalPoint(-2.94, -4.63), canalPoint(2.62, -4.59), canalPoint(6.22, -6.23)].map(
  ([x, z]) => {
    const nearby = (o: { x: number; z: number }) => Math.hypot(o.x - x, o.z - z) < 0.6
    const group = plants.filter(nearby)
    assert.equal(group.length, 1)
    const [tree] = group
    assert.deepEqual(solids.filter(nearby), [{ x, z, r: tree.width * (tree.kind === 'orange' ? 0.18 : 0.28) }])
    return tree
  },
)

test('lot 389 keeps the four surveyed centres with lower citrus and distinct outer crowns', () => {
  assert.deepEqual(
    trees.map((t) => t.kind),
    ['carob', 'orange', 'orange', 'carob'],
  )
  const heights = trees.map((tree) => {
    const mesh = geometry(tree.kind, 0)
    mesh.computeBoundingBox()
    const h = mesh.boundingBox!.max.y * tree.height
    mesh.dispose()
    return h
  })
  const [west, left, right, east] = heights
  assert.ok(west > east + 0.5 && east > right + 0.4 && right > left + 0.45)
  assert.ok(left > 2.5 && west < 6)
  assert.ok(trees[0].tone > trees[3].tone + 0.4)
})

test('the low forks clear the canal steps, water and both stone paths', () => {
  const pool = streets.data.pools.find((r) => r[0] === -1443.06 && r[1] === 963.86)!
  for (const { kind, x, z, width, height, yaw } of trees) {
    const c = Math.cos(yaw) * width,
      s = Math.sin(yaw) * width
    // The shader derives the crown deformation from its fixed trunk location.
    const seed = x * 0.317 + z * 0.741
    const growth = 2 * (seed - Math.floor(seed)) - 1
    const ground = streets.surface(x, z)
    for (const level of [0, 1] as const) {
      const mesh = geometry(kind, level)
      const { position: p, treeShape: b } = mesh.attributes
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) + growth * b.getX(i),
          v = p.getZ(i) + growth * b.getZ(i)
        const a = x + c * u + s * v,
          d = z - s * u + c * v
        const y = ground + height * (p.getY(i) + growth * b.getY(i))
        assert.ok(!nearPolygon(a, d, pool, 0.08))
        assert.ok(!nearPolygon(a, d, canalRim, 0.08))
        if (nearPolygon(a, d, canalPath, 0.08)) assert.ok(y - streets.surface(a, d) > 2.2)
      }
      mesh.dispose()
    }
  }
})
