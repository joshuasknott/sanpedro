import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Triangle, Vector3 } from 'three'
import { layout, type Solid } from '../src/estates/layout.ts'
import { Collision } from '../src/game/collision.ts'
import { centroid, inside, mix } from '../src/math.ts'
import { norte } from '../src/recent/norte.ts'
import works from '../src/recent/obras.json' with { type: 'json' }
import { northPlot } from '../src/recent/sites.ts'
import { urbanLayout } from '../src/urban/layout.ts'
import { at, walls } from '../src/villas/plan.ts'
import { Batch } from '../src/world/batch.ts'
import { addressRooms } from '../src/world/windows.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const solids: Solid[] = [],
  existing: Solid[] = []
const m = { shell: new Batch(), glass: new Batch(), fine: new Batch() }
norte(m, streets, solids)
const shell = new Mesh(m.shell.build()),
  glass = new Mesh(m.glass.build()),
  fine = new Mesh(m.fine.build())
const plan = works[1],
  lower = walls(plan.p, 4),
  upper = walls(plan.upper!, 4),
  pool = walls(plan.pool!, 4)
const base = Math.max(...lower.map((s) => streets.surface(s.x, s.z))) + 0.045
const collision = new Collision(streets)
layout(existing)
collision.add(existing)
collision.add(urbanLayout(streets).solids)
collision.add(solids)
function down(x: number, z: number) {
  return new Raycaster(new Vector3(x, 45, z), new Vector3(0, -1, 0)).intersectObjects([shell, fine])[0].point.y
}
test('the inset storey retains the surveyed breaks, three ridges and both recessed wells', () => {
  const b = streets.data.buildings.find((b) => b[2] === plan.p[0] && b[3] === plan.p[1])
  assert.ok(b && b[0] === 2)
  assert.deepEqual(b.slice(2), plan.p)
  for (const [sides, outline, area] of [
    [lower, northPlot, 480.82],
    [upper, plan.p, 356.27],
  ] as const) {
    let sum = 0
    assert.equal(sides.length, 20)
    for (const [i, s] of sides.entries()) {
      const t = sides[(i + 1) % sides.length]
      assert.ok(inside(s.x, s.z, outline))
      sum += s.z * t.x - s.x * t.z
    }
    assert.ok(Math.abs(sum / 2 - area) < 0.01)
  }
  for (const [u, d, rise] of [
    [4.1, -4.04, 1.09],
    [14.3, 1.13, 1.22],
    [24.92, -3.51, 1.1],
    [10.36, -0.88, -0.66],
    [18.8, -0.88, -0.66],
    [0.15, -2, 0.255],
  ]) {
    const [x, , z] = at(upper[0], u, 0, d)
    assert.ok(Math.abs(down(x, z) - base - 5.9 - rise) < 0.001)
  }
  const [x, , z] = at(lower[0], 2.4, 0, -1.45)
  assert.ok(!inside(x, z, plan.upper!) && Math.abs(down(x, z) - base - 3.01) < 0.001)
})

test('glazed openings sit behind both reveals and the two treads meet the west return', () => {
  addressRooms(glass.geometry)
  for (const [s, u, y] of [
    [lower[0], 6.82, 1.61],
    [upper[0], 1.69, 4.62],
  ] as const) {
    const ray = new Raycaster(new Vector3(...at(s, u, base + y, 1)), new Vector3(s.uz, 0, -s.ux))
    const first = ray.intersectObjects([shell, fine, glass])[0]
    assert.ok(first.object === glass && Math.abs(first.distance - 1.366) < 0.001)
  }
  const door = lower[19]
  for (const i of [0, 1]) {
    const [x, , z] = at(door, door.w / 2, 0, 0.165 + 0.342 * i)
    assert.ok(collision.test(x, z, 0.31))
    assert.ok(Math.abs(down(x, z) - base - 0.008 + i * 0.15) < 0.001)
  }
})

test('the dry basin clears the sloping ground and blocks movement along its full rim', () => {
  const center = centroid(plan.pool!)
  assert.ok(!streets.data.pools.some((p) => inside(center.x, center.z, p)))
  const bed = down(center.x, center.z)
  for (const s of pool) {
    const [x, , z] = at(s, s.w / 2, 0, -0.12)
    assert.ok(Math.abs(down(x, z) - bed - 0.84) < 0.001)
    for (let i = 0; i <= 60; i++) {
      const [a, , b] = at(s, (s.w * i) / 60, 0, 0)
      assert.ok(collision.test(a, b, 0.31))
      assert.ok(streets.surface(a, b) + 0.035 < bed)
    }
  }
})

test('the estate wall and lamp leave a continuous paved walk and an open drive to the steps', () => {
  const road = walls([-946.53, 1029.46, -925.56, 1054.99], 4)[0]
  const hit = { kind: 0 }
  for (let i = 0; i <= 250; i++) {
    const [x, , z] = at(road, (road.w * i) / 250, 0, 0.68)
    streets.index!.sample(x, z, hit)
    assert.equal(hit.kind, 5)
    assert.ok(!collision.test(x, z, 0.31))
  }
  const yaw = -Math.atan2(road.uz, road.ux)
  for (let i = -10; i <= 100; i++) {
    const [x, , z] = at(road, 3.61, 0, -i / 10)
    assert.ok(collision.clear({ x, z, yaw }))
    if (i >= -3) {
      const gap = down(x, z) - streets.surface(x, z)
      assert.ok(gap > 0.008 && gap < 0.035)
    }
  }
  for (const u of [1.29, 5.93])
    for (const d of [0, 1, 2.32]) {
      const [x, , z] = at(road, u, 0, -d)
      assert.ok(collision.test(x, z, 0.31))
    }
  const [a, , b] = at(road, 3.61, 0, -10)
  const [c, , d] = at(lower[19], lower[19].w / 2, 0, 1.35)
  for (let i = 0; i <= 50; i++) assert.ok(!collision.test(mix(a, c, i / 50), mix(b, d, i / 50), 0.31))
})

test('the three batches stay off the public surfaces and within the local detail budget', () => {
  assert.ok(shell.geometry.index!.count / 3 < 3900)
  assert.ok((glass.geometry.index!.count + fine.geometry.index!.count) / 3 < 2450)
  assert.ok(solids.length < 540)
  for (const { x, z, r } of solids) {
    assert.ok(inside(x, z, northPlot) && !inside(x, z, plan.p))
    const nearest = streets.nearest(x, z)
    if (nearest) assert.ok(nearest.edge - r > 1.6)
  }
  const limit = Math.max(...lower.map((s) => streets.height(s.x, s.z))) + 0.92 + 3.35 * plan.floors
  const hit = { kind: 0 }
  for (const mesh of [shell, glass, fine]) {
    const p = mesh.geometry.attributes.position,
      idx = mesh.geometry.index!
    for (let i = 0; i < p.count; i++) {
      streets.index!.sample(p.getX(i), p.getZ(i), hit)
      assert.equal(hit.kind, 0)
      assert.ok(p.getY(i) < limit)
    }
    const v = (i: number) => new Vector3().fromBufferAttribute(p, idx.getX(i))
    for (let i = 0; i < idx.count; i += 3) assert.ok(new Triangle(v(i), v(i + 1), v(i + 2)).getArea() > 0.0001)
  }
})
