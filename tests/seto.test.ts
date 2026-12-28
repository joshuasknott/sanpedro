import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Triangle, Vector3 } from 'three'
import { layout, type Solid } from '../src/estates/layout.ts'
import { Collision } from '../src/game/collision.ts'
import { centroid, inside, mix } from '../src/math.ts'
import plan from '../src/recent/seto.json' with { type: 'json' }
import { seto } from '../src/recent/seto.ts'
import { at, walls } from '../src/villas/plan.ts'
import { Batch } from '../src/world/batch.ts'
import { addressRooms } from '../src/world/windows.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets(),
  solids: Solid[] = []
const m = { shell: new Batch(), glass: new Batch(), fine: new Batch() }
seto(m, streets, solids)
const shell = new Mesh(m.shell.build()),
  glass = new Mesh(m.glass.build()),
  fine = new Mesh(m.fine.build())
const house = walls(plan.p, 4),
  basin = walls(plan.pool, 4),
  site = walls(plan.plot, 4)
const street = site[1]
const collision = new Collision(streets)
const existing: Solid[] = []
layout(existing)
collision.add(existing)
collision.add(solids)
const base = Math.max(...house.map((s) => streets.surface(s.x, s.z))) + 0.05
function down(x: number, z: number) {
  return new Raycaster(new Vector3(x, 44, z), new Vector3(0, -1, 0)).intersectObjects([shell, fine])[0].point.y
}

test('the notched roof and dry basin have separate clockwise outlines and levels', () => {
  for (const [ring, area] of [
    [plan.p, 201.53],
    [plan.pool, 57.48],
  ] as const) {
    const sides = walls(ring, 4)
    let sum = 0
    for (const [i, s] of sides.entries()) {
      const t = sides[(i + 1) % sides.length]
      assert.equal(s.id, 2 * i)
      assert.ok(inside(s.x, s.z, plan.plot))
      sum += s.z * t.x - s.x * t.z
    }
    assert.ok(Math.abs(sum / 2 - area) < 0.01)
  }
  const b = streets.data.buildings.find((b) => b[2] === plan.p[0] && b[3] === plan.p[1])
  assert.ok(b && b[0] === plan.floors)
  assert.deepEqual(b.slice(2), plan.p)
  const center = centroid(plan.pool)
  assert.ok(!streets.data.pools.some((p) => inside(center.x, center.z, p)))
  const bed = down(center.x, center.z)
  for (const s of basin) {
    const [x, , z] = at(s, s.w / 2, 0, -0.12)
    assert.ok(Math.abs(down(x, z) - bed - 0.78) < 0.001)
    for (let i = 0; i <= 40; i++) {
      const [a, , b] = at(s, (s.w * i) / 40, 0, 0)
      assert.ok(collision.test(a, b, 0.31))
      assert.ok(streets.surface(a, b) + 0.035 < bed)
    }
  }
  const [x, , z] = at(house[0], 7, 0, -4)
  assert.ok(Math.abs(down(x, z) - base - 6.41) < 0.001)
  const [a, , c] = at(house[2], 1.98, 0, 2.17)
  assert.ok(!inside(a, c, plan.p) && down(a, c) < base)
})

test('recessed sliders face the basin and the loading door opens onto five steps', () => {
  addressRooms(glass.geometry)
  const s = house[0]
  for (const h of [1.64, 4.74]) {
    const r = new Raycaster(new Vector3(...at(s, 1.74, base + h, 1)), new Vector3(s.uz, 0, -s.ux))
    const hit = r.intersectObjects([shell, glass, fine])[0]
    assert.ok(hit.object === glass && Math.abs(hit.distance - 1.558) < 0.001)
  }
  for (let i = 0; i < 5; i++) {
    const [x, , z] = at(house[2], 1.98, 0, 0.17 + 0.343 * i)
    assert.ok(collision.test(x, z, 0.31))
    assert.ok(Math.abs(down(x, z) - base - 0.008 + i * 0.159) < 0.001)
  }
})

test('the frontage keeps the footway continuous and leaves a drive through the retracted gate', () => {
  for (const s of site) {
    for (let i = 0; i <= 180; i++) {
      const u = (i * s.w) / 180
      if (s === street && u > 15.58 && u < 19.37) continue
      const [x, , z] = at(s, u, 0, 0)
      assert.ok(collision.test(x, z, 0.31))
    }
  }
  const hit = { kind: 0 }
  for (const s of site.slice(0, 2)) {
    for (let i = 0; i <= 140; i++) {
      const [x, , z] = at(s, (i * s.w) / 140, 0, 1.18)
      streets.index!.sample(x, z, hit)
      assert.equal(hit.kind, 5)
      assert.ok(!collision.test(x, z, 0.31))
    }
  }
  const yaw = -Math.atan2(street.uz - 0.57 * street.ux, street.ux + 0.57 * street.uz)
  for (let i = -10; i <= 70; i++) {
    const d = i / 10
    const [x, , z] = at(street, 17.47 - 0.57 * d, 0, -d)
    assert.ok(!collision.touch({ x, z, yaw }))
    if (d >= -0.4) {
      const rise = down(x, z) - streets.surface(x, z)
      assert.ok(rise > 0.008 && rise < 0.036)
    }
  }
  // Turn past the southern wing and stop one stride before the treads.
  for (let i = 0; i <= 100; i++) {
    const [x, , z] = at(street, mix(13.48, 5, i / 100), 0, -mix(7, 9.29, i / 100))
    assert.ok(!collision.test(x, z, 0.31))
  }
})

test('the site stays on private soil with bounded batches, collision and roof height', () => {
  assert.ok(shell.geometry.index!.count / 3 < 3000)
  assert.ok((glass.geometry.index!.count + fine.geometry.index!.count) / 3 < 1800)
  assert.ok(solids.length < 300)
  for (const { x, z, r } of solids) assert.ok(streets.nearest(x, z)!.edge - r > 1.8)
  const limit = Math.max(...house.map((s) => streets.height(s.x, s.z))) + 0.92 + 3.35 * plan.floors
  const hit = { kind: 0 }
  for (const mesh of [shell, glass, fine]) {
    const { position: p } = mesh.geometry.attributes,
      idx = mesh.geometry.index!
    for (let i = 0; i < p.count; i++) {
      streets.index!.sample(p.getX(i), p.getZ(i), hit)
      assert.equal(hit.kind, 0)
      assert.ok(p.getY(i) < limit)
    }
    const v = (i: number) => new Vector3().fromBufferAttribute(p, idx.getX(i))
    for (let i = 0; i < idx.count; i += 3) {
      const tri = new Triangle(v(i), v(i + 1), v(i + 2))
      assert.ok(tri.getArea() > 0.0001)
    }
  }
})
