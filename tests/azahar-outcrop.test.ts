import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Triangle } from 'three'
import { deck, mainPool } from '../src/azahar/basins.ts'
import { gardenFloor, gardenWater } from '../src/azahar/floor.ts'
import { garden } from '../src/azahar/garden.ts'
import { packLeafUV } from '../src/azahar/leaves.ts'
import { apron, outcrop } from '../src/azahar/outcrop.ts'
import { angle, east, level, south, world } from '../src/azahar/site.ts'
import { terrace } from '../src/azahar/terrace.ts'
import { Collision } from '../src/game/collision.ts'
import { Site, type Solid } from '../src/heritage/site.ts'
import { edges, heading, inside, mix } from '../src/math.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const rocks: Solid[] = []
const site = new Site(streets, rocks, 'rocks', east, south, 54, angle)
const y = level - site.root.position.y
outcrop(site, y)
const main = site.main.build(),
  fine = site.fine.build()
const body = new Collision(streets)
body.add(rocks)

test('the planted rocks fit the shared paint batches and leave the basin open', (t) => {
  const permanent = main.index!.count / 3,
    near = fine.index!.count / 3
  t.diagnostic('main ' + permanent + ', near ' + near)
  assert.ok(permanent + near <= 950 && near > 0 && near <= 60)
  assert.equal(site.lime.count + site.stone.count + site.veil.count + site.panels.count, 0)
  let high = 0,
    leaves = 0
  for (const g of [main, fine]) {
    const { position: p, uv } = g.attributes,
      ix = g.index!
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        h = p.getY(i) - y
      assert.ok(x > -29.3 && x < -25.5 && z > 22 && z < 27.15)
      assert.ok(h >= -0.04 && h < 1.8 && inside(x, z, deck))
      if (g === fine) assert.ok(h < 0.1)
      if (uv.getY(i) > 1) leaves = Math.max(leaves, h)
      else high = Math.max(high, h)
      if (h > 0.045) {
        const a = world(x, z)
        assert.ok(body.test(a.x, a.z, 0.31), 'unprotected projection at ' + [x, z])
      }
    }
    // Check across the facets too. A long chord between two dry
    // vertices can cut through the curved waterline.
    const tri = new Triangle()
    for (let i = 0; i < ix.count; i += 3) {
      tri.a.fromBufferAttribute(p, ix.getX(i))
      tri.b.fromBufferAttribute(p, ix.getX(i + 1))
      tri.c.fromBufferAttribute(p, ix.getX(i + 2))
      assert.ok(tri.getArea() > 1e-7)
      for (const [a, b] of [
        [tri.a, tri.b],
        [tri.b, tri.c],
        [tri.c, tri.a],
      ]) {
        const n = Math.ceil(a.distanceTo(b) / 0.02)
        for (let j = 0; j < n; j++) {
          const x = mix(a.x, b.x, j / n),
            z = mix(a.z, b.z, j / n)
          assert.ok(!inside(x, z, mainPool), 'rock or leaf over water at ' + [x, z])
        }
      }
    }
  }
  assert.ok(high > 0.5 && high < 0.8 && leaves > high + 0.5)
})

test('the shallow apron follows the photographed extent of the rock garden', () => {
  const outline = [...apron.map(([x, z]) => [x, z]), ...apron.map(([, , x, z]) => [x, z]).reverse()]
  let area = 0
  for (const [i, [x, z]] of outline.entries()) {
    const [u, v] = outline[(i + 1) % outline.length]
    area += (x * v - z * u) * 0.5
  }
  assert.ok(area > 6.2 && area < 6.8)
  assert.ok(inside(-28, 25.51, outline.flat()))
})

test('each cut face selects limestone or a blade without blending the two UV codes', () => {
  const geometry = main.clone()
  packLeafUV(new Mesh(geometry))
  const { uv } = geometry.attributes,
    index = geometry.index!
  assert.ok(uv.normalized && uv.array instanceof Uint8Array)
  const marker = (i: number) => (uv.getY(i) > 0 ? 'blade' : uv.getX(i) === 1 ? 'rock' : 'plain')
  let rocks = 0,
    blades = 0
  for (let i = 0; i < index.count; i += 3) {
    const kind = marker(index.getX(i))
    assert.equal(marker(index.getX(i + 1)), kind)
    assert.equal(marker(index.getX(i + 2)), kind)
    if (kind === 'rock') rocks++
    if (kind === 'blade') blades++
  }
  assert.ok(rocks >= 420 && blades >= 190)
  assert.equal(rocks + blades, index.count / 3)
  geometry.dispose()
})

test('the full outer deck walk and the car exit beside the bend remain clear', () => {
  const obstacles: Solid[] = []
  const yard = new Site(streets, obstacles, 'pool', east, south, 54, angle)
  terrace(yard, y, new Batch())
  garden(streets, [], obstacles)
  const collision = new Collision(streets)
  collision.add([...rocks, ...obstacles])
  edges(
    [-29, 19, -29, 24, -26.94, 26.84, -25.45, 27.61, -24, 27.6, -20, 26.9],
    (u, v, a, b) => {
      const n = Math.ceil(Math.hypot(a - u, b - v) / 0.05)
      for (let j = 0; j <= n; j++) {
        const { x, z } = world(mix(u, a, j / n), mix(v, b, j / n))
        assert.equal(gardenFloor(x, z, streets)?.sound, 'bridge')
        assert.ok(!body.test(x, z, 0.6) && !collision.test(x, z, 0.35))
      }
    },
    false,
  )
  const car = world(-28.6, 24.3)
  const ahead = world(-28.1, 24.3 + Math.sin(Math.PI / 3))
  const yaw = heading(ahead.x - car.x, ahead.z - car.z)
  assert.ok(collision.clear({ ...car, yaw }))
  const dx = 1.7 * Math.cos(yaw),
    dz = -1.7 * Math.sin(yaw)
  assert.ok(gardenWater(car.x - dx, car.z - dz))
  assert.ok(!collision.test(car.x - dx, car.z - dz, 0.35))
  assert.ok(!collision.test(car.x + dx, car.z + dz, 0.35))
})
