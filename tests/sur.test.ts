import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Triangle, Vector3 } from 'three'
import { layout, type Solid } from '../src/estates/layout.ts'
import { edges, inside, mix } from '../src/math.ts'
import works from '../src/recent/obras.json' with { type: 'json' }
import { grua } from '../src/recent/grua.ts'
import { southPlot } from '../src/recent/sites.ts'
import { southSlabY, sur } from '../src/recent/sur.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const m = { shell: new Batch(), glass: new Batch(), fine: new Batch() },
  solids: Solid[] = []
sur(m, streets, solids)
const shell = new Mesh(m.shell.build()),
  fine = new Mesh(m.fine.build())
const y = southSlabY(streets)
const { p, gate } = works[0]
function down(x: number, z: number) {
  const hits = new Raycaster(new Vector3(x, 18, z), new Vector3(0, -1, 0)).intersectObjects([shell, fine])
  assert.ok(hits.length, `no surface at ${x},${z}`)
  return hits[0].point.y
}
function onDeck(u: number, v: number): [number, number] {
  return [-904.9 + u * 0.7986 + v * 0.60186, 1132.1 - u * 0.60186 + v * 0.7986]
}

test('the single pour matches the map footprint and supports the unobstructed crane base', () => {
  const map = streets.data.buildings.find((b) => b[2] === p[0] && b[3] === p[1])
  assert.deepEqual(map?.slice(2), p)
  assert.equal(map?.[0], 1)
  const g = shell.geometry,
    idx = g.index!
  let area = 0
  const v = (i: number) => new Vector3().fromBufferAttribute(g.attributes.position, idx.getX(i))
  for (let i = 0; i < idx.count; i += 3) {
    const t = new Triangle(v(i), v(i + 1), v(i + 2))
    if (![t.a, t.b, t.c].every((q) => Math.abs(q.y - y) < 0.001)) continue
    assert.ok(t.getNormal(new Vector3()).y > 0.99)
    const centre = t.getMidpoint(new Vector3())
    assert.ok(inside(centre.x, centre.z, p))
    area += t.getArea()
  }
  assert.ok(Math.abs(area - 753.84) < 0.02)
  for (let i = -4; i <= 4; i++)
    for (let j = -4; j <= 4; j++) {
      const point = onDeck(i * 0.6, j * 0.6)
      assert.ok(streets.inBuilding(...point))
      assert.ok(Math.abs(down(...point) - y) < 0.001)
    }
})

test('the crane bears on the mapped pour and the jib clears the street and staging area', () => {
  const crane = { shell: new Batch(), glass: new Batch(), fine: new Batch() }
  grua(crane, streets)
  assert.ok(crane.shell.count < 1600 && crane.fine.count < 700)
  assert.equal(crane.glass.count, 0)
  let lowest = Infinity,
    highest = -Infinity
  for (const batch of [crane.shell, crane.fine]) {
    const g = batch.build()
    const pos = g.attributes.position,
      idx = g.index!
    const vertex = (i: number) => new Vector3().fromBufferAttribute(pos, idx.getX(i))
    for (let i = 0; i < idx.count; i += 3) {
      const t = new Triangle(vertex(i), vertex(i + 1), vertex(i + 2))
      assert.ok(t.getArea() > 0.0001)
      for (const v of [t.a, t.b, t.c]) {
        const h = v.y - y
        lowest = Math.min(lowest, h)
        highest = Math.max(highest, h)
        assert.ok(streets.nearest(v.x, v.z)!.edge > 10)
        if (!inside(v.x, v.z, p)) assert.ok(h > 15)
        if (h < 0.02) assert.ok(Math.abs(down(v.x, v.z) - v.y) < 0.01)
      }
    }
  }
  assert.ok(lowest <= 0 && lowest > -0.01)
  assert.ok(highest > 20 && highest < 22)
})

