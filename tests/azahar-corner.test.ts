import assert from 'node:assert/strict'
import test from 'node:test'
import { frontage } from '../src/azahar/frontage.ts'
import { angle, east, local, northCorner, northPier, south } from '../src/azahar/site.ts'
import { GardenVisit } from '../src/azahar/visit.ts'
import { Work } from '../src/estates/finishes.ts'
import { layout } from '../src/estates/layout.ts'
import { walls } from '../src/estates/walls.ts'
import { Site } from '../src/heritage/site.ts'
import { Grid } from '../src/math.ts'
import { loadStreets } from './fixture.ts'

test('the northern garden and the portal share one uninterrupted bay of railings', () => {
  const streets = loadStreets()
  const plot = layout([]).find(({ points }) => points[0].x === northCorner.x && points[0].z === northCorner.z)!
  assert.equal(plot.style.frontage, 'pyramids')
  const site = new Site(streets, [], 'Gate', east, south, 54, angle)
  frontage(site, new GardenVisit(new Grid(12)))
  const bay = site.lime.build().getAttribute('position')
  let ends = 0
  for (let i = 0; i < bay.count; i++) {
    const x = bay.getX(i),
      z = bay.getZ(i)
    if (Math.abs(x - northPier.x) < 0.19 && Math.abs(z - northPier.z) < 0.005) ends++
  }
  assert.ok(ends > 0, 'masonry must reach the first separate pier')
  const first = site.fine.build().getAttribute('position')
  const corner = local(northCorner.x, northCorner.z)
  let spikes = 0
  for (let i = 0; i < first.count; i++) {
    const z = first.getZ(i),
      x = first.getX(i)
    if (Math.abs(x - 3.2) < 0.1 && z < corner.z && z > northPier.z && first.getY(i) > site.ground(x, z) + 1.75)
      spikes++
  }
  assert.ok(spikes > 30, 'ironwork must cross the cadastral join')
  for (const fine of [false, true]) {
    const work = new Work()
    walls(streets, plot, work, fine)
    const p = work.build().getAttribute('position')
    let last = -Infinity
    for (let i = 0; i < p.count; i++) {
      const v = local(p.getX(i), p.getZ(i))
      last = Math.max(last, v.z)
    }
    assert.ok(
      last <= northPier.z + 0.27 && last >= northPier.z - 0.27,
      'adjoining masonry terminates at the same pier',
    )
  }
})
