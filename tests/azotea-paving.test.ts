import assert from 'node:assert/strict'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { type BufferGeometry, type Mesh, type MeshLambertMaterial, Raycaster, Texture, Vector3 } from 'three'
import { enclosureAccess } from '../src/azotea/enclosures.ts'
import { isAzotea } from '../src/azotea/index.ts'
import { createAzoteaPaving, inAzoteaPaving } from '../src/azotea/paving.ts'
import { houses } from '../src/azotea/plan.ts'
import { at } from '../src/villas/plan.ts'
import type { Assets } from '../src/world/assets.ts'
import { data, loadStreets } from './fixture.ts'

const streets = loadStreets()
const ground = new Int16Array(gunzipSync(data('surface.bin')).buffer)
const stone = new Texture()
const { root, solids, update } = createAzoteaPaving({ streets, ground, textures: { stone } } as Assets)
const mesh = root.children[0] as Mesh<BufferGeometry, MeshLambertMaterial>
const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
function onGrade(x: number, z: number, y: number) {
  const gap = y - streets.surface(x, z)
  const atBend = [8, 9].some((i) => {
    const p = enclosureAccess[i].door
    return Math.hypot(x - p.x, z - p.z) < 1.52
  })
  return gap >= 0.00599 && gap <= (atBend ? 0.01201 : 0.00601)
}
function paved(x: number, z: number) {
  ray.ray.origin.set(x, 60, z)
  const y = ray.intersectObject(mesh)[0]?.point.y
  assert.ok(inAzoteaPaving(x, z) && !streets.inBuilding(x, z) && onGrade(x, z, y), x + ', ' + z)
  return y
}

test('splayed aprons meet every gate and stop at the actual back edge of the walk', () => {
  const hit = { kind: 0 }
  for (const { x, z, ux, uz, width } of enclosureAccess) {
    for (const u of [-width / 2 + 0.05, 0, width / 2 - 0.05]) {
      for (let k = 0; k < 70; k++) {
        const a = x + ux * u + uz * k * 0.05,
          b = z + uz * u - ux * k * 0.05
        streets.index!.sample(a, b, hit)
        if (hit.kind === 0) {
          paved(a, b)
          continue
        }
        assert.equal(hit.kind, 5)
        assert.ok(k > 12)
        ray.ray.origin.set(a + 0.1 * uz, 60, b - 0.1 * ux)
        assert.equal(ray.intersectObject(mesh).length, 0)
        break
      }
      assert.equal(hit.kind, 5)
    }
  }
})

test('a continuous 1.4 m strip turns from each forecourt to the actual door sill', () => {
  const row = houses(streets.data.buildings.find(isAzotea)!.slice(2), streets)
  assert.equal(row.length, 13)
  assert.equal(enclosureAccess.length, 13)
  const turn = [
    [-1394, 886, -1389.35, 890.35, 2],
    [-1389.25, 875.6, -1383, 885.5, 2.5],
    [-1383, 869.45, -1377.3, 876.75, 2.6],
    [-1375.75, 862.55, -1370.8, 870.5, 2.9],
    [-1371.15, 857.65, -1365.05, 863.9, 3.35],
    [-1365.55, 849.95, -1358.4, 857.05, 2.5],
    [-1360.15, 838.25, -1353.15, 847.75, 2.5],
    [-1356.55, 828.35, -1348, 839.1, 2.7],
    [-1354.25, 818.15, -1343.65, 831.95, 3.5],
    [-1331.5, 813.85, -1335.3, 826.2, 4.6],
    [-1321.15, 819.4, -1324.1, 829.75, 3.3],
    [-1307.65, 826.55, -1311.2, 836, 3.2],
    [-1294.8, 833.25, -1298.65, 840, 3],
  ]
  for (const { i, street, door, base } of row) {
    const [a, b, c, d, run] = turn[i]
    const g = enclosureAccess[i]
    const [x, , z] = at(street, door, 0, run)
    const [xx, , zz] = at(street, door, 0, 0.03)
    const route = [
      [g.x, g.z],
      [a, b],
      [c, d],
      [x, z],
      [xx, zz],
    ]
    for (let j = 1; j < route.length; j++) {
      const [l, m] = route[j - 1],
        dx = route[j][0] - l,
        dz = route[j][1] - m
      const len = Math.hypot(dx, dz)
      for (let k = 0; k <= 10; k++)
        for (const u of [-0.7, 0, 0.7]) {
          const y = paved(l + (dx * k) / 10 - (dz * u) / len, m + (dz * k) / 10 + (dx * u) / len)
          if (j === 4 && k === 10) assert.ok(base - y > 0.025 && base - y < 0.08)
        }
    }
  }
})

test('one bounded batch stays on soil, outside buildings and on grade across cell seams', () => {
  assert.equal(root.children.length, 1)
  assert.equal(mesh.material.map, stone)
  assert.deepEqual(solids, [])
  update(-1394, 886, 0, 40, false, 90)
  assert.ok(root.visible)
  update(0, 0, 0, 240, false, 90)
  assert.ok(!root.visible)
  const p = mesh.geometry.attributes.position,
    index = mesh.geometry.index!
  assert.ok(index.count / 3 < 950)
  const hit = { kind: 0 }
  let area = 0
  for (let k = 0; k < index.count; k += 3) {
    const a = index.getX(k),
      b = index.getX(k + 1),
      c = index.getX(k + 2)
    const x = (p.getX(a) + p.getX(b) + p.getX(c)) / 3,
      z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3
    const y = (p.getY(a) + p.getY(b) + p.getY(c)) / 3
    const d = (p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a)) - (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a))
    assert.ok(d > 0)
    area += d / 2
    streets.index!.sample(x, z, hit)
    assert.ok(onGrade(x, z, y))
    assert.equal(hit.kind, 0)
    assert.ok(inAzoteaPaving(x, z) && !streets.inBuilding(x, z))
  }
  assert.ok(area > 1230 && area < 1280)
})

test('the exclusion margin protects the slab edge without clearing the adjacent bed', () => {
  for (const { street, door } of houses(streets.data.buildings.find(isAzotea)!.slice(2), streets)) {
    for (const side of [-1, 1]) {
      const [x, , z] = at(street, door + side, 0, 0.72)
      assert.ok(!inAzoteaPaving(x, z, 0.12))
      assert.ok(inAzoteaPaving(x, z, 0.2))
    }
  }
})
