import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formerPool } from '../src/estates/aerial-pools.ts'
import { Collision } from '../src/game/collision.ts'
import { centroid } from '../src/math.ts'
import { replacesBuilding } from '../src/heritage/shells.ts'
import type { Town } from '../src/world/town.ts'
import { data, loadStreets } from './fixture.ts'

const streets = loadStreets()
const collision = new Collision(streets)

test('the lot index uses the same ordered buildings as the production bake', () => {
  const source = JSON.parse(data('town.json').toString('utf8')) as Town
  const kept = source.buildings.filter((b) => {
    const { x, z } = centroid(b.slice(2))
    return !replacesBuilding(x, z)
  })
  assert.equal(source.buildings.length - kept.length, 17)
  assert.deepEqual(streets.buildingSlots, kept)
  // The former shell was a swimming pool. It retains its seed slot,
  // but neither navigation nor the placement baker should see a roof.
  assert.equal(kept.filter(formerPool).length, 1)
  assert.deepEqual(
    streets.data.buildings,
    kept.filter((b) => !formerPool(b)),
  )
})

// Each witness crosses a former wall from open ground into the old footprint.
// Test the camera/parcel index as well as car and walker collision edges.
for (const [place, witnesses] of [
  [
    'Calle 4 opposite Calle 16',
    [
      [-1462, 902, -1481.46, 903.27],
      [-1443, 891, -1454.3, 890.72],
    ],
  ],
  [
    'the coastal plot east of the golf path',
    [
      [-925, 1515, -932.05, 1516.37],
      [-934, 1554, -913.6, 1551.17],
      [-931, 1538, -933.85, 1540.58],
    ],
  ],
] as const) {
  test(`the cleared land at ${place} has no phantom walls`, () => {
    for (const [x, z, wx, wz] of witnesses) {
      assert.equal(streets.inBuilding(x, z), false, `roof at ${x}, ${z}`)
      for (const radius of [0.39, 1.02])
        assert.equal(collision.test(wx, wz, radius, false), undefined, `edge at ${wx}, ${wz}`)
    }
  })
}
