import assert from 'node:assert/strict'
import test from 'node:test'
import { layout, type Solid } from '../src/estates/layout.ts'
import { poolWalk } from '../src/estates/paths.ts'
import { pavilionPaving } from '../src/estates/pavilion-site.ts'
import { poolTerraces } from '../src/estates/pools.ts'
import { distance, inside } from '../src/math.ts'
import { geometry } from '../src/trees/geometry.ts'
import { plantings } from '../src/trees/planting.ts'
import { poolsideGardens } from '../src/trees/poolside.ts'
import { nearPolygon } from '../src/trees/siting.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const { plants, solids } = plantings(streets)
const tee = poolTerraces(streets).find((p) => inside(-1427.21, 1235.16, p))!
const paving = [tee, poolWalk, ...pavilionPaving]

test('eight fitted poolside plants retain the northern date and replace the old trunk discs', () => {
  assert.equal(poolsideGardens.length, 8)
  for (const [kind, x, z] of poolsideGardens) {
    const group = plants.filter((p) => distance(p, { x, z }) < 1.2)
    assert.equal(group.length, 1)
    assert.equal(group[0].kind, kind)
    const trunks = solids.filter((p) => distance(p, { x, z }) < 1.2)
    assert.equal(trunks.length, kind === 'hedge' ? 0 : 1)
    if (trunks.length) assert.equal(distance(trunks[0], { x, z }), 0)
  }
  const palms = plants.filter((p) => p.kind === 'date' && p.x > -1421 && p.x < -1410 && p.z > 1224 && p.z < 1255)
  assert.equal(palms.length, 3)
  assert.ok(palms.some((p) => p.x === -1413.2 && p.z === 1231.4))
  // Preserve the mature tree shading the north end of the large circle
  // and the low oleander under the new carob on the approach.
  assert.ok(plants.some((p) => p.kind === 'gum' && p.x === -1281.8 && p.z === 793.6))
  assert.ok(plants.some((p) => p.kind === 'oleander' && p.x === -1308.75 && p.z === 781.25))
  for (const [x, z] of [
    [-1295.16, 815.62],
    [-1424.79, 1226.59],
    [-1416.46, 1242.89],
    [-1420.8, 1254.6],
  ]) {
    assert.ok(solids.every((p) => distance(p, { x, z }) > 1.5))
    assert.ok(plants.every((p) => distance(p, { x, z }) > 1.5))
  }
})

test('both pool walks, the T deck and pavilion stay clear beneath the moving crowns', (t) => {
  const walls: Solid[] = []
  layout(walls)
  const meshes = new Map<string, ReturnType<typeof geometry>>()
  let triangles = 0
  for (const p of plants) {
    const { kind, x, z, width, height, yaw } = p
    const fitted = poolsideGardens.some((row) => x === row[1] && z === row[2])
    const nearby = paving.filter((poly) => nearPolygon(x, z, poly, 7))
    if (!fitted && !nearby.length) continue
    const local = walls.filter((w) => distance(w, p) < 8 + w.r)
    const c = Math.cos(yaw) * width,
      s = Math.sin(yaw) * width
    for (const level of [0, 1] as const) {
      const key = kind + level
      const mesh = meshes.get(key) ?? geometry(kind, level)
      meshes.set(key, mesh)
      if (fitted && !level) triangles += mesh.index!.count / 3
      const { position: a, treeShape: b } = mesh.attributes
      for (let i = 0; i < a.count; i++)
        for (const sign of [-1, 1]) {
          const u = a.getX(i) + sign * b.getX(i),
            v = a.getZ(i) + sign * b.getZ(i)
          const px = x + c * u + s * v,
            pz = z - s * u + c * v
          assert.ok(!streets.inBuilding(px, pz))
          const overhead = height * (a.getY(i) + sign * b.getY(i)) > 3.2
          for (const poly of nearby) {
            if (!overhead || pavilionPaving.includes(poly))
              assert.ok(!nearPolygon(px, pz, poly, 1.2), kind + ' at ' + [x, z])
          }
          if (overhead) continue
          assert.ok(local.every((w) => Math.hypot(px - w.x, pz - w.z) > w.r + 0.3))
          assert.ok((streets.nearest(px, pz)?.edge ?? Infinity) > 2.8)
        }
    }
  }
  for (const mesh of meshes.values()) mesh.dispose()
  assert.ok(triangles > 0 && triangles < 6200)
  t.diagnostic(triangles + ' new near triangles')
})
