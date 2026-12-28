import assert from 'node:assert/strict'
import test from 'node:test'
import { basins } from '../src/estates/basins.ts'
import { Work } from '../src/estates/finishes.ts'
import { court, poolDetails, pools } from '../src/estates/pools.ts'
import { edges, inside } from '../src/math.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const active = pools(streets, [])

function basinAt(x: number, z: number, area: number) {
  const outlines = streets.data.pools.filter((p) => inside(x, z, p))
  assert.equal(outlines.length, 1)
  let twiceArea = 0
  edges(outlines[0], (a, b, c, d) => {
    twiceArea += a * d - b * c
  })
  assert.ok(Math.abs(Math.abs(twiceArea) / 2 - area) < 0.5)
  const hits = active.filter(({ ring }) =>
    inside(
      x,
      z,
      ring.flatMap((p) => [p.x, p.z]),
    ),
  )
  assert.equal(hits.length, 1)
  const pool = hits[0]
  const water = new Batch()
  court(streets, pool, new Work(), water)
  assert.equal(water.count, pool.ring.length - 2)
  assert.ok(pool.level! - 0.097 > streets.surface(x, z))
  return pool
}

test('only the Calle 14 rill and Calle 15 T pool interrupt mapped lawns in the fitted survey', () => {
  const rill = basinAt(-1414.96, 1140.72, 69.7)
  const tee = basinAt(-1427.21, 1235.16, 155.1)
  const onGrass = basins.filter(([x, z]) => streets.data.green.some((g) => inside(x, z, g)))
  assert.equal(onGrass.length, 2)
  for (const pool of [rill, tee]) {
    assert.ok(onGrass.some(([x, z]) => pool.ring.some((p) => p.x === x && p.z === z)))
  }
  const details = new Work()
  poolDetails(streets, rill, details)
  assert.equal(details.count, 0, 'no swimming ladder on the ornamental rill')
  assert.ok(!streets.data.pools.some((p) => inside(-1149.26, 1304.65, p)), 'keep the tennis court dry')
})

test('Calle 7C retains the large circle and fits its smaller neighbour separately', () => {
  const main = basinAt(-1289.45, 802.08, 120)
  const small = basinAt(-1287.05, 811.38, 33.5)
  assert.notEqual(main, small)
  assert.ok(main.ring.length >= 12 && small.ring.length >= 12)
  assert.ok(!streets.data.pools.some((p) => inside(-1287.63, 808.6, p)), 'dry seam between basins')
})
