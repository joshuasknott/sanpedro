import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Texture, Vector3 } from 'three'
import { layout } from '../src/estates/layout.ts'
import type { Solid } from '../src/heritage/site.ts'
import { distance } from '../src/math.ts'
import { createParking } from '../src/playa/parking.ts'
import { bayDepth, parkingClearance, playaCars, playaLot, rows } from '../src/playa/parkingSite.ts'
import { bounds, models } from '../src/traffic/vehicles.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const worn = new Texture()
const { root, solids, update } = createParking({ streets, textures: { worn } } as Assets)
const meshes = root.children.filter((m): m is Mesh => m instanceof Mesh)
const surface = meshes.find((m) => !Array.isArray(m.material) && 'map' in m.material && m.material.map === worn)!

test('the Calle 12 parking kerb borders a continuous lawn without a dividing wall', () => {
  const solids: Solid[] = []
  layout(solids)
  for (let i = 0; i <= 40; i++) {
    const point = { x: -1223.2 + i * 0.8, z: 1709.9 - i * 0.784 }
    assert.ok(
      solids.every((s) => distance(s, point) > s.r + 0.38),
      `blocked at ${point.x},${point.z}`,
    )
  }
})

test('Playa marks only the five mapped parking lots, leaving their approaches open', () => {
  assert.equal(streets.data.parking.filter(playaLot).length, 5)
  assert.equal(
    rows.reduce((n, r) => n + r.count, 0),
    50,
  )
  const walls: Solid[] = []
  layout(walls)
  for (const w of walls) assert.ok(!parkingClearance(w.x, w.z, w.r))
  assert.equal(solids.length, 0)
  const hit = { kind: 0 }
  for (const row of rows) {
    for (let i = 0; i < row.count; i++) {
      const u = (i + 0.5) * row.pitch
      const { x, z } = row.at(u, 2)
      streets.index!.sample(x, z, hit)
      assert.equal(hit.kind, 6)
      const aisle = row.at(u, bayDepth + 1.15)
      assert.ok(!parkingClearance(aisle.x, aisle.z, 0.5))
    }
  }
  // Public Calle 10 pavement, the works site and a seafront footpath.
  for (const [x, z] of [
    [-1334, 1742],
    [-1356, 1761],
    [-1211, 1857],
  ])
    assert.ok(!parkingClearance(x, z, 2))
})

test('every occupied stall fits a traffic model with all four wheels on mapped hardstanding', () => {
  const vehicles: Solid[] = []
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  const hit = { kind: 0 }
  assert.equal(playaCars.length, 11)
  for (const car of playaCars) {
    const { x, z, dx, dz } = car.pose
    assert.ok(Math.abs(Math.hypot(dx, dz) - 1) < 1e-6)
    const { w, l, axle } = models[car.kind]
    const discs: Solid[] = []
    bounds(discs, 0, car)
    for (const a of discs) for (const b of vehicles) assert.ok(distance(a, b) > a.r + b.r + 0.5)
    vehicles.push(...discs)
    for (const end of [-1, 1])
      for (const side of [-1, 1]) {
        assert.ok(parkingClearance(x + end * l * dx - side * w * dz, z + end * l * dz + side * w * dx))
        const a = x + end * axle * dx - side * (w - 0.12) * dz,
          b = z + end * axle * dz + side * (w - 0.12) * dx
        const floor = streets.index!.sample(a, b, hit)
        assert.equal(hit.kind, 6)
        ray.ray.origin.set(a, floor + 1, b)
        const [p] = ray.intersectObject(surface)
        assert.ok(p && p.distance > 0.98 && p.distance < 1)
      }
  }
})

test('the parking finish follows terrain within its reservation and drops detail at distance', () => {
  assert.equal(meshes.length, 2)
  assert.ok(meshes.reduce((n, m) => n + m.geometry.index!.count / 3, 0) < 4000)
  const hit = { kind: 0 }
  for (const mesh of meshes) {
    const p = mesh.geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i)
      const h = p.getY(i) - streets.index!.sample(x, z, hit)
      assert.ok(hit.kind === 6 || hit.kind === 0)
      assert.ok(parkingClearance(x, z, 0.001) && !streets.inBuilding(x, z))
      assert.ok(h > -0.05 && h < 0.14)
    }
  }
  update(-1296, 1790, 0, 300, false, 80)
  assert.ok(root.visible && meshes.every((m) => m.visible))
  update(-1010, 1762, 0, 300, false, 80)
  assert.ok(root.visible && surface.visible && meshes.some((m) => !m.visible))
  update(0, 0, 0, 300, false, 80)
  assert.ok(!root.visible)
})
