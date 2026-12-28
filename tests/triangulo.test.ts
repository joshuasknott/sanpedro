import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Triangle, Vector3 } from 'three'
import { centroid, inside } from '../src/math.ts'
import plan from '../src/recent/triangulo.json' with { type: 'json' }
import { triangulo } from '../src/recent/triangulo.ts'
import { at, walls, type Side } from '../src/villas/plan.ts'
import { nearPolygon } from '../src/trees/siting.ts'
import { Batch } from '../src/world/batch.ts'
import { addressRooms } from '../src/world/windows.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const m = { shell: new Batch(), glass: new Batch(), fine: new Batch() }
triangulo(m, streets)
const shell = new Mesh(m.shell.build()),
  glass = new Mesh(m.glass.build()),
  fine = new Mesh(m.fine.build())
const lower = walls(plan.p, 4),
  upper = walls(plan.upper, 4)
const high = Math.max(...lower.map((s) => streets.height(s.x, s.z)))
const base = high + 0.215

test('the two storeys share a convex footprint clear of the neighbouring block and pool', () => {
  assert.equal(plan.floors, 2)
  for (const [ring, area] of [
    [plan.p, 150.49],
    [plan.upper, 87.9],
    [plan.pergola, 53.29],
    [plan.pool, 41.72],
    [plan.lantern, 21.44],
  ] as const) {
    let sum = 0
    const sides = walls(ring, 4)
    for (const [i, s] of sides.entries()) {
      const t = sides[(i + 1) % sides.length]
      assert.equal(s.id, 2 * i)
      assert.ok(s.ux * t.uz - s.uz * t.ux < 0)
      sum += s.z * t.x - s.x * t.z
      if (ring === plan.upper) assert.ok(inside(s.x, s.z, plan.p))
      if (ring === plan.lantern) assert.ok(inside(s.x, s.z, plan.upper))
    }
    assert.ok(Math.abs(sum / 2 - area) < 0.01)
  }
  const neighbour = streets.data.buildings.find((b) => b[2] === -1621.85 && b[3] === 1091.9)
  assert.ok(neighbour)
  for (const s of [...lower, ...walls(plan.pergola, 4)]) {
    assert.ok(!nearPolygon(s.x, s.z, neighbour.slice(2), 5))
    assert.ok(!nearPolygon(s.x, s.z, plan.pool, 2))
  }
})

test('bounded, upward-facing roofs and non-degenerate world-space batches', () => {
  addressRooms(glass.geometry)
  const seen = new Set<string>()
  for (const mesh of [shell, glass, fine]) {
    const { position: p, normal } = mesh.geometry.attributes
    const idx = mesh.geometry.index!
    const v = (i: number) => new Vector3().fromBufferAttribute(p, idx.getX(i))
    for (let i = 0; i < idx.count; i += 3) {
      const tri = new Triangle(v(i), v(i + 1), v(i + 2))
      assert.ok(tri.getArea() > 0.0001)
      const key = [tri.a, tri.b, tri.c]
        .map((a) => a.toArray().join())
        .sort()
        .join('/')
      assert.ok(!seen.has(key), key)
      seen.add(key)
      assert.ok(tri.getNormal(new Vector3()).dot(new Vector3().fromBufferAttribute(normal, idx.getX(i))) > 0.99)
    }
    mesh.geometry.computeBoundingBox()
    assert.ok(mesh.geometry.boundingBox!.max.y < high + 0.92 + 3.35 * plan.floors)
  }
  assert.ok(shell.geometry.index!.count / 3 < 3000)
  assert.ok((glass.geometry.index!.count + fine.geometry.index!.count) / 3 < 3500)
  assert.equal(glass.geometry.attributes.position.count, 25 * 4)
  for (const [p, height] of [
    [plan.lantern, 7.238],
    [[-1618, 1062], 6.25],
    [[-1617, 1074], 3.17],
    [[-1621.1, 1072.7], 3.196],
  ] as const) {
    const { x, z } = centroid([...p])
    const hit = new Raycaster(new Vector3(x, base + 9, z), new Vector3(0, -1, 0)).intersectObjects([shell, fine])[0]
    assert.ok(hit && Math.abs(hit.point.y - base - height) < 0.001, [x, z, hit?.point.y].join())
  }
})

function towards(s: Side, u: number, y: number) {
  const start = new Vector3(...at(s, u, y, 1))
  return new Raycaster(start, new Vector3(s.uz, 0, -s.ux), 0, 2).intersectObjects([glass, shell, fine])[0]
}

test('glazing sits inside the reveals on every elevation, with a recessed northeast entrance', () => {
  for (const [i, u] of [
    [0, 1.63],
    [1, 2.2],
    [2, 2.44],
    [3, 1.34],
    [4, lower[4].w / 2 - 1],
    [5, 2.86],
  ]) {
    const hit = towards(lower[i], u, base + 1.7)
    assert.equal(hit?.object === glass, true, 'lower face ' + i)
    assert.ok(hit.distance > 1.15)
  }
  for (const [i, u] of [
    [1, 4.22],
    [3, 4.59],
    [4, 3.33],
    [5, 5.59],
  ]) {
    const hit = towards(upper[i], u, base + 4.82)
    assert.equal(hit?.object === glass, true, 'upper face ' + i)
    assert.ok(hit.distance > 1.15)
  }
  const door = lower[4]
  const entrance = towards(door, door.w / 2, base + 1.2)
  assert.ok(entrance.object !== glass && entrance.distance > 1.34 && entrance.distance < 1.45)
  for (const s of lower)
    for (const f of [0.06, 0.5, 0.94]) {
      const [x, , z] = at(s, s.w * f, 0, 0)
      assert.ok(towards(s, s.w * f, streets.surface(x, z) - 0.025))
    }
})

test('all seventeen pergola beams leave open slots and a clear walk below', () => {
  const s = lower[1]
  for (let i = 0; i < 33; i++) {
    const u = 0.174 + ((s.w - 0.348) * i) / 32
    const [x, , z] = at(s, u, 0, 2.28)
    assert.ok(inside(x, z, plan.pergola) && !inside(x, z, plan.p))
    const ray = new Raycaster(new Vector3(x, streets.surface(x, z), z), new Vector3(0, 1, 0))
    const hit = ray.intersectObjects([shell, fine])[0]
    if (i % 2) assert.ok(!hit)
    else assert.ok(hit && hit.distance > 2.7)
  }
})
