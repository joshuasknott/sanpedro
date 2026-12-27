import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Texture, Vector3 } from 'three'
import { layout, type Solid } from '../src/estates/layout.ts'
import { Collision } from '../src/game/collision.ts'
import { distance } from '../src/math.ts'
import { gardenPlants } from '../src/playa/gardenSite.ts'
import { createLane, laneClearance } from '../src/playa/lane.ts'
import { parkingClearance } from '../src/playa/parkingSite.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const worn = new Texture()
const { root, solids, update } = createLane({ streets, textures: { worn, plaster: new Texture() } } as Assets)
const meshes = root.children.filter((m): m is Mesh => m instanceof Mesh)
const asphalt = meshes.find((m) => !Array.isArray(m.material) && 'map' in m.material && m.material.map === worn)!

test('the driveway follows the surveyed bend and stays flush on the hillside', () => {
  const hit = { kind: 0 }
  const g = asphalt.geometry
  const v = (i: number) => new Vector3().fromBufferAttribute(g.attributes.position, g.index!.getX(i))
  for (let i = 0; i < g.index!.count; i += 3) {
    const a = v(i),
      b = v(i + 1),
      c = v(i + 2)
    for (const { x, y, z } of [a, a.clone().add(b).add(c).divideScalar(3)]) {
      const lift = y - streets.index!.sample(x, z, hit)
      assert.ok(Number.isFinite(lift) && lift > -0.055 && lift < 0.055)
      assert.equal(hit.kind, 0, 'private asphalt must stop behind the paved walk')
      assert.ok(laneClearance(x, z) && !parkingClearance(x, z) && !streets.inBuilding(x, z))
    }
  }
  const ray = new Raycaster(new Vector3(-1303.63, 20, 1700.23), new Vector3(0, -1, 0))
  const [p] = ray.intersectObject(asphalt)
  assert.ok(p && p.point.y > streets.surface(p.point.x, p.point.z))
})

test('stone aprons meet the public walks at grade without projecting asphalt', () => {
  for (const [x, z] of [
    [-1336.89, 1726.48],
    [-1334.72, 1728.87],
    [-1335.26, 1729.41],
    [-1261.19, 1662.51],
    [-1259.22, 1664.75],
    [-1257.7, 1663.54],
  ]) {
    const ray = new Raycaster(new Vector3(x, 20, z), new Vector3(0, -1, 0))
    const [hit] = ray.intersectObjects(meshes)
    assert.ok(hit && hit.object !== asphalt)
    const rise = hit.point.y - streets.surface(x, z)
    assert.ok(rise > 0 && rise < 0.025 && laneClearance(x, z))
  }
})

test('two closed gates clear the street walks, neighbouring wall and private parking', () => {
  const physics = new Collision(streets)
  physics.add(solids)
  const walls: Solid[] = []
  layout(walls)
  for (const p of solids) {
    assert.ok(streets.nearest(p.x, p.z)!.edge > 1.7 + p.r)
    assert.ok(!parkingClearance(p.x, p.z, p.r))
    assert.ok(!walls.some((w) => distance(p, w) < w.r + p.r))
  }
  // Three stepped returns and the short join to the Calle 11 wall.
  for (const [x, z] of [
    [-1338.18, 1723.07],
    [-1339.45, 1720.19],
    [-1332.75, 1730.74],
    [-1257.73, 1666.43],
    [-1255.58, 1667.07],
    [-1262.17, 1662.03],
  ]) {
    const ray = new Raycaster(new Vector3(x, 20, z), new Vector3(0, -1, 0))
    const [hit] = ray.intersectObjects(meshes)
    assert.ok(hit && hit.point.y - streets.surface(x, z) > 0.9)
    assert.ok(physics.test(x, z, 0.31))
  }
  // Sample across the closed leaves, then the same line through the
  // public paving in front of each gate at a walker's collision radius.
  const hit = { kind: 0 }
  function walk(x: number, z: number) {
    streets.index!.sample(x, z, hit)
    assert.equal(hit.kind, 5)
    assert.ok(!physics.test(x, z, 0.31))
  }
  for (let i = -20; i <= 20; i++) {
    const dx = 0.0661 * i,
      dz = 0.075 * i
    assert.ok(physics.test(-1335.39 + dx, 1727.29 + dz, 0.04))
    assert.ok(physics.test(-1260.65 + dx, 1664 + dz, 0.04))
    walk(-1337.09 + dx, 1728.77 + dz)
    const angle = 2.0 + i * 0.024
    walk(-1257.15 + 4.42 * Math.cos(angle), 1658.19 + 4.42 * Math.sin(angle))
  }
  assert.ok(!streets.data.roads.some((r) => r.id === 1379142739))
})

test('the planting mask removes only the conflicting approach plants and leaves Playa trees alone', () => {
  for (const [x, z] of [
    [-1333.54, 1727.11],
    [-1331.97, 1725.7],
    [-1329.69, 1725.28],
  ])
    assert.ok(laneClearance(x, z))
  assert.ok(!laneClearance(-1284, 1678.92))
  for (const plant of gardenPlants()) assert.ok(!laneClearance(plant.x, plant.z, plant.width))
  assert.ok(!laneClearance(-1334, 1742, 1))
  assert.ok(!laneClearance(-1259.62, 1660.43))
})

test('lane and gates share two batches and cull outside the neighbourhood', () => {
  assert.equal(meshes.length, 2)
  assert.ok(meshes.reduce((n, m) => n + m.geometry.index!.count / 3, 0) < 2500)
  update(-1265.89, 1687.7, 0, 265, false, 54)
  assert.ok(root.visible)
  update(0, 0, 0, 760, false, 176)
  assert.ok(!root.visible)
})
