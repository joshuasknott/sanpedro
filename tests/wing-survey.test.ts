import assert from 'node:assert/strict'
import test from 'node:test'
import { houses } from '../scripts/map/wing-survey.ts'
import { fronts, profiles } from '../src/estates/fronts.ts'
import { frontage, layout, type Solid } from '../src/estates/layout.ts'
import { pools } from '../src/estates/pools.ts'
import { hip } from '../src/villas/hip.ts'
import approaches from '../src/villas/approaches.json' with { type: 'json' }
import wings from '../src/villas/wings.json' with { type: 'json' }
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const homes = new Map([...houses(streets)].map((h) => [h.key, h]))

test('clay hints select individual exposed plates with valid shallow hips', () => {
  for (const [key, indices] of Object.entries(wings)) {
    const house = homes.get(key)
    assert.ok(house && [1, 2, 3].includes(house.tone), key)
    assert.ok(indices.length && new Set(indices).size === indices.length, key)
    for (const i of indices) {
      const tier = house.tiers?.[i]
      assert.ok(tier?.lower && hip(tier.p, 3.85), key)
    }
  }
  // Keep the first terrace on one three-storey villa and skip the separately
  // capped top wing in the other. Tier index is not the storey number.
  assert.deepEqual(wings['101140,109520'], [1])
  assert.deepEqual(wings['109110,154200'], [0, 2])
  assert.deepEqual(wings['127490,110770'], [0])
  for (const wing of ['94460,91595', '93695,93170']) assert.ok(!(wing in wings))
})

test('preferred door bays have a clear metre-wide approach to a surveyed gate', () => {
  const solids: Solid[] = []
  layout(solids)
  pools(streets, solids)
  const gates = profiles.flatMap((_, i) => {
    const g = frontage(fronts.length - profiles.length + i)?.gate
    return g ? [{ x: g.x + g.uz * (g.inset + 1), z: g.z - g.ux * (g.inset + 1) }] : []
  })
  for (const [key, id] of Object.entries(approaches)) {
    const h = homes.get(key)
    const door = h?.doors.find((d) => d.id === id)
    assert.ok(door && h?.entry !== id, key)
    const { x, z, nx, nz } = door
    const near = solids.filter((s) => Math.hypot(x - s.x, z - s.z) < 28)
    function clear(a: number, b: number, u: number, v: number) {
      const length = Math.hypot(u - a, v - b)
      const steps = Math.ceil(length / 0.2)
      for (let i = 1; i <= steps; i++) {
        const px = a + ((u - a) * i) / steps,
          pz = b + ((v - b) * i) / steps
        if (near.some((s) => Math.hypot(px - s.x, pz - s.z) < s.r + 0.5)) return false
        for (const d of [-0.5, 0, 0.5]) {
          if (streets.inBuilding(px + (d * (v - b)) / length, pz - (d * (u - a)) / length)) return false
        }
      }
      return true
    }
    const a = x + nx * 1.5,
      b = z + nz * 1.5
    assert.ok(clear(x, z, a, b), key)
    assert.ok(
      gates.some((g) => {
        const length = Math.hypot(g.x - x, g.z - z)
        return length <= 25 && (g.x - x) * nx + (g.z - z) * nz >= length * 0.7 && clear(a, b, g.x, g.z)
      }),
      key,
    )
  }
  assert.equal(approaches['127490,110770'], 2) // Calle 16
  assert.equal(approaches['112775,112085'], 36) // Calle 7C bend
  assert.equal(approaches['129930,125645'], 2) // Calle 14B
  // Multiple residential records on 9A and 7E, no fitted gate on 7C,
  // and a clear existing route beside the pool on 7A.
  for (const key of ['149495,199735', '77965,119020', '118190,100170', '116560,92655'])
    assert.ok(!(key in approaches))
})
