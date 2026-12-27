import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Scene } from 'three'
import { encodeRelief } from '../scripts/map/placements.ts'
import { clamp, TAU } from '../src/math.ts'
import type { Assets } from '../src/world/assets.ts'
import { Horizon } from '../src/world/horizon.ts'
import { decodeRelief } from '../src/world/relief.ts'
import { Streets } from '../src/world/town.ts'
import { data, town } from './fixture.ts'

test('packed relief preserves signed terrain, slopes and every mountain vertex', async (t) => {
  const packed = await encodeRelief()
  t.diagnostic(`Packed relief: ${packed.length} bytes`)
  assert.ok(packed.length < 300_000)
  const stream = new Response(packed).body!.pipeThrough(new DecompressionStream('gzip'))
  const buffer = await new Response(stream).arrayBuffer()
  assert.throws(() => decodeRelief(buffer.slice(0, -2)), /length/)
  const { altitude, region, sierra } = decodeRelief(buffer)
  assert.equal(altitude.length, 641 * 621)
  assert.equal(region.length, 297 * 277)
  assert.equal(sierra.length, 46 * 450)
  assert.ok(altitude.some((h) => h < 0))
  const original = town([])
  original.terrain.set(new Int16Array(Uint8Array.from(data('altitude.bin')).buffer))
  assert.deepEqual(altitude, original.terrain)
  assert.deepEqual(region, new Uint16Array(Uint8Array.from(data('region.bin')).buffer))

  const streets = new Streets(original.data, altitude)
  for (const [x, z] of [
    [-2514, -1186],
    [-314, 117],
    [250, 1820],
  ]) {
    for (let i = 0; i < 16; i++) {
      const dx = 1.5 * Math.sin((i * TAU) / 16)
      const dz = 1.5 * Math.cos((i * TAU) / 16)
      const angle = (s: Streets) => Math.atan((s.height(x - dx, z - dz) - s.height(x + dx, z + dz)) / 3)
      assert.equal(angle(streets), angle(original))
    }
  }

  // Check the actual mesh against the former full-grid indexing, including the rounded radial steps.
  const full = data('sierra.bin')
  assert.equal(full.length, 92 * 900 * 2)
  const scene = new Scene()
  new Horizon(scene, { streets, region, sierra, textures: {} } as Assets)
  const mountains = scene.children.find(
    (m) => m instanceof Mesh && m.geometry.getAttribute('position').count === 46 * 450,
  )
  assert.ok(mountains instanceof Mesh)
  const p = mountains.geometry.getAttribute('position')
  for (let j = 0; j < 46; j++) {
    const ring = Math.round((j * 91) / 45)
    const r = 900 * Math.pow(19000 / 900, ring / 91)
    for (let i = 0; i < 450; i++) {
      const k = j * 450 + i
      const h = full.readUInt16LE(2 * (ring * 900 + i * 2))
      assert.equal(sierra[k], h)
      const angle = (i * TAU) / 450
      const y = h * (1 + 0.057 * clamp((r - 4500) / 3600)) - 8 - 180 * (1 - clamp((r - 4200) / 2550))
      assert.equal(p.getX(k), Math.fround(Math.sin(angle) * r))
      assert.equal(p.getY(k), Math.fround(y))
      assert.equal(p.getZ(k), Math.fround(-Math.cos(angle) * r))
    }
  }
})