test('the two western pads and six concrete treads sit below the pour', () => {
  for (const v of [4, 14]) {
    const point = onDeck(-28, v)
    assert.ok(!streets.inBuilding(...point))
    assert.ok(Math.abs(down(...point) - (y - 0.96)) < 0.001)
  }
  for (let i = 0; i < 6; i++)
    assert.ok(Math.abs(down(...onDeck(-23.5, 7.4 + i * 0.32)) - (y - ((i + 1) * 0.96) / 7)) < 0.001)
  const [x, z] = onDeck(-32, 6)
  assert.ok(solids.some((a) => Math.hypot(a.x - x, a.z - z) < a.r))
})

test('both site batches stay inside the lot and off public walking and driving surfaces', () => {
  assert.equal(m.glass.count, 0)
  assert.ok(shell.geometry.index!.count / 3 < 3000)
  assert.ok(fine.geometry.index!.count / 3 < 1800)
  const hit = { kind: 0 }
  for (const { geometry: g } of [shell, fine]) {
    const idx = g.index!
    for (const attr of Object.values(g.attributes)) assert.ok(attr.array.every(Number.isFinite))
    const vertex = (i: number) => new Vector3().fromBufferAttribute(g.attributes.position, idx.getX(i))
    for (let i = 0; i < idx.count; i += 3) {
      const tri = new Triangle(vertex(i), vertex(i + 1), vertex(i + 2))
      assert.ok(tri.getArea() > 0.0001)
      for (const [a, b] of [
        [tri.a, tri.b],
        [tri.b, tri.c],
        [tri.c, tri.a],
      ]) {
        const n = Math.max(1, Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.38))
        for (let j = 0; j < n; j++) {
          const x = mix(a.x, b.x, j / n),
            z = mix(a.z, b.z, j / n)
          assert.ok(inside(x, z, southPlot))
          streets.index!.sample(x, z, hit)
          assert.equal(hit.kind, 0)
        }
      }
    }
  }
})

test('the closed perimeter joins the existing pier and leaves the Calle 7 walk clear', () => {
  const old: Solid[] = []
  layout(old)
  const pier = old.find((a) => a.x === -877.03 && a.z === 1143.26)
  assert.ok(pier)
  const distance = (x: number, z: number) => Math.min(...solids.map((a) => Math.hypot(a.x - x, a.z - z) - a.r))
  assert.ok(distance(pier.x, pier.z) < 0)
  for (const { x, z, r } of solids) {
    assert.ok(inside(x, z, southPlot) && !inside(x, z, p))
    assert.ok((streets.nearest(x, z)?.edge ?? Infinity) - r > 2)
  }
  edges(
    [-899.58, 1110.96, -877.31, 1143.18, -902.4, 1162.17, -929.18, 1184.45, -951.15, 1149.32],
    (x, z, xx, zz) => {
      for (let j = 0; j <= 160; j++) assert.ok(distance(mix(x, xx, j / 160), mix(z, zz, j / 160)) <= 0)
    },
  )
  assert.equal(streets.nearest(gate[0], gate[1])!.segment.road.name, 'Calle 7')
  assert.ok(distance(gate[0], gate[1]) > 1)
})

test('two level cabins sit beside the approach and a low steel gate closes it behind the pavement', () => {
  const point = (u: number, d: number): [number, number] => [
    gate[0] + 0.56859 * u - 0.82262 * d,
    gate[1] + 0.82262 * u + 0.56859 * d,
  ]
  for (const u of [-8.34, -5.48]) {
    const [x, z] = point(u, 2.5)
    const roof = down(x, z)
    assert.ok(roof > streets.surface(x, z) + 2.75)
    assert.ok(Math.abs(roof - down(...point(u, 7))) < 0.01)
  }
  for (const u of [-2.5, -1.2, 1.2, 2.5]) {
    const [x, z] = point(u, 0)
    const ray = new Raycaster(
      new Vector3(x, streets.surface(x, z) + 0.8, z),
      new Vector3(-0.82262, 0, 0.56859).normalize(),
    )
    const gateHit = ray.intersectObject(shell)[0]
    assert.ok(gateHit.distance > 1.32 && gateHit.distance < 1.48)
    for (let j = 0; j < 10; j++) {
      const [a, b] = point(u, 2 + j)
      const gap = down(a, b) - streets.surface(a, b)
      assert.ok(gap > 0.008 && gap < 0.05)
    }
  }
})
