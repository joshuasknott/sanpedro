import assert from 'node:assert/strict'
import test from 'node:test'
import { reserveEntrances } from '../src/estates/access.ts'
import { layout, type Solid } from '../src/estates/layout.ts'
import { clamp, distance, edges, inside } from '../src/math.ts'
import seto from '../src/recent/seto.json' with { type: 'json' }
import { courtyardGardens } from '../src/trees/courtyards.ts'
import { geometry } from '../src/trees/geometry.ts'
import { plantings } from '../src/trees/planting.ts'
import { nearPolygon } from '../src/trees/siting.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const { plants, solids } = plantings(streets)

function clear(path: number[], half: number) {
  edges(
    path,
    (x, z, u, v) => {
      const dx = u - x,
        dz = v - z
      for (const p of plants) {
        const t = clamp(((p.x - x) * dx + (p.z - z) * dz) / (dx * dx + dz * dz))
        const gap = Math.hypot(p.x - x - t * dx, p.z - z - t * dz)
        if (gap > half + 3) continue
        const shrub = p.kind === 'hedge' || p.kind === 'oleander' || p.kind === 'bougainvillea'
        assert.ok(gap > half + (shrub ? p.width * 1.4 : p.width * 0.48), p.kind + ' at ' + p.x + ', ' + p.z)
      }
    },
    false,
  )
}

test('Calle 4A keeps the carob clear of the divider and the pool wall', () => {
  clear([-1233.33, 826.57, -1263.46, 856.92], 0.68)
  clear([-1280.48, 827.72, -1263.55, 857.01], 0.68)
  const carobs = plants.filter((p) => p.kind === 'carob' && distance(p, { x: -1246.3, z: 839.8 }) < 4)
  assert.equal(carobs.length, 1)
  assert.ok(carobs[0].width >= 1)
})

test('the divider preserves the next street tree and the canopy scatter', () => {
  for (const [x, z, kind, width] of [
    [-1274.591, 866.643, 'gum', 1.246671],
    [-628.75, 848.75, 'date', 0.826447],
  ] as const) {
    const plant = plants.find((p) => distance(p, { x, z }) < 0.01)
    assert.equal(plant?.kind, kind)
    assert.ok(Math.abs(plant.width - width) < 0.00001)
  }
})

test('Seto keeps both shrubs behind the divider and clears the former bed by the dry basin', () => {
  for (const [x, z] of [
    [-1256.689, 855.138],
    [-1258.079, 856.994],
  ]) {
    assert.ok(plants.every((p) => distance(p, { x, z }) > 1.5))
  }
  for (const [x, z, kind, width] of [
    [-1253.88, 851.18, 'oleander', 1.330847],
    [-1252.18, 848.96, 'hedge', 0.918726],
  ] as const) {
    const plant = plants.find((p) => distance(p, { x, z }) < 0.01)
    assert.equal(plant?.kind, kind)
    assert.ok(Math.abs(plant.width - width) < 0.00001)
    assert.ok(inside(x, z, seto.plot))
    for (const ring of [seto.pool, seto.p]) assert.ok(!nearPolygon(x, z, ring, 1.4 * width + 0.4))
  }
})

test('Calle 5 keeps the arch, carriage loop and side drive open', () => {
  clear([-855.6, 1368.1, -852.345, 1374.415, -849.5, 1378.5], 3.25)
  clear([-849.5, 1378.5, -844.04, 1386.04, -845.5, 1409], 3.25)
  clear([-816.8, 1434.56, -828, 1433.63, -837, 1432.36], 3.25)
  clear(
    [
      -844.7, 1410.05, -840.4, 1412, -836.2, 1419.7, -841.5, 1447.1, -848.25, 1450, -854.8, 1449.7, -857.5, 1445.55,
      -854.8, 1417, -849.5, 1411.4, -844.7, 1410.05,
    ],
    3.25,
  )
})

test('the pedestrian doors, vehicle approaches and parterre stay clear', () => {
  clear([-1247.15, 790.01, -1253.02, 793.85], 2.5)
  clear([-863.65, 1162.83, -868.6, 1166.22], 1.5)
  clear([-1129.99, 1378.51, -1125.68, 1382.66], 1.5)
  clear([-1116.4, 1425.5, -1124, 1427.4], 2.5)
  const dates = plants.filter((p) => p.kind === 'date' && distance(p, { x: -870, z: 1159 }) < 12)
  assert.equal(dates.length, 3)
  assert.ok(solids.every((p) => distance(p, { x: -884.04, z: 1173.62 }) > 7))
})

test('courtyard crowns fit both shadow meshes without duplicate trunks or pavement overhang', () => {
  const walls: Solid[] = []
  layout(walls)
  reserveEntrances((x, z, r) => walls.push({ x, z, r }))
  const hit = { kind: 0 }
  let triangles = 0
  for (const [kind, x, z, width, height, yaw] of courtyardGardens) {
    const tree = { x, z }
    const group = plants.filter((p) => distance(p, tree) < 0.75)
    assert.equal(group.length, 1, kind + ' at ' + x + ', ' + z)
    assert.equal(group[0].kind, kind)
    const shrub = kind === 'hedge' || kind === 'oleander'
    const trunks = solids.filter((p) => distance(p, tree) < (shrub ? 1.4 * width + p.r : 3.5))
    assert.equal(trunks.length, shrub ? 0 : 1, kind + ' at ' + x + ', ' + z)
    if (!shrub) assert.equal(distance(trunks[0], tree), 0)
    const nearest = walls.filter((p) => distance(p, tree) < p.r + 7)
    const c = Math.cos(yaw) * width,
      s = Math.sin(yaw) * width
    for (const level of [0, 1] as const) {
      const mesh = geometry(kind, level)
      if (!level) triangles += mesh.index!.count / 3
      const { position, treeShape } = mesh.attributes
      for (let i = 0; i < position.count; i++)
        for (const t of [-1, 1]) {
          const u = position.getX(i) + t * treeShape.getX(i),
            v = position.getZ(i) + t * treeShape.getZ(i)
          const at = { x: x + c * u + s * v, z: z - s * u + c * v }
          assert.ok(!streets.inBuilding(at.x, at.z))
          const edge = streets.nearest(at.x, at.z)?.edge ?? Infinity
          assert.ok(edge > 2)
          if (height * (position.getY(i) + t * treeShape.getY(i)) > 3.2) continue
          assert.ok(edge > 2.8)
          streets.index!.sample(at.x, at.z, hit)
          assert.equal(hit.kind, 0)
          assert.ok(nearest.every((p) => distance(p, at) > p.r + 0.3))
        }
      mesh.dispose()
    }
  }
  // The retired scatter used just over 16k near triangles.
  assert.ok(triangles < 16000)
})
