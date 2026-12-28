import assert from 'node:assert/strict'
import test from 'node:test'
import { gardenDoor } from '../src/arcada/balcony.ts'
import { isArcada } from '../src/arcada/index.ts'
import { inArcadaPath } from '../src/arcada/paths.ts'
import { clamp, distance } from '../src/math.ts'
import {
  adelfasBeds,
  adelfasGardens,
  adelfasHedges,
  adelfasSolids,
  inAdelfasBed,
  inAdelfasLawn,
} from '../src/trees/adelfas.ts'
import { geometry } from '../src/trees/geometry.ts'
import { plantings } from '../src/trees/planting.ts'
import { nearPolygon } from '../src/trees/siting.ts'
import { at, walls } from '../src/villas/plan.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const { plants, solids } = plantings(streets)
const hedges = adelfasHedges()
const trees = adelfasGardens.map(([kind, x, z, width, height, yaw]) => ({
  kind,
  x,
  z,
  width,
  height,
  yaw,
  depth: width,
}))

test('Adelfas replaces the scattered trunks and shrubs but keeps the pool garden', () => {
  for (const t of trees) {
    const group = plants.filter((p) => distance(p, t) < 0.75)
    assert.equal(group.length, 1, JSON.stringify(t))
    assert.equal(group[0].kind, t.kind)
    const trunks = solids.filter((p) => distance(p, t) < 3.5)
    assert.equal(trunks.length, 1, JSON.stringify(t))
    assert.equal(distance(trunks[0], t), 0)
  }
  for (const p of [...plants, ...solids]) {
    if (inAdelfasBed(p.x, p.z)) assert.ok(trees.some((t) => distance(t, p) === 0))
  }
  for (const [x, z] of [
    [-1518.75, 826.25],
    [-1498.75, 828.75],
    [-1481.25, 816.25],
  ]) {
    assert.ok(!inAdelfasBed(x, z))
    assert.ok(solids.some((p) => distance(p, { x, z }) < 0.01))
  }
})

test('the clipped screen continues around the lawn behind the car apron', () => {
  assert.deepEqual(hedges, adelfasHedges())
  assert.ok(hedges.every((p) => p.depth > 0 && p.depth <= p.width && p.lift === 0))
  for (const [x, z] of [
    [-1560, 908.1],
    [-1534, 898.6],
    [-1488, 881.9],
    [-1474, 876.8],
    [-1464, 873.1],
    [-1452, 858],
    [-1437, 828],
    [-1430, 807],
  ]) {
    assert.ok(
      hedges.some((p) => distance(p, { x, z }) < 1.1 && p.height * 0.8844 > 1.7),
      x + ', ' + z,
    )
  }
})

// Measured centre lines and minimum half widths of the southern apron,
// east drive, pedestrian entrance and internal path to the south garden.
const routes = [
  [-1482.5, 883.25, -1465.52, 876.98, 1.8],
  [-1429.94, 751, -1431.42, 798.5, 1.8],
  [-1436.54, 785.89, -1425.48, 781.69, 1.4],
  [-1534.6, 864.6, -1536.71, 894.1, 0.9],
]

test('both crown meshes keep the pavement, parking and entrances clear', () => {
  // Balcony mouldings and roof trim project up to 0.77 m beyond the footprint.
  const wing = streets.data.buildings.find((b) => b[2] === -1525.13 && b[3] === 882.49)
  assert.ok(wing)
  const outline = wing.slice(2)
  const hit = { kind: 0 }
  let triangles = 0
  const group = [...trees, ...hedges]
  for (const kind of new Set(group.map((p) => p.kind))) {
    for (const level of [0, 1] as const) {
      const mesh = geometry(kind, level)
      const { position, treeShape } = mesh.attributes
      for (const plant of group) {
        if (plant.kind !== kind) continue
        if (!level) triangles += mesh.index!.count / 3
        const c = Math.cos(plant.yaw),
          s = Math.sin(plant.yaw)
        for (let i = 0; i < position.count; i++)
          for (const t of [-1, 1]) {
            const u = plant.width * (position.getX(i) + t * treeShape.getX(i))
            const v = plant.depth * (position.getZ(i) + t * treeShape.getZ(i))
            const x = plant.x + c * u + s * v,
              z = plant.z - s * u + c * v
            assert.ok(!streets.inBuilding(x, z))
            assert.ok(!nearPolygon(x, z, outline, 0.82))
            assert.ok((streets.nearest(x, z)?.edge ?? Infinity) > 2.85)
            if (plant.height * (position.getY(i) + t * treeShape.getY(i)) > 3.2) continue
            streets.index!.sample(x, z, hit)
            assert.equal(hit.kind, 0)
            for (const [a, b, xx, zz, r] of routes) {
              const dx = xx - a,
                dz = zz - b
              const f = clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz))
              assert.ok(Math.hypot(x - a - f * dx, z - b - f * dz) > r + 0.04)
            }
          }
      }
      mesh.dispose()
    }
  }
  assert.ok(triangles < 19000)
})

