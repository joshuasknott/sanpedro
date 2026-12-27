import assert from 'node:assert/strict'
import test from 'node:test'
import { world } from '../src/azahar/site.ts'
import { Footfalls, foley } from '../src/sound/foley.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
streets.nearest = () => assert.fail('Footsteps must not search the road network')

// Put the first heel strike at the requested map coordinate.
function strike(x: number, z: number) {
  const feet = new Footfalls()
  const frame = { x, z, speed: 2.3, walking: true, time: 1, relocation: 0, deck: undefined, streets }
  for (let i = 4; i > 0; i--)
    assert.equal(feet.update({ ...frame, time: 1 - i / 16, z: z - (frame.speed * i) / 16 }), undefined)
  const hit = feet.update(frame)
  assert.ok(hit && typeof hit !== 'string')
  return hit
}

function render(hit: ReturnType<typeof strike>) {
  const bursts: number[][] = [],
    tones: number[][] = []
  foley()(
    {
      burst: (...args: number[]) => bursts.push(args),
      tone: (...args: number[]) => tones.push(args),
    },
    0,
    hit,
  )
  return { bursts, tones }
}

test('compacted centre, loose shoulders and connecting pavements at the Calle 6A fork', () => {
  const x = -560.46 + 46.87 / 10,
    z = 1416.85 - 29.6 / 10
  const core = strike(x, z),
    shoulder = strike(x + 0.51, z + 0.81)
  assert.equal(core.surface, 'sand')
  assert.equal(core.packing, 1)
  assert.equal(shoulder.packing, 0)
  for (const [px, pz] of [
    [-558, 1412],
    [-550, 1403.9],
    [-544.6, 1399.24],
  ]) {
    const access = strike(px, pz)
    assert.equal(access.surface, 'sand')
    assert.equal(access.packing, 0)
  }
  const a = render(core),
    b = render(shoulder)
  assert.ok(a.bursts[0][2] > b.bursts[0][2])
  assert.ok(a.bursts[2][1] < b.bursts[2][1] && a.bursts[2][4] < b.bursts[2][4])
  assert.deepEqual(a.tones, [])
  for (const [sx, sz] of [
    [-1527.12, 2060.12],
    [-1516.75, 2083.38],
    [-1211.29, 1857.34],
    [-942.86, 1665.72],
    [-462.27, 1349.5],
  ]) {
    assert.equal(strike(sx, sz).packing, 1)
  }
  for (const [px, pz] of [
    [-542.3, 1397.25],
    [-1119.8, 1778],
    [-1023, 1702],
    [-40.6, 978.9],
    [-42.5, 980.94],
    [53.15, 873.71],
  ]) {
    assert.equal(strike(px, pz).surface, 'asphalt')
  }
})

test('each three-metre beach access rings on timber, with sand immediately beside it', () => {
  for (const [x, z, a] of [
    [-1483.41, 2114.12, -1.101],
    [-1117.7, 1781.5, -0.532],
    [-1061, 1731.5, -0.595],
  ]) {
    const at = (u: number) => strike(x + Math.cos(a) * u - Math.sin(a) * 21, z + Math.sin(a) * u + Math.cos(a) * 21)
    for (const side of [-1, 1]) {
      const planks = at(side * 1.4),
        sand = at(side * 1.6)
      assert.equal(planks.surface, 'bridge')
      assert.equal(render(planks).tones.length, 1)
      assert.equal(sand.surface, 'sand')
      assert.equal(render(sand).tones.length, 0)
    }
  }
  assert.equal(strike(-288.29, 1141.7).surface, 'bridge')
})

test('Azahar court, entry bridge, stone loggia, teak deck and lawn retain their overlays', () => {
  const at = (u: number, v: number) => {
    const { x, z } = world(u, v)
    return strike(x, z).surface
  }
  assert.equal(at(-39, -7), 'asphalt')
  assert.equal(at(3, -6.4), 'asphalt')
  assert.equal(at(-8.75, -2.76), 'bridge')
  assert.equal(at(-18.34, 13.27), 'asphalt')
  assert.equal(at(-28.89, 22.67), 'bridge')
  assert.equal(at(1.55, 19), 'ground')
})
