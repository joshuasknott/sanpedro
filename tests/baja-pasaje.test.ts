import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Texture, Vector3 } from 'three'
import { Collision } from '../src/game/collision.ts'
import { clamp, heading } from '../src/math.ts'
import { createPasaje } from '../src/pasaje/index.ts'
import { calle3, courtCars, frontage, pitch, pockets } from '../src/pasaje/parkingSite.ts'
import { publicLane } from '../src/pasaje/sites.ts'
import { parking } from '../src/traffic/parking.ts'
import { models } from '../src/traffic/vehicles.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const worn = new Texture()
const { root, solids, update } = createPasaje({ streets, textures: { worn, lawn: new Texture() } } as Assets)
const parked = parking(streets)
const collision = new Collision(streets)
collision.add(solids)
collision.add(parked.solids)
const [passage, courts] = root.children

test('Calle 3 parked cars use the traffic fleet and all four tyres sit on the inset', () => {
  const strip = courts.children.find((m): m is Mesh => m instanceof Mesh && m.material.map === worn)!
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  assert.equal(courtCars.length, 12)
  for (const car of courtCars) {
    const { x, z, dx, dz } = car.pose
    const { l, w, axle } = models[car.kind]
    assert.ok(parked.cars.at(x, z).includes(car))
    assert.ok(parked.solids.some((p) => p.x === x && p.z === z))
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        for (const [along, across] of [
          [axle, w - 0.12],
          [l, w],
        ]) {
          const px = x + i * along * dx - j * across * dz,
            pz = z + i * along * dz + j * across * dx
          assert.ok(!streets.inBuilding(px, pz) && streets.nearest(px, pz)!.edge > 1.75)
          ray.ray.origin.set(px, streets.surface(px, pz) + 1, pz)
          const [hit] = ray.intersectObject(strip)
          assert.ok(
            hit && hit.distance > 0.975 && hit.distance < 1,
            'paving must clear the ground without covering tyre sidewalls',
          )
        }
      }
  }
  let free = 0
  for (const { start, count } of pockets)
    for (let i = 0; i < count; i++) {
      const p = frontage(start + (i + 0.5) * pitch, 7.76)
      if (collision.clear({ ...p, yaw: heading(calle3.uz, -calle3.ux) })) free++
    }
  assert.equal(free, 9)
})

test('both traffic lanes and walks continue to the elbow and the signed baths entrance', () => {
  const walk = (x: number, z: number) => assert.equal(collision.test(x, z, 0.46), undefined)
  for (let u = 3; u < 85; u += 0.25) {
    for (const side of [-1, 1]) {
      const car = { ...frontage(u, side * 1.56), yaw: heading(calle3.ux * side, calle3.uz * side) }
      assert.ok(collision.clear(car))
    }
    if (u < 9 || u > 73) continue
    // Go round the existing lamp columns at the breaks between bays.
    const beyond = clamp(1.96 - Math.min(Math.abs(u - 19.25), Math.abs(u - 48.25)))
    for (const v of [-4.58, 4.55 + beyond * 0.72, 11.18]) {
      const p = frontage(u, v)
      walk(p.x, p.z)
    }
  }
  for (let j = 1; j < publicLane.length; j++) {
    const a = publicLane[j - 1],
      b = publicLane[j]
    for (let i = 0; i <= 100; i++) walk(a.x + ((b.x - a.x) * i) / 100, a.z + ((b.z - a.z) * i) / 100)
  }
})

test('court walls are solid and cull separately from the baths passage in two batches', () => {
  const p = frontage(2, 15.41)
  assert.ok(collision.test(p.x, p.z, 0.31))
  const meshes = courts.children.filter((m): m is Mesh => m instanceof Mesh)
  assert.equal(meshes.length, 2)
  assert.ok(meshes.reduce((n, m) => n + m.geometry.index!.count / 3, 0) < 4500)
  update(-466, 1198, 0, 32, false, 25)
  assert.ok(root.visible && courts.visible && !passage.visible)
  update(-470, 1321, 0, 32, false, 25)
  assert.ok(root.visible && passage.visible && !courts.visible)
  update(0, 0, 0, 200, false, 25)
  assert.ok(!root.visible)
})
