import assert from 'node:assert/strict'
import test from 'node:test'
import { basins } from '../src/estates/basins.ts'
import { Work } from '../src/estates/finishes.ts'
import { court, pools } from '../src/estates/pools.ts'
import { Collision, type Disc } from '../src/game/collision.ts'
import { edges, Grid, inside, mix } from '../src/math.ts'
import { parkFootprint } from '../src/parque/sites.ts'
import { passageClear } from '../src/pasaje/sites.ts'
import { puebloClearance } from '../src/pueblo/sites.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const solids: Disc[] = []
const active = pools(streets, solids)
const surveyed = new Map(basins.map(([x, z, width]) => [x + ',' + z, width]))
const fitted = active.filter(({ ring }) => ring.some(({ x, z }) => surveyed.has(x + ',' + z)))

test('surveyed pool keys resolve once in Town and the water mesh follows each ring', () => {
  assert.equal(surveyed.size, basins.length)
  assert.equal(fitted.length, basins.length)
  assert.ok(fitted.length > 200)
  const keys = new Set(streets.data.pools.map(([x, z]) => x + ',' + z))
  assert.equal(keys.size, streets.data.pools.length)
  for (const key of surveyed.keys()) assert.ok(keys.has(key), key)

  for (const pool of fitted) {
    const anchor = pool.ring.find(({ x, z }) => surveyed.has(x + ',' + z))!
    assert.equal(pool.width, surveyed.get(anchor.x + ',' + anchor.z))
    const water = new Batch()
    court(streets, pool, new Work(), water)
    assert.equal(water.count, pool.ring.length - 2)
    assert.ok(Number.isFinite(pool.level))
  }
})

test('Calle 16 retains both curved pools while the hotel keeps its bespoke water', () => {
  const at = (x: number, z: number) =>
    active.filter(({ ring }) =>
      inside(
        x,
        z,
        ring.flatMap((p) => [p.x, p.z]),
      ),
    )
  for (const [x, z] of [
    [-1270, 1144],
    [-1243, 1130],
  ]) {
    const hits = at(x, z)
    assert.equal(hits.length, 1)
    assert.ok(fitted.includes(hits[0]) && hits[0].ring.length > 6)
  }
  assert.equal(at(-1334, 1920).length, 0)
})

test('fitted decks clear buildings, neighbouring decks and public passages, with continuous collision rings', () => {
  const decks = new Grid<number[]>(24)
  const outlines = active.map(({ ring, width }) => {
    const p = ring.flatMap(({ x, z, nx, nz }) => [x + nx * width, z + nz * width])
    const xs = p.filter((_, i) => i % 2 === 0)
    const zs = p.filter((_, i) => i % 2 === 1)
    decks.add(Math.min(...xs), Math.min(...zs), p, 0, Math.max(...xs), Math.max(...zs))
    return p
  })
  const physics = new Collision(streets)
  physics.add(solids)
  for (const pool of fitted) {
    const p = outlines[active.indexOf(pool)]
    edges(p, (a, b, c, d) => {
      const n = Math.ceil(Math.hypot(c - a, d - b) / 0.25)
      for (let i = 0; i < n; i++) {
        const x = mix(a, c, i / n)
        const z = mix(b, d, i / n)
        assert.ok(!streets.inBuilding(x, z))
        assert.ok(!parkFootprint(x, z) && !passageClear(x, z) && !puebloClearance(x, z))
        assert.ok(!decks.at(x, z).some((other) => p !== other && inside(x, z, other)))
      }
    })
    // The discs run inside the skirt. Test the entire line of centres,
    // including the mitred bends on kidney-shaped and stepped pools.
    const inset = pool.width - Math.min(pool.width, 0.72)
    const barrier = pool.ring.flatMap(({ x, z, nx, nz }) => [x + nx * inset, z + nz * inset])
    edges(barrier, (a, b, c, d) => {
      const n = Math.ceil(Math.hypot(c - a, d - b) / 0.25)
      for (let i = 0; i < n; i++) assert.ok(physics.test(mix(a, c, i / n), mix(b, d, i / n), 0.01))
    })
  }
})
