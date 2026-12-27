import assert from 'node:assert/strict'
import test from 'node:test'
import { finish, Work } from '../src/estates/finishes.ts'
import { fronts } from '../src/estates/fronts.ts'
import { frontage, layout, type Plot } from '../src/estates/layout.ts'
import { masonry } from '../src/estates/masonry.ts'
import { pools } from '../src/estates/pools.ts'
import { walls } from '../src/estates/walls.ts'
import { distance, inside } from '../src/math.ts'
import { loadStreets } from './fixture.ts'

const plots = layout([])
const plans = fronts.flatMap((_, i) => frontage(i) ?? [])
const at = (key: number) => plots.filter((_, i) => plans[i].surveyed?.[0] === key && plans[i].surveyed![1] > 0)

function structure(plot: Plot) {
  const { style, trim } = plot.wall!
  const { cabinet, ...facing } = trim
  return { height: style.height, wall: style.wall, base: style.base, ...facing }
}

test('only connected surveyed walls share a finish, with entrances and local fittings left intact', () => {
  assert.equal(plans.length, plots.length)
  assert.equal(at(53967).length, 0)
  let joints = 0
  for (const [i, p] of plots.entries()) {
    const { gate, style, surveyed } = plans[i]
    assert.deepEqual(p.gate, gate)
    assert.deepEqual(p.style, style)
    if (!surveyed || p.boundary || style.frontage || style.crossing || style.court) {
      assert.equal(p.wall, undefined)
      continue
    }
    const adjoining = at(surveyed[0]).filter(
      (q) =>
        q !== p &&
        (distance(p.points.at(-1)!, q.points[0]) < 0.25 || distance(q.points.at(-1)!, p.points[0]) < 0.25),
    )
    if (!adjoining.length) {
      assert.equal(p.wall, undefined)
      continue
    }
    assert.equal(p.wall!.trim.cabinet, masonry(p).cabinet)
    if (gate) assert.ok(p.wall!.style.height < gate.height)
    for (const q of adjoining) {
      assert.deepEqual(structure(p), structure(q), String(surveyed[0]))
      joints++
    }
  }
  assert.ok(joints / 2 >= 55)
})

test('the pool walls and paired Calle 16 entrances keep the dominant masonry and coping', () => {
  const rear = at(33461).find((p) => p.points[0].x === -1282.84)!
  assert.equal(structure(rear).stone, finish.stone)
  assert.ok(structure(rear).height > 1.6)
  const pair = at(30188).filter((p) => p.gate)
  assert.equal(pair.length, 2)
  assert.ok(pair.every((p) => structure(p).pitched && structure(p).height > 1.3 && structure(p).base === 'ashlar'))
  for (const key of [13574, 46353, 1950, 62579]) {
    const runs = at(key).filter((p) => p.wall)
    assert.ok(runs.length >= 2)
    for (const p of runs) {
      assert.equal(structure(p).screen, 0)
      assert.equal(structure(p).pitched, key !== 62579)
    }
  }
  const centre = at(1950).find((p) => p.points[0].x === -1174.97)!
  assert.equal(centre.wall!.style.hedge, 0)
})

test('only the short 7C return gains a hedge and its bed clears the fitted terrace', () => {
  const added = plots.filter((p) => p.wall?.style.hedge && !p.style.hedge)
  assert.equal(added.length, 1)
  const [end] = added
  assert.ok(at(46353).includes(end))
  const streets = loadStreets()
  const basin = pools(streets, []).find((p) => p.ring.some((q) => q.x === -1168.93 && q.z === 1006.68))!
  const deck = basin.ring.flatMap((p) => [p.x + p.nx * basin.width, p.z + p.nz * basin.width])
  for (const fine of [false, true]) {
    const work = new Work()
    walls(streets, end, work, fine)
    const geometry = work.build()
    const pos = geometry.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      assert.ok(!inside(pos.getX(i), pos.getZ(i), deck))
    }
    geometry.dispose()
  }
})
