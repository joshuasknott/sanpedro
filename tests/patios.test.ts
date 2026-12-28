import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3, Triangle } from 'three'
import { Work } from '../src/estates/finishes.ts'
import { layout, type Solid } from '../src/estates/layout.ts'
import { patioLawns, patioRings, patioSolids, patios } from '../src/estates/patios.ts'
import { pools, poolTerraces } from '../src/estates/pools.ts'
import { Collision } from '../src/game/collision.ts'
import { inside } from '../src/math.ts'
import { plantings } from '../src/trees/planting.ts'
import { nearPolygon } from '../src/trees/siting.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const [main, detail] = [false, true].map((fine) => {
  const m = new Work()
  patios(streets, m, fine)
  return m.build()
})
const mesh = new Mesh(main, new MeshBasicMaterial({ side: DoubleSide }))
const lawn = (x: number, z: number) => patioLawns.some((p) => inside(x, z, p))
const paved = (x: number, z: number) => patioRings.some((p) => inside(x, z, p))
function at(u: number, d: number) {
  const x = -625 + u * Math.cos(0.283) - d * Math.sin(0.283),
    z = 1100 + u * Math.sin(0.283) + d * Math.cos(0.283)
  return { x, z, y: streets.surface(x, z) }
}

test('Calle 3 lawns and paving wrap the three pools without touching the coping or apartments', (t) => {
  const decks = poolTerraces(streets).filter((p) => lawn(p[0], p[1]))
  assert.equal(decks.length, 3)
  for (const p of decks)
    for (let i = 0; i < p.length; i += 2) {
      assert.ok(lawn(p[i], p[i + 1]))
      assert.ok(!paved(p[i], p[i + 1]))
    }

  for (const g of [main, detail]) {
    const v = g.getAttribute('position'),
      ix = g.index!
    t.diagnostic((g === main ? 'main ' : 'detail ') + ix.count / 3)
    assert.ok(ix.count / 3 <= (g === main ? 2000 : 612 + 3400))
    for (let i = 0; i < v.count; i++) {
      const x = v.getX(i),
        z = v.getZ(i)
      assert.ok(lawn(x, z) && !streets.inBuilding(x, z))
      assert.ok(!decks.some((p) => nearPolygon(x, z, p, 0.06)))
    }
    const tri = new Triangle()
    for (let i = 0; i < ix.count; i += 3) {
      tri.a.fromBufferAttribute(v, ix.getX(i))
      tri.b.fromBufferAttribute(v, ix.getX(i + 1))
      tri.c.fromBufferAttribute(v, ix.getX(i + 2))
      assert.ok(tri.getArea() > 1e-7)
    }
  }
})

test('each stone apron and walk follows the grade and leaves the centre lawn uncovered', () => {
  function check(u: number, d: number, path: boolean) {
    const { x, y, z } = at(u, d)
    assert.equal(paved(x, z), path)
    const hits = new Raycaster(new Vector3(x, y + 0.12, z), new Vector3(0, -1, 0), 0, 0.12).intersectObject(mesh)
    assert.equal(hits.length > 0, path)
    for (const hit of hits) assert.ok(Math.abs(hit.point.y - y - 0.045) < 0.01)
  }
  for (const [u, d] of [
    [-11, 2],
    [-4.66, 1.7],
    [-2.07, 4],
    [-1.8, 10],
    [-2.9, 16],
    [4.1, 1.6],
    [10.66, -2],
    [10.55, 16.22],
    [23, 3],
    [23.41, 11.93],
  ])
    check(u, d, true)
  check(3.18, 7.24, false)
})

function top(u: number, d: number) {
  const { x, y, z } = at(u, d)
  const hit = new Raycaster(new Vector3(x, y + 2, z), new Vector3(0, -1, 0), 0, 2).intersectObject(mesh)[0]
  return hit ? hit.point.y - y : 0
}

test('the pool divider has sloping shoulders, tapered ends and cut leaves beyond each end', () => {
  const crown = top(14.34, 13.5)
  assert.ok(crown > 0.72 && crown < 1.05)
  for (const u of [14.06, 14.62]) {
    assert.ok(top(u, 13.5) > 0.5 && top(u, 13.5) < crown - 0.08)
    assert.equal(top(u, 11.7), 0)
    assert.equal(top(u, 15.5), 0)
  }
  const pos = detail.getAttribute('position'),
    uv = detail.getAttribute('uv')
  for (const d of [11.68, 15.61]) {
    const end = at(14.34, d)
    let leaves = 0
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) - end.x,
        z = pos.getZ(i) - end.z
      const outward = (d < 13 ? -1 : 1) * (z * Math.cos(0.283) - x * Math.sin(0.283))
      if (
        Math.hypot(x, z) < 0.48 &&
        outward > 0.06 &&
        uv.getX(i) > 0.12 &&
        uv.getX(i) < 0.88 &&
        pos.getY(i) > end.y + 0.5
      )
        leaves++
    }
    assert.ok(leaves >= 4)
  }
})

test('the centre landing has a raised border and the lawn seats sit below the tabletop', () => {
  const floor = top(10.2, 16.4)
  assert.ok(Math.abs(floor - 0.045) < 0.005)
  for (const u of [9.18, 12.59]) assert.ok(Math.abs(top(u, 16) - floor - 0.022) < 0.005)
  assert.ok(Math.abs(top(21.26, 12.6) - 0.75) < 0.02)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    const cushion = top(21.26 - Math.sin(a), 12.6 + Math.cos(a))
    assert.ok(cushion > 0.4 && cushion < 0.5)
  }
  for (const d of [9.91, 10.81]) assert.ok(Math.abs(top(5.18, d) - 0.35) < 0.02)
  assert.ok(top(4.36, 10.81) > top(4.36, 9.91) + 0.08)
})

test('the walk, garden entrances and paths to both ladders stay clear', () => {
  const fixed: Solid[] = []
  layout(fixed)
  pools(streets, fixed)
  const world = new Collision(streets)
  const local = [...fixed, ...plantings(streets).solids].filter((p) => Math.hypot(p.x + 625, p.z - 1108) < 45)
  for (const p of patioSolids) {
    assert.ok(local.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > p.r + q.r + 0.35))
  }
  world.add([...patioSolids, ...local])
  function clear(u: number, d: number, a: number, b: number) {
    const n = Math.ceil(Math.hypot(a - u, b - d) * 10)
    for (let i = 0; i <= n; i++) {
      const { x, z } = at(u + ((a - u) * i) / n, d + ((b - d) * i) / n)
      assert.ok(!world.test(x, z, 0.31), 'passage blocked at ' + [x, z])
    }
  }
  clear(-13.91, 1.89, 12.98, 1.89)
  clear(-2.1, 1.89, -1.77, 10)
  clear(-1.77, 10, -2.92, 17.29)
  clear(-11, 2, -11, 7.24)
  clear(13.23, 1.89, 13.23, 14.71)
  clear(13.23, 10.16, 15.45, 10.16)
  clear(15.45, 10.16, 15.45, 2.15)
  clear(22.91, -4, 23.04, 8.5)
  clear(23.04, 8.5, 23.78, 14)
  for (const [u, d] of [
    [-5.5, 8],
    [14.34, 5],
    [5.17, 10],
    [21.26, 12.6],
  ]) {
    const { x, z } = at(u, d)
    assert.ok(world.test(x, z, 0.31))
  }
})
