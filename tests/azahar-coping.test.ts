import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { house } from '../src/azahar/house.ts'
import { porch } from '../src/azahar/roofs.ts'
import { inside } from '../src/math.ts'
import { angle, east, south, occupiedOutline, world } from '../src/azahar/site.ts'
import { Site, type Solid } from '../src/heritage/site.ts'
import { Batch, colorMaterial } from '../src/world/batch.ts'
import { town } from './fixture.ts'

const solids: Solid[] = []
const site = new Site(town([]), solids, 'portico', east, south, 54, angle)
const glass = new Batch()
house(site, 0, glass)
const material = colorMaterial()
const lime = new Mesh(site.lime.build(), material)
const trim = new Mesh(site.fine.build(), material)
const stone = new Mesh(site.stone.build(), material)

test('the entrance bearer covers the full pier head and returns to timber on both sides', () => {
  const up = new Vector3(0, 1, 0)
  for (const side of [-1, 1]) {
    for (const d of [0.9, 2.1, 3.8]) {
      for (const u of [1.45, 1.66, 1.86]) {
        const ray = new Raycaster(new Vector3(...porch(side * u, 1.65, d)), up)
        const hit = ray.intersectObjects([lime, stone])[0]
        assert.ok(hit.object === lime && Math.abs(hit.point.y - 4.247) < 0.001)
      }
      const ray = new Raycaster(new Vector3(...porch(side * 1.02, 1.65, d)), up)
      assert.equal(ray.intersectObjects([lime, stone])[0].object, stone)
    }
  }
})

test('coping overhangs the render with no change in parapet level or gap in the corner below', () => {
  const down = new Vector3(0, -1, 0)
  for (const [x, z, top] of [
    [-33.39, 8, 4.58],
    [-31, 10.965, 4.5],
    [-0.045, 18, 4.14],
  ]) {
    const ray = new Raycaster(new Vector3(x, 6, z), down)
    assert.ok(Math.abs(ray.intersectObject(lime)[0].point.y - top) < 0.001)
  }
  for (const x of [-33.14, -33.115, -33.09]) {
    const ray = new Raycaster(new Vector3(x, 4.1, 12), new Vector3(0, 0, -1))
    assert.ok(Math.abs(ray.intersectObject(lime)[0].point.z - 10.95) < 0.001)
  }
  // Look up under the projecting entrance window sill from the flower bed.
  const ray = new Raycaster(new Vector3(-4.12, 0.09, -0.025), new Vector3(0, 1, 0))
  assert.ok(Math.abs(ray.intersectObject(trim)[0].point.y - 0.196) < 0.001)
})

test('the palm return and its walk boundary coincide across both angled faces', () => {
  const p = occupiedOutline([0, 0, -1456.3, 992.25])
  for (const [x, z] of [
    [-7.935, -0.365],
    // Test the exposed face before it meets the back post.
    [-8.445, -0.5475],
  ]) {
    const ray = new Raycaster(new Vector3(x, 1.65, -2), new Vector3(0, 0, 1))
    const face = ray.intersectObject(lime)[0]
    assert.ok(Math.abs(face.point.z - z) < 0.001)
    for (const d of [-0.02, 0.02]) {
      const pt = world(x, z + d)
      assert.equal(inside(pt.x, pt.z, p), d > 0)
    }
  }
  const cap = new Raycaster(new Vector3(-8.25, 5, -0.35), new Vector3(0, -1, 0))
  assert.ok(Math.abs(cap.intersectObject(lime)[0].point.y - 3.55) < 0.001)
})

test('the house stays within the near and permanent geometry allowances', () => {
  const triangles = (mesh: Mesh) => mesh.geometry.index!.count / 3
  assert.ok(triangles(lime) + triangles(stone) + site.main.count <= 4133 + 150)
  assert.ok(triangles(trim) <= 698 + 550)
  assert.equal(solids.length, 9)
  assert.equal(site.panels.count, 80)
  // Sixteen existing east panels and five above the low west parapet.
  assert.equal(glass.count, (16 + 5) * 2)
})
