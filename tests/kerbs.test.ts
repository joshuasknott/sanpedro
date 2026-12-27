import assert from 'node:assert/strict'
import test from 'node:test'
import { fitKerbs } from '../scripts/map/kerbs.ts'
import { loadMap } from '../scripts/map/placements.ts'
import { world } from '../src/azahar/site.ts'
import { groundTile } from '../src/world/ground.ts'
import { kerbWing } from '../src/world/kerbs.ts'
import mouths from '../src/world/kerbs.json' with { type: 'json' }
import { SurfaceIndex, TILE } from '../src/world/surface.ts'

const { streets, ground } = loadMap()
const flat = new SurfaceIndex(ground, () => 0)

test('fitted Baja driveways have a low lip, paired returns and a full-height inner footway', () => {
  assert.deepEqual(fitKerbs(streets), mouths)
  assert.ok(mouths.length > 100)
  for (const [x, z, dx, dz, half] of mouths) {
    const hit = { kind: 0 }
    function check(u: number, d: number, kind: number, height: number) {
      const y = flat.sample(x + dx * u + dz * d, z + dz * u - dx * d, hit)
      assert.equal(hit.kind, kind)
      assert.ok(Math.abs(y - height) < 0.00001, `${x},${z} at ${u},${d} = ${y}`)
    }
    for (const u of [-half, 0, half]) {
      check(u, -0.06, 1, 0)
      check(u, 0.06, 2, 0.0234)
      check(u, 0.65, 5, 0.0765)
      check(u, 1.36, 5, 0.135)
    }
    for (const side of [-1, 1]) {
      check(side * (half + kerbWing / 2), 0.06, 2, 0.0765)
      check(side * (half + kerbWing), 0.06, 2, 0.135)
    }
  }
})

test('the adjacent drives on Calle 14 share one continuous dropped kerb', () => {
  const cuts = mouths.filter(([x, z]) => Math.hypot(x + 1469.7, z - 989.7) < 8)
  assert.equal(cuts.length, 1)
  const [x, z, dx, dz, half] = cuts[0]
  assert.ok(half > 6.4 && half < 6.6)
  for (let u = -6.4; u <= 6.4; u += 0.05) {
    const y = flat.sample(x + u * dx + 0.06 * dz, z + u * dz - 0.06 * dx)
    assert.ok(Math.abs(y - 0.0234) < 0.00001)
  }
})

test('both wheel tracks cross the through plot without the original 135 mm step', () => {
  for (const [edge, v, side] of [
    [6.205, -5.84, 1],
    [-42, -6.915, -1],
  ]) {
    for (const offset of [-0.76, 0.76]) {
      let previous = 0
      for (let i = -30; i <= 155; i++) {
        const p = world(edge - side * i * 0.01, v + offset)
        const y = flat.sample(p.x, p.z)
        assert.ok(Math.abs(y - previous) < 0.022)
        previous = y
      }
      assert.equal(previous, 0.135)
    }
  }
})

test('streamed caps, walls and ramps agree with contact heights and retain the original asphalt', (t) => {
  let checked = 0,
    lips = 0,
    extra = 0
  for (let h = 0; h < ground.length; h += 4 + (ground[h + 2] + ground[h + 3]) * 3) {
    const x = ground[h],
      z = ground[h + 1]
    if (
      !mouths.some(([a, b, , , half]) => {
        const reach = half + kerbWing + 1.3
        return a >= x - reach && a < x + TILE + reach && b >= z - reach && b < z + TILE + reach
      })
    )
      continue
    const { position: p, kind, coords, elements: e } = groundTile(streets, ground, h)
    assert.ok(kind.length < 65536)
    extra += e.length / 3 - ground[h + 3]
    const start = h + 4 + 3 * ground[h + 2]
    const roads: number[] = []
    const base = new Map<string, number>()
    const top = new Map<string, number>()
    for (let i = 0; i < e.length; i += 3) {
      const a = e[i],
        b = e[i + 1],
        c = e[i + 2],
        k = kind[a] & 15
      if (k === 1) roads.push(a, b, c)
      if (k === 11) {
        for (const j of [a, b, c]) {
          const wall = coords[2 * j + 1] === 0 ? base : top
          wall.set(p[3 * j] + ',' + p[3 * j + 2], p[3 * j + 1])
        }
      }
      if (k !== 2 && k !== 5) continue
      const cx = (p[3 * a] + p[3 * b] + p[3 * c]) / 3,
        cy = (p[3 * a + 1] + p[3 * b + 1] + p[3 * c + 1]) / 3,
        cz = (p[3 * a + 2] + p[3 * b + 2] + p[3 * c + 2]) / 3
      assert.ok(Math.abs(streets.surface(cx, cz) - cy) < 0.0002)
      checked++
    }
    // Vertical faces are excluded from the contact index. Verify the
    // simulated lip also exists between coincident pairs of wall vertices.
    for (const [key, y] of top) {
      const step = y - base.get(key)!
      assert.ok(step > 0.014 && step < 0.136)
      if (step < 0.022) lips++
    }
    const expected: number[] = []
    for (let i = start; i < start + ground[h + 3] * 3; i += 3) {
      if (ground[h + 6 + ground[i] * 3] === 1) expected.push(ground[i], ground[i + 1], ground[i + 2])
    }
    assert.deepEqual(roads, expected)
  }
  assert.ok(lips >= 2 * mouths.length)
  assert.ok(extra > 0 && extra < 60 * mouths.length)
  t.diagnostic(
    `${mouths.length} driveways, ${lips} lowered wall pairs, ${checked} triangles checked, ${extra} extra`,
  )
})
