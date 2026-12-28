import assert from 'node:assert/strict'
import test from 'node:test'
import { terraces } from '../src/estates/paths.ts'
import { poolTerraces } from '../src/estates/pools.ts'
import { drivewayMask } from '../src/groundcover/driveways.ts'
import { FIELD_STEP, fieldCell } from '../src/groundcover/fields.ts'
import { nursery, STEP, STRIDE } from '../src/groundcover/sites.ts'
import { inside } from '../src/math.ts'
import { bounds, nearPolygon } from '../src/trees/siting.ts'
import type { Assets } from '../src/world/assets.ts'
import { data, loadStreets } from './fixture.ts'

const streets = loadStreets()
const grow = nursery({ streets, fairways: new Uint8Array(data('fairways.bin')).buffer } as Assets)
const copings = poolTerraces(streets)

function checkClear(p: number[]) {
  const b = bounds(p)
  for (const tall of [false, true]) {
    const step = tall ? FIELD_STEP : STEP
    for (let i = Math.floor((b.west - 1.2) / step); i <= Math.floor((b.east + 1.2) / step); i++) {
      for (let j = Math.floor((b.north - 1.2) / step); j <= Math.floor((b.south + 1.2) / step); j++) {
        if (tall && !fieldCell(i, j)) continue
        const rows = grow(i, j, tall)
        for (let k = 0; k < rows.length; k += STRIDE) {
          const x = rows[k],
            z = rows[k + 2],
            radius = rows[k + 7] * 0.72 + 0.025
          assert.ok(!nearPolygon(x, z, p, radius), 'Clump overlaps water or paving at ' + [x, z])
        }
      }
    }
  }
}

test('grass, flowers and litter clear the water, coping and adjoining estate paths', () => {
  for (const [x, z] of [
    [-1289.45, 802.08],
    [-1287.05, 811.38], // Calle 7C pair
    [-1414.96, 1140.72], // Calle 14 rill
    [-1427.21, 1235.16], // Calle 15 T pool
    [-1626, 1083.2], // plot 231
    [-133.914, -57.986], // wide mitred corner
  ]) {
    const water = streets.data.pools.find((p) => inside(x, z, p))
    const coping = copings.find((p) => inside(x, z, p))
    assert.ok(water && coping, 'Missing pool near ' + [x, z])
    checkClear(water)
    checkClear(coping)
  }
  for (const p of terraces) checkClear(p)
})

test('a tuft outside the coping still grazes the mitre without shifting later seeded growth', () => {
  const rim = copings.find((p) => inside(-133.914, -57.986, p))!
  assert.ok(!inside(-145.35, -50.748, rim))
  assert.ok(nearPolygon(-145.35, -50.748, rim, 0.375))
  const mixed = grow(-37, -13)
  assert.equal(mixed.length, 19 * STRIDE)
  const last = mixed.slice(-STRIDE)
  assert.ok(Math.abs(last[0] + 146.13145) < 0.0001 && Math.abs(last[2] + 48.56345) < 0.0001)
  assert.ok(Math.abs(last[3] + 0.264936) < 0.00001 && Math.abs(last[10] - 0.866397) < 0.00001)
})

test('wide scrub can reach a paved edge in the next spatial cell', () => {
  const paved = drivewayMask(streets, [[-5999.2, 1, -5998, 1, -5998, 2, -5999.2, 2]])
  assert.equal(paved(-6000.2, 1.5, 0.63), false)
  assert.equal(paved(-6000.2, 1.5, 1.15), true)
})
