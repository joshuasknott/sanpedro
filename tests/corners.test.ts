import assert from 'node:assert/strict'
import test from 'node:test'
import { layout, type Solid } from '../src/estates/layout.ts'
import { distance, edges, inside } from '../src/math.ts'
import { aparcamiento, carPark } from '../src/recent/aparcamiento.ts'
import { esquinaFront, esquinaPaving } from '../src/recent/esquina.ts'
import { golfCars } from '../src/recent/parking.ts'
import { cornerPlot, golfPlot } from '../src/recent/sites.ts'
import villa from '../src/recent/triangulo.json' with { type: 'json' }
import { bounds } from '../src/traffic/vehicles.ts'
import { cornerTrees } from '../src/trees/corners.ts'
import { geometry } from '../src/trees/geometry.ts'
import { plantings, type Planting } from '../src/trees/planting.ts'
import { nearPolygon } from '../src/trees/siting.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const { plants, solids } = plantings(streets)
const estate: Solid[] = []
layout(estate)
const walls = estate.filter((p) => nearPolygon(p.x, p.z, cornerPlot, 5) || nearPolygon(p.x, p.z, golfPlot, 5))
aparcamiento({ shell: new Batch(), glass: new Batch(), fine: new Batch() }, streets, walls)
const cars: Solid[] = []
for (const car of golfCars) bounds(cars, cars.length, car)

// Bound each vertex at both growth extremes, then clip edges at van height.
// Sweeping their radii covers every yaw, including placement rounding.
function envelope({ kind, width, height }: Planting) {
  let radius = 0,
    low = 0,
    near = 0,
    middle = 0
  for (const level of [0, 1] as const) {
    const g = geometry(kind, level)
    const { position: p, treeShape: t } = g.attributes
    const ids = g.index!.array
    if (level) middle = ids.length / 3
    else near = ids.length / 3
    const vertices = Array.from({ length: p.count }, (_, i) => {
      let r = 0
      for (const end of [-1, 1])
        r = Math.max(r, Math.hypot(p.getX(i) + end * t.getX(i), p.getZ(i) + end * t.getZ(i)))
      radius = Math.max(radius, r)
      return { r, y: (p.getY(i) - Math.abs(t.getY(i))) * height }
    })
    for (let i = 0; i < ids.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = vertices[ids[i + j]],
          b = vertices[ids[i + ((j + 1) % 3)]]
        const below = a.y <= 3.05,
          nextBelow = b.y <= 3.05
        if (below) low = Math.max(low, a.r)
        if (below !== nextBelow) low = Math.max(low, a.r + ((b.r - a.r) * (3.05 - a.y)) / (b.y - a.y))
      }
    }
    g.dispose()
  }
  return { radius: radius * width + 0.04, low: low * width + 0.04, near, middle }
}

const beds = plants
  .filter(({ x, z }) => inside(x, z, cornerPlot) || inside(x, z, golfPlot))
  .map((p) => ({ ...p, ...envelope(p) }))

test('both recent lots replace the old scatter, with one solid per tree and none on shrubs', () => {
  assert.deepEqual(
    beds.map(({ kind, x, z, width, height }) => [kind, x, z, width, height]),
    cornerTrees,
  )
  const trunks = solids.filter(({ x, z }) => inside(x, z, cornerPlot) || inside(x, z, golfPlot))
  const trees = beds.filter((p) => !['hedge', 'oleander', 'bougainvillea'].includes(p.kind))
  assert.deepEqual(
    trunks.map(({ x, z }) => [x, z]),
    trees.map(({ x, z }) => [x, z]),
  )
  for (const p of beds) {
    const at = [p.kind, p.x, p.z].join()
    assert.ok(streets.nearest(p.x, p.z, true, true)!.edge > 2 + p.radius, at)
    assert.ok(
      walls.every((w) => distance(p, w) > p.low + w.r),
      at,
    )
    assert.ok(
      trunks.every((t) => distance(t, p) === 0 || distance(t, p) > t.r + p.low),
      at,
    )
  }
  assert.ok(beds.reduce((n, p) => n + p.near, 0) < 9000)
  assert.ok(beds.reduce((n, p) => n + p.middle, 0) < 1600)
})

test('Calle 4 flowers and pool trees clear both gates, the tiled kiosk and the coping', () => {
  const court = [-1615.7, 1057.1, -1607.6, 1057.1, -1607.6, 1062.55, -1615.7, 1062.55]
  const passage = [-1612.65, 1062.55, -1607.4, 1062.55, -1607.4, 1069, -1612.65, 1069]
  for (const { kind, x, z, radius } of beds) {
    if (!inside(x, z, cornerPlot)) continue
    const at = [kind, x, z].join()
    edges(esquinaFront, (a, b, c, d) => assert.ok(!nearPolygon(x, z, [a, b, c, d], radius + 0.32), at), false)
    for (const p of [villa.p, villa.kiosk, villa.pergola, esquinaPaving, court, passage])
      assert.ok(!nearPolygon(x, z, p, radius), at)
    assert.ok(!nearPolygon(x, z, villa.pool, radius + 0.55), at)
  }
})

test('Calle 9 keeps a 5.4 m mouth, with only high branches above gravel and parked cars', () => {
  const aisle = [-1414.63, 1679.25, -1417.5, 1680.25, -1424, 1684, -1430, 1690]
  for (const p of beds) {
    if (!inside(p.x, p.z, golfPlot)) continue
    const at = [p.kind, p.x, p.z].join()
    edges(aisle, (a, b, c, d) => assert.ok(!nearPolygon(p.x, p.z, [a, b, c, d], p.radius + 2.7), at), false)
    assert.ok(!nearPolygon(p.x, p.z, carPark, p.low), at)
    assert.ok(
      cars.every((q) => distance(p, q) > q.r + p.low + 0.3),
      at,
    )
  }
})