const beds = adelfasBeds()
const wings = streets.data.buildings.filter(isArcada).map((b) => b.slice(2))

test('the cultivated area follows the courtyard and stays inside the street and west yard', () => {
  for (const [x, z] of [
    [-1498, 830],
    [-1465, 818],
    [-1531, 864],
  ])
    assert.ok(inAdelfasLawn(x, z))
  for (const [x, z] of [
    [-1423.8, 788.2],
    [-1567, 850],
    [-1494, 766],
    [-1432, 740],
  ])
    assert.ok(!inAdelfasLawn(x, z, 0.4))
  assert.ok(!inAdelfasLawn(-1425.85, 790))
  assert.ok(inAdelfasLawn(-1425.85, 790, 0.4))
})

test('low borders flank all sixteen landings without adding barrier cores', () => {
  assert.deepEqual(beds, adelfasBeds())
  assert.equal(adelfasSolids().length, 353)
  assert.deepEqual(new Set(beds.map((p) => p.kind)), new Set(['hedge', 'oleander', 'bougainvillea']))
  assert.ok(beds.every((p) => p.lift === 0 && p.depth > 0 && p.depth <= p.width))
  assert.equal(wings.length, 2)
  for (const outline of wings) {
    let doors = 0
    for (const side of walls(outline, 7)) {
      const n = Math.round(side.w / 4)
      const parkingDoor = side.id >= 126 && side.ux < -0.45 && side.uz > 0 && side.w > 6
      const u =
        outline[0] === -1525.13
          ? gardenDoor(side)
          : parkingDoor
            ? (side.w * (Math.floor(n / 2) + 0.5)) / n
            : undefined
      if (u === undefined) continue
      doors++
      const [x, , z] = at(side, u, 0, 0)
      const gap = Math.min(...beds.map((p) => distance(p, { x, z })))
      assert.ok(gap > 2 && gap < 3.6, 'door ' + side.id)
    }
    assert.equal(doors, 8)
  }
})

test('both shrub detail levels leave half a metre beside the paths and keep the pool decks clear', () => {
  const pools = streets.data.pools.filter((p) => p[0] === -1522.37 || p[0] === -1526.75)
  assert.equal(pools.length, 2)
  const hit = { kind: 0 }
  const triangles = [0, 0]
  for (const kind of new Set(beds.map((p) => p.kind))) {
    for (const level of [0, 1] as const) {
      const mesh = geometry(kind, level)
      mesh.computeBoundingBox()
      const { min, max } = mesh.boundingBox!
      for (const p of beds) {
        if (p.kind !== kind) continue
        triangles[level] += mesh.index!.count / 3
        assert.ok(max.y * p.height < 0.8)
        const c = Math.cos(p.yaw),
          s = Math.sin(p.yaw)
        const check = (u: number, v: number) => {
          const x = p.x + c * p.width * u + s * p.depth * v
          const z = p.z - s * p.width * u + c * p.depth * v
          assert.ok(inAdelfasLawn(x, z) && !inArcadaPath(x, z, 0.56), x + ', ' + z)
          assert.ok(!wings.some((ring) => nearPolygon(x, z, ring, 0.1)))
          assert.ok(!pools.some((ring) => nearPolygon(x, z, ring, 2.8)))
          streets.index!.sample(x, z, hit)
          assert.equal(hit.kind, 0)
        }
        // Trace the rotated bounding box, reserving an extra 6 cm for
        // half a sample interval (2.5 cm) and maximum wind travel (3.4 cm).
        const steps = Math.ceil(Math.max((max.x - min.x) * p.width, (max.z - min.z) * p.depth) / 0.05)
        for (let i = 0; i <= steps; i++) {
          const u = min.x + ((max.x - min.x) * i) / steps,
            v = min.z + ((max.z - min.z) * i) / steps
          check(u, min.z)
          check(u, max.z)
          check(min.x, v)
          check(max.x, v)
        }
      }
      mesh.dispose()
    }
  }
  assert.ok(triangles[0] < 8500 && triangles[1] < 1400)
})
