import assert from 'node:assert/strict'
import test from 'node:test'
import { layout } from '../src/estates/layout.ts'
import { pools } from '../src/estates/pools.ts'
import { inside } from '../src/math.ts'
import { loadStreets } from './fixture.ts'

test('the four gardens at the Calle 7 turn have distinct, correctly facing entrances and waterlines', () => {
  const streets = loadStreets()
  const gates = layout([]).flatMap(({ gate }) => (gate ? [gate] : []))
  const courts = pools(streets, [])
  // Approximate centres from the orthophoto. The fourth drive turns the corner.
  for (const [i, [gx, gz, x, z, area]] of [
    [-1153.6, 817.2, -1096.8, 801.1, 137],
    [-1121.2, 846.6, -1100, 849.6, 86],
    [-1094.4, 870.9, -1070.8, 876.7, 73],
    [-1025, 867.8, -1052.3, 896.8, 87],
  ].entries()) {
    const openings = gates.filter((g) => Math.hypot(g.x - gx, g.z - gz) < 2)
    assert.equal(openings.length, 1)
    const g = openings[0]
    const road = streets.nearest(g.x, g.z)!
    assert.equal(road.segment.road.name, i === 3 ? 'Calle 7D' : 'Calle 7')
    assert.ok((road.z - g.z) * g.ux - (road.x - g.x) * g.uz > 5)
    for (let d = 0; d < g.depth; d += 0.5) {
      const u = g.x + g.uz * d,
        v = g.z - g.ux * d
      assert.ok(!streets.data.pools.some((p) => inside(u, v, p)))
    }
    const matches = courts.filter((p) =>
      inside(
        x,
        z,
        p.ring.flatMap((c) => [c.x, c.z]),
      ),
    )
    assert.equal(matches.length, 1)
    const { ring } = matches[0]
    const actual = ring.reduce((sum, a, j) => {
      const b = ring[(j + 1) % ring.length]
      return sum + (a.x * b.z - b.x * a.z) / 2
    }, 0)
    assert.ok(Math.abs(actual - area) < 1)
    assert.ok(!streets.data.buildings.some((b) => inside(x, z, b.slice(2))))
  }
})
