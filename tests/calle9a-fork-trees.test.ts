import assert from 'node:assert/strict'
import test from 'node:test'
import { reserveEntrances } from '../src/estates/access.ts'
import { layout, type Solid } from '../src/estates/layout.ts'
import { distance } from '../src/math.ts'
import { geometry } from '../src/trees/geometry.ts'
import { plantings } from '../src/trees/planting.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const { plants, solids } = plantings(streets)
const near = (x: number, z: number, r: number) => plants.filter((p) => distance(p, { x, z }) < r)

test('Calle 9A keeps a low verge by the bins and one fan palm inside 300', () => {
  const bins = near(-1483.8, 1903.14, 4.1)
  assert.ok(bins.length >= 3)
  for (const p of bins) {
    assert.equal(p.kind, 'hedge')
    assert.ok(p.height < 1.6)
    // Half a metre for the bin body, with the bags on the same line.
    const setback = -(p.x + 1483.8) * 0.81091 - (p.z - 1903.14) * 0.58517
    assert.ok(setback - 1.4 * p.width > 0.6)
  }
  const palms = near(-1452, 1945, 3).filter((p) => p.kind === 'fan')
  assert.equal(palms.length, 1)
  const trunk = solids.filter((s) => distance(s, palms[0]) < 1)
  assert.equal(trunk.length, 1)
  assert.equal(distance(trunk[0], palms[0]), 0)
})

test('the cleared plot stays open between the mesh posts and through to the back of 299', () => {
  assert.equal(near(-1465, 1934, 4.5).length, 0)
  assert.equal(near(-1471, 1940, 5.4).length, 0)
  assert.ok(solids.every((s) => distance(s, { x: -1468, z: 1939 }) > 12))
  for (const [x, z] of [
    [-1460.91, 1928.69],
    [-1457.18, 1934.15],
  ]) {
    const growth = near(x, z, 2.3)
    assert.ok(growth.length > 0)
    for (const p of growth) {
      assert.equal(p.kind, 'hedge')
      assert.ok(p.height < 1.3)
      // Keep the middle four metres clear even at full extension.
      const along = (p.x + 1459.045) * 0.5641 + (p.z - 1931.42) * 0.8257
      assert.ok(Math.abs(along) - 1.4 * p.width > 2)
    }
  }
})

test('both near meshes clear houses, drives, boundary walls and pavement at the fork', () => {
  const barriers: Solid[] = []
  layout(barriers)
  reserveEntrances((x, z, r) => barriers.push({ x, z, r }))
  const hit = { kind: 0 }
  const beds = plants.filter((p) => p.x >= -1490 && p.x <= -1445 && p.z >= 1898.3 && p.z <= 1956)
  let triangles = 0
  for (const tree of beds) {
    const c = tree.width * Math.cos(tree.yaw),
      s = tree.width * Math.sin(tree.yaw)
    const nearby = barriers.filter((o) => distance(o, tree) < o.r + 4)
    for (const level of [0, 1] as const) {
      const mesh = geometry(tree.kind, level)
      if (level === 0) triangles += mesh.index!.count / 3
      const { position: p, treeShape: t } = mesh.attributes
      for (let i = 0; i < p.count; i++)
        for (const f of [-1, 1]) {
          const u = p.getX(i) + f * t.getX(i),
            v = p.getZ(i) + f * t.getZ(i)
          const x = tree.x + c * u + s * v,
            z = tree.z - s * u + c * v
          assert.ok(!streets.inBuilding(x, z))
          const edge = streets.nearest(x, z)!.edge
          assert.ok(edge > 1.75)
          if (tree.height * (p.getY(i) + f * t.getY(i)) > 3) continue
          assert.ok(edge > 2.8)
          streets.index!.sample(x, z, hit)
          assert.equal(hit.kind, 0)
          assert.ok(nearby.every((o) => distance(o, { x, z }) > o.r + 0.35))
        }
      mesh.dispose()
    }
  }
  assert.ok(triangles > 0 && triangles <= 2300)
})

test('retiring two wall beds preserves the next garden and the outskirts scatter', () => {
  for (const [x, z, kind, width] of [
    [-1787.158, 1840.459, 'orange', 0.961946],
    [-1731.684, 1920.637, 'orange', 0.861586],
    [-3082.802, -1226.576, 'pine', 0.99837],
  ] as const) {
    const [tree] = near(x, z, 0.01)
    assert.equal(tree?.kind, kind)
    assert.ok(Math.abs(tree.width - width) < 0.00001)
  }
})
