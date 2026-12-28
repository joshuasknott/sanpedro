import assert from 'node:assert/strict'
import test from 'node:test'
import { Triangle, Vector3 } from 'three'
import { apronRows } from '../src/estates/apron.ts'
import { azulejos, azulejosPath, azulejosRoad } from '../src/estates/azulejos.ts'
import { Work } from '../src/estates/finishes.ts'
import { at, layout, type Solid } from '../src/estates/layout.ts'
import { pools } from '../src/estates/pools.ts'
import { Collision } from '../src/game/collision.ts'
import { edges, inside, mix } from '../src/math.ts'
import { nearPolygon } from '../src/trees/siting.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const fixed: Solid[] = []
const gates = layout(fixed)
  .flatMap((p) => (p.gate && Math.hypot(p.gate.x + 1387, p.gate.z - 1017) < 15 ? [p.gate] : []))
  .sort((a, b) => a.z - b.z)
const pool = pools(streets, fixed).find((p) => Math.hypot(p.x + 1421, p.z - 1045) < 1)!
const world = new Collision(streets)
world.add(fixed)
const pines = [
  { x: -1392.627, z: 1012.534, r: 0.48 },
  { x: -1386.095, z: 1020.548, r: 0.53 },
]
world.add(pines)
const [drive] = azulejosRoad
const [walk] = azulejosPath

test('both bends of the warm paving share the gate apron seams and clear the pine islands', () => {
  assert.equal(gates.length, 2)
  for (const [i, g] of gates.entries()) {
    let rows = 0
    apronRows(g, (d, w) => {
      if (rows++ >= 3) return
      const [x, , z] = at(g, i ? w : -w, 0, d)
      assert.ok(drive.some((u, j) => j % 2 === 0 && Math.hypot(u - x, drive[j + 1] - z) < 1e-5))
    })
  }
  for (const { x, z, r } of pines) {
    assert.ok(!nearPolygon(x, z, drive, r + 0.2))
  }
})

test('a car fits between the closed gates with both tyre tracks on paving', () => {
  const aprons = gates.map((g) => {
    const left: number[] = [],
      right: number[] = []
    apronRows(g, (d, w) => {
      const [x, , z] = at(g, -w, 0, d),
        [u, , v] = at(g, w, 0, d)
      left.push(x, z)
      right.push(v, u)
    })
    return [...left, ...right.reverse()]
  })
  // Metres along and behind the street wall from the northern entrance.
  const line = [
    [0, 3.45],
    [4, 3.55],
    [7, 3.85],
    [12, 2.56],
    [13, 2.56],
    [18, 3.85],
    [19, 3.8],
    [23, 2.97],
    [24, 3.1],
    [26.5, 3.72],
    [28.6, 3.8],
  ].map(([u, d]) => at(gates[0], -u, 0, -d))
  for (let i = 1; i < line.length; i++) {
    const [a, , b] = line[i - 1],
      [c, , d] = line[i]
    const yaw = Math.atan2(c - a, d - b)
    for (let j = 0; j <= 50; j++) {
      const x = mix(a, c, j / 50),
        z = mix(b, d, j / 50)
      assert.ok(world.clear({ x, z, yaw }))
      for (const side of [-0.8, 0.8]) {
        assert.ok([drive, ...aprons].some((p) => inside(x + side * Math.cos(yaw), z - side * Math.sin(yaw), p)))
      }
    }
  }
})

test('the cream walk runs to the terrace riser without crossing the deck', () => {
  const deck = pool.ring.flatMap((c) => [c.x + c.nx * pool.width, c.z + c.nz * pool.width])
  for (let i = 0; i < walk.length; i += 2) {
    const x = walk[i],
      z = walk[i + 1]
    if (i === walk.length / 2 - 2 || i === walk.length / 2) assert.ok(nearPolygon(x, z, deck, 1e-5))
    else assert.ok(!inside(x, z, deck))
  }
  for (let i = 1; i <= 161; i++) {
    const x = mix(-1417.6, -1424.329, i / 165),
      z = mix(1024.3, 1039.327, i / 165)
    assert.ok(inside(x, z, walk))
    assert.ok(!world.test(x, z, 0.31))
  }
})

test('single-layer paving follows the sampled ground and covers exactly the two masks', () => {
  const m = new Work()
  azulejos(streets, m, true)
  assert.equal(m.count, 0)
  azulejos(streets, m, false)
  assert.ok(m.count < 1300)
  const geo = m.build()
  let area = 0
  for (let i = 0; i < geo.index!.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((j) =>
      new Vector3().fromBufferAttribute(geo.attributes.position, geo.index!.getX(i + j)),
    )
    const tri = new Triangle(a, b, c)
    assert.ok(tri.getArea() > 1e-5)
    const up = tri.getNormal(new Vector3()).y
    if (Math.abs(up) < 0.001) {
      assert.ok([a, b, c].some((p) => p.y < streets.surface(p.x, p.z)))
      continue
    }
    assert.ok(up > 0.98)
    area += tri.getArea() * up
    const centre = tri.getMidpoint(new Vector3())
    assert.ok(inside(centre.x, centre.z, drive) || inside(centre.x, centre.z, walk))
    for (const p of [a, b, c, centre]) assert.ok(Math.abs(p.y - streets.surface(p.x, p.z) - 0.044) < 0.005)
  }
  let expected = 0
  for (const ring of [drive, walk])
    edges(ring, (x, z, u, v) => {
      expected += (x * v - z * u) / 2
    })
  assert.ok(Math.abs(area - Math.abs(expected)) < 0.005)
})
