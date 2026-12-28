import assert from 'node:assert/strict'
import test from 'node:test'
import { withAerialPools } from '../src/estates/aerial-pools.ts'
import { basins } from '../src/estates/basins.ts'
import { Work } from '../src/estates/finishes.ts'
import { court, pools, poolTerraces } from '../src/estates/pools.ts'
import { Collision, type Disc } from '../src/game/collision.ts'
import { edges, inside, mix } from '../src/math.ts'
import { Batch } from '../src/world/batch.ts'
import { data, loadStreets, town } from './fixture.ts'

const streets = loadStreets()
const sites = [
  [-1630.26, 1197.83, 107.3],
  [-638.83, 1105.98, 15.6],
  [-617.45, 1111.75, 31.3],
  [-608.78, 1110.76, 29.2],
  [-1001.81, 1043.95, 84],
]

test('Calle 4C, Calle 3 and Calle 7C pools follow their own host footprints and survive a map reload exactly once', () => {
  const source: number[][] = JSON.parse(data('town.json').toString()).pools
  const { buildings, pools } = streets.data
  for (const [x, z] of sites) {
    assert.ok(!source.some((p) => inside(x, z, p)))
    const hits = pools.filter((p) => inside(x, z, p))
    assert.equal(hits.length, 1)
    assert.ok(!basins.some(([a, b]) => a === hits[0][0] && b === hits[0][1]))
  }
  assert.deepEqual(withAerialPools(structuredClone(pools), buildings), pools)
  assert.equal(town([]).data.pools.length, 0)
  for (const [x, z, count] of [
    [-1634.25, 1183.15, 1],
    [-660.19, 1063.82, 3],
    [-1015.89, 1039.14, 1],
  ]) {
    const host = buildings.filter((b) => b[2] === x && b[3] === z)
    assert.equal(town([], host).data.pools.length, count)
  }
})

test('the former pool stays in survey order without a building in the water', () => {
  assert.ok(streets.buildingSlots.some((b) => b[2] === -1002.15 && b[3] === 1039.75))
  assert.ok(!streets.data.buildings.some((b) => b[2] === -1002.15 && b[3] === 1039.75))
  assert.ok(!streets.inBuilding(-1001.81, 1043.95))
  assert.ok(streets.data.buildings.some((b) => b[2] === -1015.89 && b[3] === 1039.14))
})

test('the five aerial basins have dry surrounds, continuous collision and level water above ground', () => {
  const solids: Disc[] = []
  const active = pools(streets, solids)
  const rims = poolTerraces(streets)
  const physics = new Collision(streets)
  physics.add(solids)
  for (const [x, z, area] of sites) {
    const hits = rims.filter((p) => inside(x, z, p))
    assert.equal(hits.length, 1)
    const rim = hits[0]
    const pool = active[rims.indexOf(rim)]
    const water = new Batch()
    court(streets, pool, new Work(), water)
    assert.equal(water.count, pool.ring.length - 2)
    const outline = pool.ring.flatMap((v) => [v.x, v.z])
    let twiceArea = 0
    edges(outline, (a, b, c, d) => {
      twiceArea += a * d - b * c
      const n = Math.ceil(Math.hypot(c - a, d - b) / 0.25)
      for (let i = 0; i < n; i++) {
        const u = mix(a, c, i / n)
        const v = mix(b, d, i / n)
        assert.ok(physics.test(u, v, 0.01))
        assert.ok(pool.level! - 0.097 > streets.surface(u, v))
      }
    })
    assert.ok(Math.abs(twiceArea / 2 - area) < 0.5)
    edges(rim, (a, b) => {
      assert.ok(!streets.inBuilding(a, b))
      assert.ok(!rims.some((other) => other !== rim && inside(a, b, other)))
    })
  }
})
