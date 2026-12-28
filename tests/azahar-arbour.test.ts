import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Triangle, Vector3 } from 'three'
import { arbour } from '../src/azahar/arbour.ts'
import { deck } from '../src/azahar/basins.ts'
import { garden } from '../src/azahar/garden.ts'
import { angle, east, level, local, south, world } from '../src/azahar/site.ts'
import { terrace } from '../src/azahar/terrace.ts'
import { Collision } from '../src/game/collision.ts'
import { Site, type Solid } from '../src/heritage/site.ts'
import { edges, inside, mix } from '../src/math.ts'
import { geometry } from '../src/trees/geometry.ts'
import type { Planting } from '../src/trees/planting.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const solids: Solid[] = []
const site = new Site(streets, solids, 'west lawn', east, south, 54, angle)
arbour(site)
const [main, fine, contacts] = [site.main, site.fine, site.veil].map((b) => b.build())
const plants: Planting[] = [],
  trees: Solid[] = []
garden(streets, plants, trees)

test('the smaller cantilever has standing clearance above two chairs and the table', (t) => {
  const triangles = [main, fine, contacts].map((g) => g.index!.count / 3)
  t.diagnostic('main, fine, contact ' + triangles.join(', '))
  assert.ok(triangles.reduce((n, a) => n + a, 0) <= 1000)
  for (const g of [main, fine, contacts]) {
    const p = g.attributes.position,
      ix = g.index!,
      tri = new Triangle()
    for (let i = 0; i < ix.count; i += 3) {
      tri.a.fromBufferAttribute(p, ix.getX(i))
      tri.b.fromBufferAttribute(p, ix.getX(i + 1))
      tri.c.fromBufferAttribute(p, ix.getX(i + 2))
      assert.ok(tri.getArea() > 1e-7)
    }
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        h = p.getY(i) - site.ground(x, z)
      assert.ok(!inside(x, z, deck))
      if (z < 14) {
        assert.ok(x < -33.39 && x > -37.3)
        if (x > -36.77) assert.ok(h < 1 || h > 2.08)
      } else assert.ok(h < 0.75 && x < -35.9)
    }
  }
  const mesh = new Mesh(main, new MeshBasicMaterial({ side: DoubleSide }))
  function heights(x: number, z: number) {
    const y = site.ground(x, z)
    return new Raycaster(new Vector3(x, y + 3, z), new Vector3(0, -1, 0))
      .intersectObject(mesh)
      .map((i) => i.point.y - y)
  }
  for (const x of [-35.78, -34.26, -35.02]) {
    const [canvas, furniture] = heights(x, 10.02)
    assert.ok(canvas > 2.25 && canvas < 2.7)
    assert.ok(Math.abs(furniture - (x === -35.02 ? 0.76 : 0.44)) < 0.035)
  }
  for (const x of [-36.55, -35.8, -33.45]) assert.ok(Math.abs(heights(x, 8.05).at(-1)!) < 0.05)
  for (const z of [17.36, 18.31]) {
    assert.ok(Math.abs(heights(-37.24, z)[0] - 0.35) < 0.025)
    assert.ok(heights(-37.91, z - 0.1)[0] > 0.42)
  }
})

test('the lawn, gap by the date palm and walk along the timber remain connected', () => {
  const rest: Solid[] = []
  const pool = new Site(streets, rest, 'pool', east, south, 54, angle)
  terrace(pool, level - pool.root.position.y, new Batch())
  const collision = new Collision(streets)
  collision.add([...solids, ...trees, ...rest])
  for (const [u, v] of [
    [-36.93, 10.34],
    [-35.78, 10.07],
    [-35.02, 10.02],
    [-34.26, 9.96],
    [-37.24, 17.36],
    [-37.3, 18.31],
    [-37.87, 16.56],
  ]) {
    const { x, z } = world(u, v)
    assert.ok(collision.test(x, z, 0.31))
  }
  for (const a of solids) {
    for (const b of [...trees, ...rest]) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > a.r + b.r + 0.35)
  }
  for (const path of [
    [-36.2, 5, -36.2, 8, -37.8, 9, -37.8, 12, -36, 14, -35.3, 19, -35.3, 22],
    [-37.8, 12, -34, 11.9, -33.6, 13.9, -31, 14.6],
    [-34.8, 6, -34.8, 8.7, -36.4, 8.7, -37.8, 9],
  ])
    edges(
      path,
      (a, b, c, d) => {
        const n = Math.ceil(Math.hypot(c - a, d - b) / 0.08)
        for (let j = 0; j <= n; j++) {
          const { x, z } = world(mix(a, c, j / n), mix(b, d, j / n))
          assert.ok(!collision.test(x, z, 0.42), 'blocked at ' + [x, z])
        }
      },
      false,
    )
})
test('western hedge, palms and carob clear the shade and both raised backs', () => {
  const y = level - site.root.position.y
  for (const p of plants) {
    const origin = local(p.x, p.z)
    if (origin.x > -34 || origin.z < 3 || origin.z > 24) continue
    const c = Math.cos(p.yaw + angle) * p.width,
      s = Math.sin(p.yaw + angle) * p.width
    const ground = site.ground(origin.x, origin.z)
    for (const tier of [0, 1] as const) {
      const g = geometry(p.kind, tier),
        v = g.attributes.position,
        shape = g.attributes.treeShape
      for (const end of [-1, 1])
        for (let i = 0; i < v.count; i++) {
          const a = v.getX(i) + (shape ? end * shape.getX(i) : 0),
            b = v.getZ(i) + (shape ? end * shape.getZ(i) : 0)
          const x = origin.x + a * c + b * s,
            z = origin.z + b * c - a * s
          const h = ground + (v.getY(i) + (shape ? end * shape.getY(i) : 0)) * p.height
          if (x > -36.85 && x < -33.4 && z > 8.795 && z < 12.15) assert.ok(h > y + 2.75, p.kind)
          if (x > -37.3 && x < -36.6 && z > 10 && z < 10.68) assert.ok(h > y + 2.93, p.kind)
          if (x > -38.67 && x < -36 && z > 16 && z < 18.94) assert.ok(h > y + 0.88, p.kind)
        }
      g.dispose()
    }
  }
})
