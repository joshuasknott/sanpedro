import assert from 'node:assert/strict'
import test from 'node:test'
import { createEstates } from '../src/estates/index.ts'
import { pavedGarden, roundel } from '../src/estates/paths.ts'
import { poolTerraces } from '../src/estates/pools.ts'
import { Collision } from '../src/game/collision.ts'
import { edges, inside, mix } from '../src/math.ts'
import { parking } from '../src/traffic/parking.ts'
import { plantings } from '../src/trees/planting.ts'
import { urbanLayout } from '../src/urban/layout.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const world = new Collision(streets)
for (const layer of [
  createEstates({ streets } as Assets),
  plantings(streets),
  parking(streets),
  urbanLayout(streets),
])
  world.add(layer.solids)

// Use the same 31 cm radius as Session.stepOnFoot. Sample the entire
// segment so a route that slides along an obstacle cannot pass unnoticed.
function check(path: number[], expected: 'clear' | 'stone' | 'perimeter' = 'clear') {
  const boundary = expected === 'perimeter'
  edges(
    path,
    (x, z, xx, zz) => {
      const steps = Math.ceil(Math.hypot(xx - x, zz - z) / 0.04) || 1
      for (let i = 0; i <= steps; i++) {
        const u = mix(x, xx, i / steps),
          v = mix(z, zz, i / steps)
        assert.equal(!!world.test(u, v, 0.31), boundary, `at ${u}, ${v}`)
        if (expected === 'stone') {
          // A centre line can fit even where a shoulder leaves the limestone.
          for (let j = 0; j < 8; j++) {
            const a = (j * Math.PI) / 4
            assert.ok(pavedGarden(u + 0.31 * Math.cos(a), v + 0.31 * Math.sin(a)), `off stone at ${u}, ${v}`)
          }
        }
      }
    },
    boundary,
  )
}

test('the whole walking footprint fits on the stone around both Calle 7C basins', () => {
  // Follow each curved rim, joining the arcs across the two narrow returns.
  function arc(x: number, z: number, r: number, from: number, to: number) {
    const n = Math.ceil((to - from) / 15)
    return Array.from({ length: n + 1 }, (_, i) => {
      const angle = (mix(from, to, i / n) * Math.PI) / 180
      return [x + r * Math.cos(angle), z + r * Math.sin(angle)]
    }).flat()
  }
  check(
    [
      ...arc(-1289.449, 802.083, 7.16, -90, 25),
      -1282.96,
      808.17,
      ...arc(-1287.054, 811.367, 4.58, -22, 198),
      -1292.16,
      808.72,
      ...arc(-1289.449, 802.083, 7.16, 123, 270),
    ],
    'stone',
  )
})

test('Calle 14 side opening leads to both rill walks, the villa sill and the roundel', () => {
  // Distances across and along the rill from the middle of its north edge.
  const length = Math.hypot(18.84, 2.14)
  const at = (u: number, v: number) => [
    -1413.895 + (18.84 * u - 2.14 * v) / length,
    1131.295 + (2.14 * u + 18.84 * v) / length,
  ]
  const sill = at(2.69, 20)
  check([-1385, 1131.6, -1390, 1133.6])
  check([-1390, 1133.6, -1399.8, 1126.5].concat(at(-2.69, -3.6), at(-2.69, 20), sill, at(2.69, -3.6)), 'stone')
  check(sill.concat([-1399.35, 1152.6, -1398.1, 1153.05, -1397.8, 1156, -1391.58, 1159]), 'stone')
  // Start just inside the closed vehicle gate.
  check(
    [
      -1388.55, 1140.7, -1388.76, 1145.64, -1387.18, 1154.58, -1384, 1155.82, -1382.78, 1159, -1384, 1162.1,
      -1387.18, 1163.38, -1390.3, 1162.1, -1391.58, 1159, -1390.3, 1155.82, -1387.18, 1154.58,
    ],
    'stone',
  )
  assert.ok(world.test(roundel.x, roundel.z, 0.31))
})

test('from inside the Calle 15 gate a walker can pass through the pavilion and loop around the T pool', () => {
  // Round the northeast corner before bending back inside the tall wall hedge.
  const aisle = [-1425.92, 1223.78]
  check(
    [-1408, 1209, -1417, 1210, -1424.65, 1212.86].concat(
      aisle,
      [
        -1418.97, 1224.59, -1419.72, 1230.95, -1414.6, 1231.2, -1414.4, 1232.4, -1414.98, 1235.3, -1415.2, 1242.7,
        -1416.1, 1244.1, -1440.98, 1241.8, -1440, 1228.85, -1433.62, 1229.33, -1432.88, 1222.97,
      ],
      aisle,
      [-1426.22, 1226.34],
    ),
  )
})

test('the raised decks block a walker around all four perimeters, including the T corners', () => {
  const terraces = poolTerraces(streets)
  for (const [x, z] of [
    [-1289, 802],
    [-1287, 812],
    [-1415, 1141],
    [-1427, 1234],
  ]) {
    const deck = terraces.find((p) => inside(x, z, p))
    assert.ok(deck)
    check(deck, 'perimeter')
  }
})
