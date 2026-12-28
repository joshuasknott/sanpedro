import assert from 'node:assert/strict'
import test from 'node:test'
import { Color, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Triangle, Vector3 } from 'three'
import { Work, finish } from '../src/estates/finishes.ts'
import { layout, type Solid } from '../src/estates/layout.ts'
import { Collision } from '../src/game/collision.ts'
import { inside } from '../src/math.ts'
import { pista, pistaRing, withPista, onPista } from '../src/recent/pista.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const body = new Work(),
  trim = new Work(),
  wire = new Work(),
  solids: Solid[] = []
pista(streets, body, trim, wire, solids, finish)
const main = new Mesh(body.build(), new MeshBasicMaterial({ side: DoubleSide }))
const detail = trim.build(),
  threads = wire.build()
function at(u: number, d: number) {
  const x = -1004.4 + Math.cos(0.045) * u + Math.sin(0.045) * d
  const z = 1495.32 - Math.sin(0.045) * u + Math.cos(0.045) * d
  return { x, z, y: streets.surface(x, z) }
}

test('blue doubles court fits the aerial corners without occupying a mapped pitch or approach', () => {
  for (const [x, z] of [
    [-1014.35, 1477.48],
    [-996.09, 1476.66],
    [-994.45, 1513.16],
    [-1012.71, 1513.98],
  ]) {
    assert.ok(pistaRing.some((v, i) => i % 2 === 0 && Math.hypot(v - x, pistaRing[i + 1] - z) < 0.01))
  }
  const { pitches, buildings, pools, parking } = streets.data
  assert.deepEqual(
    [...pitches, ...pools, ...parking].filter((p) => inside(-1004.4, 1495.32, p)),
    [pistaRing],
  )
  assert.ok(withPista(structuredClone(pitches), buildings).includes(pistaRing))
  assert.deepEqual(withPista(pitches, buildings), pitches)
  assert.deepEqual(withPista([], []), [])
  for (const [a, b] of [
    [0, 0],
    [9, 18],
    [-9, -18],
    [-9.4, 0],
    [0, 18.5],
  ]) {
    const { x, z } = at(a, b)
    assert.equal(onPista(x, z), inside(x, z, pistaRing))
  }
  for (const { x, z, r } of solids) {
    assert.ok(!streets.inBuilding(x, z))
    assert.ok((streets.nearest(x, z)?.edge ?? Infinity) > r + 2)
  }
})

test('the paint shares the draped surface with the blue court and green run-off', () => {
  const down = new Vector3(0, -1, 0)
  function sample(u: number, d: number) {
    const { x, y, z } = at(u, d)
    const hits = new Raycaster(new Vector3(x, y + 0.3, z), down, 0, 0.4).intersectObject(main)
    assert.ok(hits.length > 0, 'hole at ' + [u, d])
    for (const hit of hits) assert.ok(hit.point.y - y > 0.027 && hit.point.y - y < 0.058)
    const color = main.geometry.getAttribute('color')
    return new Color().fromBufferAttribute(color, hits[0].face!.a).getHex()
  }
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const line = 0xf3f2df
      for (const [u, d] of [
        [5.46, 9.5],
        [4.08, 3],
        [2, 6.37],
        [0.01, 4],
        [0.01, 11.73],
        [5, 11.84],
      ])
        assert.equal(sample(side * u, end * d), line)
      for (const [u, d] of [
        [4.7, 6.37],
        [2, 4],
        [0.01, 8],
      ])
        assert.equal(sample(side * u, end * d), 0x568ab0)
      for (const [u, d] of [
        [6.3, 8],
        [0.3, 14.3],
        [8.6, 17.9],
      ])
        assert.equal(sample(side * u, end * d), 0x82965e)
    }
  }
})

test('centre tape sags, and the east entrance reaches both halves around the net', () => {
  const world = new Collision(streets)
  const walls: Solid[] = []
  layout(walls)
  world.add([...solids, ...walls])
  const blocked = (u: number, d: number) => {
    const { x, z } = at(u, d)
    return Boolean(world.test(x, z, 0.31))
  }
  for (let i = -64; i <= 64; i++) assert.ok(blocked(i / 10, 0))
  for (let i = 71; i <= 140; i++) for (const d of [-0.48, 0, 0.48]) assert.ok(!blocked(i / 10, d))
  for (const side of [-1, 1]) {
    for (let i = -170; i <= 170; i++) {
      assert.ok(!blocked(side * 7.4, i / 10))
      if (Math.abs(i) > 11) assert.ok(blocked(side * 9.14, i / 10))
    }
    for (let i = -90; i <= 90; i++) assert.ok(blocked(i / 10, side * 18.27))
  }
  const tape = (u: number) => {
    const { x, z, y } = at(u, 0)
    const ray = new Raycaster(
      new Vector3(x + Math.sin(0.045), y, z + Math.cos(0.045)),
      new Vector3(-Math.sin(0.045), 0, -Math.cos(0.045)),
      0,
      1.1,
    )
    function hit(h: number) {
      ray.ray.origin.y = y + 0.042 + h
      return ray.intersectObject(main).length > 0
    }
    const h = 0.914 + 0.156 * (u / 6.4) ** 2
    assert.ok(hit(h - 0.02) && !hit(h + 0.02))
  }
  for (const u of [-6.19, 0.03, 6.19]) tape(u)
})

test('court, trim and wire have finite faces within the local triangle budgets', (t) => {
  assert.equal(threads.index!.count / 3, 176)
  assert.ok((threads.index!.count + main.geometry.index!.count) / 3 < 1600)
  for (const g of [main.geometry, detail, threads]) {
    const count = g.index!.count / 3
    t.diagnostic((g === detail ? 'trim ' : g === threads ? 'wire ' : 'main ') + count)
    assert.ok(count > 0 && count < (g === detail ? 1100 : 1600))
    const pos = g.getAttribute('position')
    const tri = new Triangle()
    for (let i = 0; i < g.index!.count; i += 3) {
      tri.a.fromBufferAttribute(pos, g.index!.getX(i))
      tri.b.fromBufferAttribute(pos, g.index!.getX(i + 1))
      tri.c.fromBufferAttribute(pos, g.index!.getX(i + 2))
      assert.ok(tri.getArea() > 1e-8)
    }
  }
})
