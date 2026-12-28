import assert from 'node:assert/strict'
import test from 'node:test'
import { enclosureAccess, nearEnclosure } from '../src/azotea/enclosures.ts'
import { azoteaCars } from '../src/azotea/parking.ts'
import { inAzoteaPaving } from '../src/azotea/paving.ts'
import { clamp, distance } from '../src/math.ts'
import { models } from '../src/traffic/vehicles.ts'
import { azoteaGardens, inAzoteaBed } from '../src/trees/azotea.ts'
import { geometry } from '../src/trees/geometry.ts'
import { plantings } from '../src/trees/planting.ts'
import { nearPolygon } from '../src/trees/siting.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const { plants, solids } = plantings(streets)
const bed = plants.filter((p) => inAzoteaBed(p.x, p.z))
const trunks = solids.filter((p) => inAzoteaBed(p.x, p.z))

test('the Azotea beds replace automatic planting and collisions only along the two approaches', () => {
  assert.equal(bed.length, azoteaGardens.length)
  assert.equal(trunks.length, 15)
  for (const [kind, x, z] of azoteaGardens) {
    const at = { x, z }
    assert.ok(!nearEnclosure(x, z, 0.6) && !inAzoteaPaving(x, z, 0.61))
    assert.ok(
      bed.some((p) => p.kind === kind && distance(p, at) === 0),
      JSON.stringify(at),
    )
    assert.equal(plants.filter((p) => distance(p, at) < 0.75).length, 1)
    if (kind === 'fan' || kind === 'carob' || kind === 'orange') {
      assert.ok(trunks.some((p) => distance(p, at) === 0))
      assert.equal(solids.filter((p) => distance(p, at) < 3.5).length, 1)
    }
  }
  // Retain the mature tree at the traffic island, pool garden pine and east hedge.
  for (const [x, z] of [
    [-1397.18, 895.27],
    [-1293.75, 876.25],
    [-1278.76, 858.37],
  ]) {
    assert.ok(!inAzoteaBed(x, z))
    assert.ok(plants.some((p) => distance(p, { x, z }) < 0.1))
  }
})

test('each gate has a planted verge and a clear route to its own porch', () => {
  assert.equal(enclosureAccess.length, 13)
  for (const g of enclosureAccess) {
    assert.ok(bed.some((p) => distance(p, g) < 8))
    const dx = g.door.x - g.x,
      dz = g.door.z - g.z
    for (const p of trunks) {
      const f = clamp(((p.x - g.x) * dx + (p.z - g.z) * dz) / (dx * dx + dz * dz))
      assert.ok(Math.hypot(g.x + f * dx - p.x, g.z + f * dz - p.z) > p.r + 3)
    }
  }
})

test('both foliage meshes keep walls, paving and the three parked cars clear at full sway', () => {
  const wing = streets.data.buildings.find((b) => b[2] === -1384.95)
  assert.ok(wing)
  const outline = wing.slice(2)
  let triangles = 0
  const hit = { kind: 0 }
  for (const kind of new Set(bed.map((p) => p.kind)))
    for (const level of [0, 1] as const) {
      const mesh = geometry(kind, level)
      const { position, treeShape } = mesh.attributes
      for (const p of bed) {
        if (p.kind !== kind) continue
        if (!level) triangles += mesh.index!.count / 3
        const c = Math.cos(p.yaw),
          s = Math.sin(p.yaw)
        for (let i = 0; i < position.count; i++)
          for (const t of [-1, 1]) {
            const u = p.width * (position.getX(i) + t * treeShape.getX(i))
            const v = p.width * (position.getZ(i) + t * treeShape.getZ(i))
            const x = p.x + c * u + s * v,
              z = p.z - s * u + c * v
            assert.ok(!streets.inBuilding(x, z) && !nearPolygon(x, z, outline, 0.8))
            assert.ok(streets.nearest(x, z)!.edge > 2.85)
            // Palms can extend over a drive well above head and vehicle height.
            if (p.height * (position.getY(i) + t * treeShape.getY(i)) > 3.5) continue
            streets.index!.sample(x, z, hit)
            assert.equal(hit.kind, 0)
            assert.ok(!nearEnclosure(x, z, 0.35) && !inAzoteaPaving(x, z, 0.35))
            for (const car of azoteaCars) {
              const { x: a, z: b, dx, dz } = car.pose
              const { l, w } = models[car.kind]
              assert.ok(
                Math.abs((x - a) * dx + (z - b) * dz) > l + 0.35 ||
                  Math.abs((z - b) * dx - (x - a) * dz) > w + 0.35,
              )
            }
          }
      }
      mesh.dispose()
    }
  assert.ok(triangles < 15000)
})
