import assert from 'node:assert/strict'
import test from 'node:test'
import { annexes, annexSolids } from '../src/estates/annexes.ts'
import { casetas, casetaSolids } from '../src/estates/casetas.ts'
import { layout, type Solid } from '../src/estates/layout.ts'
import { drivewayMask } from '../src/groundcover/driveways.ts'
import { distance } from '../src/math.ts'
import { casetaGardens, inCasetaBed } from '../src/trees/casetas.ts'
import { geometry } from '../src/trees/geometry.ts'
import { hedgeSprays } from '../src/trees/hedge.ts'
import { plantings, type Planting } from '../src/trees/planting.ts'
import { nearPolygon, plantingSites } from '../src/trees/siting.ts'
import { wallPlants } from '../src/trees/wall-plants.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const all = plantings(streets)
const outbuildings = [...casetas, ...annexes.map(({ annex, x, z, p }) => ({ lot: annex, x, z, p }))]
const barriers = [...casetaSolids, ...annexSolids]
// From both western DGC corners to the house. Include the pergolas,
// trellis, open lawn and east walk as one continuous exclusion.
const court563 = [-1066.241, 1236.818, -1051.98, 1237.81, -1053.75, 1261.44, -1067.831, 1260.425]
const local = ({ x, z }: { x: number; z: number }) =>
  nearPolygon(x, z, court563, 8) || outbuildings.some((c) => Math.abs(c.x - x) < 14 && Math.abs(c.z - z) < 14)
const plants = all.plants.filter(local)
const trunks = all.solids.filter(local)

test('fitted outbuilding gardens replace plants and collision discs together', () => {
  for (const p of [...plants, ...trunks]) assert.ok(!inCasetaBed(p.x, p.z))
  for (const [kind, x, z, width, height, yaw, tone] of casetaGardens) {
    const tree = { kind, x, z, width, height, yaw, tone }
    assert.deepEqual(
      plants.filter((p) => distance(tree, p) < 1.25),
      [tree],
    )
    const r = kind === 'pine' || kind === 'date' ? 0.42 : kind === 'fan' || kind === 'carob' ? 0.28 : 0
    assert.deepEqual(
      trunks.filter((t) => distance(tree, t) < 1.25),
      r ? [{ x, z, r: r * width }] : [],
    )
  }
  for (const t of trunks) for (const c of barriers) assert.ok(distance(t, c) > t.r + c.r + 0.3)
})

test('the Calle 3 annexes preserve neighbouring scatter positions and growth draws', () => {
  for (const expected of [
    { x: -876.65459, z: 750.26479, kind: 'oleander', width: 1.04283, height: 0.80195, yaw: 0.36583, tone: 0.3215 },
    { x: -953.37976, z: 689.20173, kind: 'hedge', width: 1.02213, height: 1.09728, yaw: 0.07513, tone: 0.34956 },
  ]) {
    const actual = plants.find((p) => distance(p, expected) < 0.001)
    assert.ok(actual && actual.kind === expected.kind)
    for (const k of ['width', 'height', 'yaw', 'tone'] as const)
      assert.ok(Math.abs(actual[k] - expected[k]) < 0.00001)
  }
})

// Enclose the full triangle mesh at both growth extremes and every
// bearing, including the lower tiers of the taller clipped hedges.
function radius(plant: Planting) {
  let r = 0
  hedgeSprays(plant, (part) => {
    for (const level of [0, 1] as const) {
      const mesh = geometry(part.kind, level)
      const { position: p, treeShape: b } = mesh.attributes
      for (let i = 0; i < p.count; i++)
        for (const sign of [-1, 1]) {
          const x = p.getX(i) + sign * b.getX(i),
            z = p.getZ(i) + sign * b.getZ(i)
          r = Math.max(r, part.width * Math.hypot(x, z))
        }
      mesh.dispose()
    }
  })
  return r
}

test('lot 563 keeps the shrubs in the west bed and the courtyard clear to the house', () => {
  const bed = casetaGardens.filter(([, x, z]) => nearPolygon(x, z, court563, 8))
  assert.deepEqual(bed.map(([kind]) => kind).sort(), ['hedge', 'oleander', 'oleander', 'oleander', 'oleander'])
  for (const [, x, z] of bed) assert.ok(x < -1067 && x > -1071 && z > 1237 && z < 1255)
  for (const p of [...plants, ...wallPlants().filter(local)]) {
    if (!nearPolygon(p.x, p.z, court563, 8)) continue
    if (p.kind !== 'hedge' && p.kind !== 'oleander' && p.kind !== 'bougainvillea') continue
    const r = radius(p)
    assert.ok(!nearPolygon(p.x, p.z, court563, r + 0.4))
    for (const t of trunks) assert.ok(distance(p, t) > r + t.r + 0.25)
  }
  for (const t of trunks) assert.ok(!nearPolygon(t.x, t.z, court563, t.r + 0.4))
})

test('crowns clear the eaves, Calle 8 court, driveways and carriageways', () => {
  const walls: Solid[] = []
  layout(walls)
  const nearby = walls.filter(local)
  const drive = drivewayMask(streets),
    sites = plantingSites(streets)
  const buildings = streets.data.buildings.map((b) => b.slice(2))
  for (const p of plants) {
    const { x, z, width, kind } = p
    const fitted = casetaGardens.some((t) => t[1] === x && t[2] === z)
    if (!fitted && !outbuildings.some((c) => nearPolygon(x, z, c.p, 8))) continue
    const r = radius(p)
    for (const c of outbuildings) assert.ok(!nearPolygon(x, z, c.p, r + 0.4), kind + ' at lot ' + c.lot)
    if (!fitted) continue
    const shrub = kind === 'hedge' || kind === 'oleander' || kind === 'bougainvillea'
    assert.ok(sites.free(x, z, 0.5, shrub, false, shrub ? 1.4 * width : 0))
    assert.ok((streets.nearest(x, z)?.edge ?? Infinity) > r + 2.6)
    assert.ok(!drive(x, z, r + 0.25))
    for (const w of nearby) assert.ok(distance(p, w) > r + w.r + 0.25)
    for (const ring of buildings) assert.ok(!nearPolygon(x, z, ring, r + 0.45))
    for (const pitch of streets.data.pitches) assert.ok(!nearPolygon(x, z, pitch, r + 0.2))
  }
})
