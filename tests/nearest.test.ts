import { strict as assert } from 'node:assert'
import test from 'node:test'
import { project } from '../src/world/town.ts'
import type { Snap, Streets } from '../src/world/town.ts'
import { loadStreets, road, town } from './fixture.ts'

function check(streets: Streets, x: number, z: number, global = false) {
  const list = global ? streets.segments : streets.roads.at(x, z)
  for (const includeService of [true, false]) {
    let expected: Snap | undefined
    for (const s of list) {
      if (!includeService && s.road.rank === 0) continue
      const snap = project(s, x, z)
      if (!expected || snap.edge < expected.edge) expected = snap
    }
    const nearest = streets.nearest(x, z, includeService, global)
    assert.equal(nearest?.segment, expected?.segment)
    assert.deepEqual(nearest, expected)
  }
}

test('edge search respects service roads, unequal widths, ties and remote recovery', () => {
  const service = { ...road([-12, 0, 12, 0], false, 'Service', 4), rank: 0 as const }
  const wide = road([-12, 3, 12, 3], false, 'Avenue', 10)
  const streets = town([service, wide, road([-12, 3, 12, 3], false, 'Tie', 10)])
  for (const z of [-1e-11, 0, 1e-11, 0.25, 3, 50]) check(streets, 0, z)
  check(streets, 1803, -298, true)
  assert.equal(streets.nearest(0, 0)?.segment.road.name, 'Service')
  assert.equal(streets.nearest(0, 0.25)?.segment.road.name, 'Avenue')
})

test('the optimized lookup matches full projection on surveyed kerbs and junctions', () => {
  const streets = loadStreets()
  for (let i = 0; i < streets.segments.length; i += 11) {
    const s = streets.segments[i]
    check(streets, s.x, s.z)
    check(
      streets,
      s.x + s.dx * s.length * 0.38 - s.dz * s.road.width * 0.5,
      s.z + s.dz * s.length * 0.38 + s.dx * s.road.width * 0.5,
    )
  }
})
