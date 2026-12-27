import assert from 'node:assert/strict'
import test from 'node:test'
import { DataTexture, Mesh, Raycaster, Texture, Vector3 } from 'three'
import { clamp } from '../src/math.ts'
import { createPatio } from '../src/patio/index.ts'
import { calle5, calle7, hut, padel, patioClearance } from '../src/patio/sites.ts'
import { residents } from '../src/patio/parking.ts'
import { parking } from '../src/traffic/parking.ts'
import { models } from '../src/traffic/vehicles.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const stone = new Texture()
const { root, solids, update } = createPatio({ streets, textures: { stone } } as Assets)
const gap = (x: number, z: number) => Math.min(...solids.map((p) => Math.hypot(x - p.x, z - p.z) - p.r))

test('Guadalmina courts reserve the private drives, leaving a garden between the turning heads', () => {
  for (const [x, z] of [
    [-1293, 907],
    [-1283.5, 896],
    [-1271.5, 885],
    [-1307, 923],
    [-1317, 935],
  ]) {
    assert.ok(patioClearance(x, z, 0))
    assert.ok(gap(x, z) < 0.25)
  }
  assert.ok(!patioClearance(-1315, 890, 2))
  assert.ok(!patioClearance(-1303, 911, 0))
  for (const entrance of [calle5, calle7]) {
    const [x, z, a, b] = entrance[0]
    assert.ok(gap((x + a) / 2, (z + b) / 2) > 1.5)
    const [u, v, c, d] = entrance[1]
    for (let i = 0; i <= 20; i++) assert.ok(gap(u + ((c - u) * i) / 20, v + ((d - v) * i) / 20) < 0)
  }
  for (const p of solids) assert.ok((streets.nearest(p.x, p.z)?.edge ?? Infinity) - p.r > 1.76)
})

test('the pool house follows lot 458 and stays clear of its pool surround', () => {
  assert.ok(patioClearance(-1302.9, 894, 0))
  assert.ok(gap(-1302.9, 894) < 0)
  for (let i = 0; i < hut.length; i += 2) {
    assert.ok(gap(hut[i], hut[i + 1]) < 0.12)
  }
  // The pool's southeast edge is the closest part of the Catastro
  // waterline to the hut. Keep roof and collision outside a 1.92 m deck.
  function distance(x: number, z: number) {
    const dx = x + 1313.053,
      dz = z - 899.339
    const u = clamp((dx * 8.189 - dz * 9.263) / (8.189 ** 2 + 9.263 ** 2))
    return Math.hypot(dx - u * 8.189, dz + u * 9.263)
  }
  for (const { x, z, r } of solids) assert.ok(distance(x, z) - r > 1.92)
  for (const mesh of root.children) {
    if (!(mesh instanceof Mesh)) continue
    const pos = mesh.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i)
      assert.ok(distance(x, z) > 1.92)
    }
  }
  const floor = streets.surface(-1302.9, 894)
  const ray = new Raycaster(new Vector3(-1302.9, floor + 5, 894), new Vector3(0, -1, 0))
  const [roof] = ray.intersectObject(root)
  assert.ok(roof && roof.point.y - floor > 2.6 && roof.point.y - floor < 3)
})

test('padel fence and net are solid with an opening on either side of the net post', () => {
  for (let i = 0; i < padel.length; i += 2) assert.ok(gap(padel[i], padel[i + 1]) < 0)
  assert.ok(patioClearance(-1339, 942, 0))
  assert.ok(gap(-1339.01, 942.36) < 0)
  const x = (padel[0] + padel[2]) / 2,
    z = (padel[1] + padel[3]) / 2
  for (const side of [-1, 1]) assert.ok(gap(x + side * 0.47, z + side * 0.39) > 0.3)
})

test('patio batches stay within budget, cull by distance and follow the mapped ground', () => {
  const meshes = root.children.filter((child): child is Mesh => child instanceof Mesh)
  assert.ok(meshes.length <= 3)
  assert.ok(meshes.reduce((n, m) => n + m.geometry.index!.count / 3, 0) < 7500)
  const lane = meshes.find((m) => !Array.isArray(m.material) && 'map' in m.material && m.material.map === stone)!
  const positions = lane.geometry.attributes.position
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      z = positions.getZ(i)
    const lift = positions.getY(i) - streets.surface(x, z)
    assert.ok(lift > 0.02 && lift < 0.08)
    assert.ok(!streets.inBuilding(x, z))
    assert.ok((streets.nearest(x, z)?.edge ?? Infinity) > 1.76)
  }
  const index = lane.geometry.index!
  for (let j = 0; j < index.count; j += 3) {
    const a = index.getX(j),
      b = index.getX(j + 1),
      c = index.getX(j + 2)
    const dx = (i: number) => positions.getX(i) - positions.getX(a)
    const dz = (i: number) => positions.getZ(i) - positions.getZ(a)
    assert.ok(dz(b) * dx(c) - dx(b) * dz(c) > 0, 'paving folded over at a splayed corner')
  }
  update(-1315, 912, 0, 300, false, 80)
  assert.ok(root.visible && meshes.every((m) => m.visible))
  update(-1100, 912, 0, 300, false, 80)
  assert.ok(root.visible && meshes.some((m) => !m.visible))
  update(0, 0, 0, 300, false, 80)
  assert.ok(!root.visible)
})

test('four resident cars use traffic collision and sit on the shaded court paving', () => {
  const { cars, solids: parked } = parking(streets)
  assert.equal(residents.length, 4)
  const lane = root.children.find((m): m is Mesh => m instanceof Mesh && m.material.map === stone)!
  const mask = lane.material.aoMap
  assert.ok(mask instanceof DataTexture && mask.channel === 1 && mask.generateMipmaps)
  const { data, width, height } = mask.image
  assert.ok(data instanceof Uint8Array && data.length === width * height && data.length < 640 * 1024)
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  for (const car of residents) {
    const { x, z, dx, dz } = car.pose
    const { l, w } = models[car.kind]
    assert.ok(cars.at(x, z).includes(car))
    assert.ok(parked.some((p) => p.x === x && p.z === z))
    for (const u of [-l, 0, l])
      for (const d of [-w, 0, w]) {
        const a = x + u * dx - d * dz,
          b = z + u * dz + d * dx
        assert.ok(gap(a, b) > 0.5 && !streets.inBuilding(a, b))
        ray.ray.origin.set(a, streets.surface(a, b) + 1, b)
        const [hit] = ray.intersectObject(lane)
        assert.ok(hit?.uv1 && Math.abs(hit.distance - 0.958) < 0.04, 'wheel and bumper footprint is on the court')
        if (!u && !d) {
          const pixel = Math.floor(hit.uv1.y * height) * width + Math.floor(hit.uv1.x * width)
          assert.ok(data[pixel] < 100, 'contact shade under parked body')
        }
      }
  }
  for (const rows of [calle5, calle7]) {
    // Leave a pedestrian route through the centre from each gate, even
    // where the turning head opens out past the parked vehicles.
    for (const [x, z, a, b] of rows.slice(2)) {
      const u = (x + a) / 2,
        v = (z + b) / 2
      assert.ok(gap(u, v) > 0.6)
      assert.ok(parked.every((p) => Math.hypot(p.x - u, p.z - v) - p.r > 0.6))
    }
  }
})
