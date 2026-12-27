import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Texture } from 'three'
import { nursery, STRIDE } from '../src/groundcover/sites.ts'
import { gardenClearance } from '../src/playa/gardenSite.ts'
import { gardenLayout } from '../src/playa/grounds.ts'
import type { Assets } from '../src/world/assets.ts'
import { data, loadStreets } from './fixture.ts'

const streets = loadStreets()

test('the garden mask follows the paving, mitres, driveway and planting rims', () => {
  const { root, plants } = gardenLayout(streets, new Texture(), new Texture())
  const paths = root.children.at(-1)
  assert.ok(paths instanceof Mesh)
  const p = paths.geometry.attributes.position
  const index = paths.geometry.index!.array
  for (let i = 0; i < p.count; i++) assert.ok(gardenClearance(p.getX(i), p.getZ(i), 0))
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i],
      b = index[i + 1],
      c = index[i + 2]
    const x = (p.getX(a) + p.getX(b) + p.getX(c)) / 3
    const z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3
    assert.ok(gardenClearance(x, z, 0))
  }
  for (const { x, z } of plants) assert.ok(gardenClearance(x, z, 0))
  assert.ok(gardenClearance(-1257.93, 1700.05, 0)) // stepped lobby
  assert.ok(!gardenClearance(-1319.2, 1750.4, 0.4)) // island inside the flare
  assert.ok(!gardenClearance(-1212, 1689, 0.4)) // open lawn
})

test('Calle 10 excludes overlapping tufts after drawing their random attributes', () => {
  const grow = nursery({ streets, fairways: new Uint8Array(data('fairways.bin')).buffer } as Assets)
  // A stem just off the gate path still sweeps over the edge.
  assert.ok(!gardenClearance(-1341.238, 1748.63, 0))
  assert.ok(gardenClearance(-1341.238, 1748.63, 0.37))
  const mixed = grow(-336, 437)
  for (let i = 0; i < mixed.length; i += STRIDE) {
    assert.ok(!gardenClearance(mixed[i], mixed[i + 2], mixed[i + 7] * 0.72 + 0.025))
  }
  // The last flower on the verge follows several rejected clumps. Its
  // position, yaw and tint must match the original seeded sequence.
  const last = mixed.slice(-STRIDE)
  assert.ok(Math.abs(last[0] + 1341.8766) < 0.001 && Math.abs(last[2] - 1748.8381) < 0.001)
  assert.ok(Math.abs(last[3] + 0.747374) < 0.00001 && Math.abs(last[10] - 1.022955) < 0.00001)
  assert.equal(grow(-333, 437).length, 0) // across the asphalt apron
})
