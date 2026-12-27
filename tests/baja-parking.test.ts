import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Texture } from 'three'
import { Collision } from '../src/game/collision.ts'
import { fixedDt, neutral, Vehicle } from '../src/game/physics.ts'
import { heading } from '../src/math.ts'
import { createParking } from '../src/parque/parking.ts'
import {
  aisle,
  alongX,
  alongZ,
  gate,
  parkingBays,
  parkingClearance,
  parkingPoint,
} from '../src/parque/parkingSite.ts'
import { bounds, type Disc } from '../src/traffic/vehicles.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const stone = new Texture()
const { root, solids, update } = createParking({ streets, textures: { stone } } as Assets)
const collision = new Collision(streets)
collision.add(solids)

test('Guadalmina parking leaves the 6 m aisle open with all 22 bays occupied', () => {
  const cars: Disc[] = []
  assert.equal(parkingBays.length, 22)
  for (const pose of parkingBays) {
    assert.ok(parkingClearance(pose.x, pose.z))
    assert.ok(Math.abs(Math.hypot(pose.dx, pose.dz) - 1) < 1e-6)
    assert.ok(collision.clear({ ...pose, yaw: heading(pose.dx, pose.dz) }))
    bounds(cars, cars.length, { pose, kind: 1, paint: 0, taxi: false })
  }
  const full = new Collision(streets)
  full.add([...cars, ...solids])
  const input = { ...neutral(), gas: 0.35 }
  for (const side of [-1, 1]) {
    const car = new Vehicle(full)
    const v = aisle + side * 1.48
    const start = parkingPoint(-25 * side, v)
    car.place({ ...start, yaw: heading(side * alongX, side * alongZ) })
    let last = streets.surface(car.x, car.z)
    for (let i = 0; i < 1200 && car.distance < 50; i++) {
      car.step(fixedDt, input)
      assert.equal(car.impact, 0)
      assert.ok(!car.offroad && parkingClearance(car.x, car.z))
      const y = streets.surface(car.x, car.z)
      assert.ok(Math.abs(last - y) < 0.035, 'unbroken asphalt across both street connections')
      last = y
    }
    const exit = parkingPoint(25 * side, v)
    assert.ok(Math.hypot(car.x - exit.x, car.z - exit.z) < 0.3)
  }
  for (let v = 4; v <= 26; v += 0.25) {
    const { x, z } = parkingPoint(gate, v)
    assert.equal(full.test(x, z, 0.63), undefined)
  }
})

test('the new park fence blocks the verges but preserves the gate and both street connections', () => {
  for (const s of [-1, 1]) {
    for (let i = 1.4; i < 17; i += 0.1) {
      const { x, z } = parkingPoint(gate + s * i, 23.55)
      assert.ok(collision.test(x, z, 0.15))
    }
  }
  for (const { x, z, r } of solids) assert.ok(parkingClearance(x, z, r))
  for (const [u, v] of [
    [0, 0],
    [0, 27],
    [0, 40],
    [22, 7],
  ]) {
    const { x, z } = parkingPoint(u, v)
    assert.ok(!parkingClearance(x, z))
  }
  const p = parkingPoint(0, 24.4)
  assert.ok(parkingClearance(p.x, p.z, 1))
  assert.ok(!parkingClearance(-1426, 876, 2))
  assert.ok(!parkingClearance(-1367, 773, 2))
})

test('permeable bays follow the terrain with upward faces and distance-cull the fine ironwork', () => {
  const meshes = root.children.filter((child): child is Mesh => child instanceof Mesh)
  assert.equal(meshes.length, 4)
  assert.ok(meshes.reduce((sum, m) => sum + m.geometry.index!.count / 3, 0) < 6500)
  const grid = meshes.find(
    (m) => !Array.isArray(m.material) && 'map' in m.material && m.material.map && m.material.map !== stone,
  )!
  const position = grid.geometry.attributes.position
  const index = grid.geometry.index!
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i),
      b = index.getX(i + 1),
      c = index.getX(i + 2)
    const x = (k: number) => position.getX(k),
      z = (k: number) => position.getZ(k)
    assert.ok((z(b) - z(a)) * (x(c) - x(a)) > (x(b) - x(a)) * (z(c) - z(a)))
    const cx = (x(a) + x(b) + x(c)) / 3,
      cz = (z(a) + z(b) + z(c)) / 3
    const lift = (position.getY(a) + position.getY(b) + position.getY(c)) / 3 - streets.surface(cx, cz)
    assert.ok(
      lift > 0.002 && lift < 0.055,
      'grid intersects or floats over the ground at ' + cx + ', ' + cz + ' by ' + lift,
    )
  }
  update(-1412, 852, 0, 260, false, 75)
  assert.ok(root.visible && meshes.every((m) => m.visible))
  update(-1260, 852, 0, 260, false, 75)
  assert.ok(root.visible && meshes.filter((m) => m.visible).length === 3)
  update(0, 0, 0, 260, false, 75)
  assert.ok(!root.visible)
})
