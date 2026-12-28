import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Triangle, Vector3 } from 'three'
import { border } from '../src/azahar/border.ts'
import { court } from '../src/azahar/floor.ts'
import { lights } from '../src/azahar/garden-lights.ts'
import { angle, east, gardenPlot, south, world } from '../src/azahar/site.ts'
import { Site, type Solid } from '../src/heritage/site.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const solids: Solid[] = []
const site = new Site(loadStreets(), solids, 'border', east, south, 54, angle)
const sprays = new Batch()
border(site, sprays)
const blades = site.fine.build()
const feathers = sprays.build()

test('the outer bed uses only the existing near batches and feather swatch', () => {
  assert.equal(site.main.count, 0)
  assert.equal(site.near.children.length, 0)
  assert.deepEqual(solids, [])
  assert.ok((blades.index!.count + feathers.index!.count) / 3 < 1100)
  const { uv } = feathers.attributes
  assert.ok(uv.count > 0)
  for (let i = 0; i < uv.count; i++) {
    assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 0.5)
    assert.ok(uv.getY(i) >= 0.5 && uv.getY(i) <= 1)
  }
})

test('folds stay upright and the whole blade stays off the setts, including across bends', () => {
  function check(x: number, z: number) {
    const k = court.findIndex(([u]) => u >= x)
    const [a, b] = court[k - 1],
      [c, d] = court[k]
    const edge = b + ((d - b) * (x - a)) / (c - a)
    assert.ok(z < edge - 0.12, 'paving edge at ' + [x, z])
    const p = world(x, z - 0.2)
    assert.ok(gardenPlot(p.x, p.z))
  }
  const triangle = new Triangle(),
    n = new Vector3(),
    v = new Vector3()
  const corners = [triangle.a, triangle.b, triangle.c]
  for (const mesh of [blades, feathers]) {
    const { position, normal } = mesh.attributes
    const ids = mesh.index!.array
    for (let i = 0; i < ids.length; i += 3) {
      corners.forEach((p, j) => p.fromBufferAttribute(position, ids[i + j]))
      assert.ok(triangle.getArea() > 1e-6)
      triangle.getNormal(n)
      for (const [j, p] of corners.entries()) {
        assert.ok(n.dot(v.fromBufferAttribute(normal, ids[i + j])) > 0)
        const q = corners[(j + 1) % 3]
        assert.ok(p.distanceTo(q) < 1.25)
        check(p.x, p.z)
        // The margin is linear between rows. Also check where an edge
        // crosses a row, since a straight chord can cut a curved corner.
        for (const [x] of court)
          if ((p.x - x) * (q.x - x) < 0) check(x, p.z + ((q.z - p.z) * (x - p.x)) / (q.x - p.x))
        if (p.y - site.ground(p.x, p.z) < 0.3)
          for (const [x, z] of lights) assert.ok(Math.hypot(p.x - x, p.z - z) > 0.18)
      }
    }
  }
})

test('broad leaves overlap at eye height opposite the bridge, thinning towards the garage', () => {
  const mesh = new Mesh(blades, new MeshBasicMaterial({ side: DoubleSide }))
  const ray = new Raycaster()
  let bend = 0,
    west = 0,
    overlap = 0
  for (let i = 0; i < 130; i++) {
    const x = -19 + i * 0.1
    ray.set(new Vector3(x, site.ground(x, -9.5) + 1.6, -6), new Vector3(0, 0, -1))
    const hits = ray.intersectObject(mesh)
    if (!hits.length) continue
    if (x > -11) bend++
    else west++
    if (hits.at(-1)!.distance - hits[0].distance > 0.025) overlap++
  }
  assert.ok(bend >= 16 && west >= 8 && bend / 5 > west / 8)
  assert.ok(overlap >= 2)
  mesh.material.dispose()
})
