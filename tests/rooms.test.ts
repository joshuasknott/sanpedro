import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Batch } from '../src/world/batch.ts'
import { addressRooms, interiorMask, opening, windowProbes } from '../src/world/windows.ts'

test('sliding glass packs the metric opening per bay without altering adjoining plaster', () => {
  const batch = new Batch()
  // Three 2 m openings in two rows set at an angle. The next facade
  // is mirrored, painted, and shaded at ground level.
  batch.quad([0, 0, 0], [3.6, 0, 4.8], [3.6, 4.48, 4.8], [0, 4.48, 0], 0xffffff, 3, 2, 0, 512)
  batch.quad([3, 0, 4], [1, 0, 4], [1, 3.1, 4], [3, 3.1, 4], 0xffffff, 1, 1, 0, 16, 0.8, 1)
  batch.quad([1, 0, 3], [2.18, 0, 3], [2.18, 1.56, 3], [1, 1.56, 3], 0xffffff, 1, 1, 0, 560)
  const geo = batch.build()
  const original = geo.attributes.uv.array.slice()
  addressRooms(geo)
  const { roomAddress, wallRise, uv } = geo.attributes
  assert.deepEqual(uv.array, original)
  assert.ok(wallRise.array instanceof Uint16Array)
  for (let i = 0; i < 4; i++) {
    assert.equal(roomAddress.getX(i), roomAddress.getX(0))
    assert.equal(wallRise.getX(i), 100 + 256 * 112)
    assert.equal(wallRise.getX(i + 4), i < 2 ? 0 : 310)
    assert.equal(wallRise.getX(i + 8), 59 + 256 * 78)
  }
  geo.dispose()
})

test('the remaining light mask lines up with each shutter, shop and doorway', () => {
  const mask = interiorMask()
  const { data, width, height } = mask.image
  assert.equal(width, 960)
  assert.equal(height, 960)
  for (let i = 0; i < 36; i++) {
    const { left, y, w, h, stop } = opening(i)
    let visible = 0
    for (let v = 0; v < 160; v++) {
      const row = height - 1 - Math.floor(i / 6) * 160 - v
      for (let u = 0; u < 160; u++) {
        if (!data[row * width + (i % 6) * 160 + u]) continue
        const x = 2 * u + 1 - left,
          t = 2 * v + 1 - y
        if (x < 0 || x > w || t < Math.max(0, stop - 4) || t > h) assert.fail('Light outside opening ' + i)
        visible++
      }
    }
    if (stop >= h - 5) assert.equal(visible, 0, 'Light through a closed shutter')
    else assert.ok(visible > 50, 'Missing interior ' + i)
  }
  mask.dispose()
})

test('all four vertices sample the same, geographically nearest street panorama', () => {
  const batch = new Batch()
  assert.equal(windowProbes.length, 4)
  for (const { x, z } of windowProbes)
    batch.quad([x - 1, 1, z], [x + 1, 1, z], [x + 1, 3, z], [x - 1, 3, z], 0xffffff, 1, 1, 0, 512)
  const geo = batch.build()
  addressRooms(geo)
  const { roomAddress } = geo.attributes
  assert.ok(roomAddress.array instanceof Uint16Array)
  for (let i = 0; i < roomAddress.count; i++) assert.equal(roomAddress.getX(i) >>> 14, Math.floor(i / 4))
  geo.dispose()
})

for (const [name, count, size] of [
  ['rooms', 4, 256],
  ['street', 2, 512],
] as const)
  test(`${name} atlas fits ${count * count} square tiles of ${size} pixels`, () => {
    const img = readFileSync(new URL(`../public/art/${name}.webp`, import.meta.url))
    assert.equal(img.toString('ascii', 8, 12), 'WEBP')
    const extended = img.toString('ascii', 12, 16) === 'VP8X'
    const w = extended ? img.readUIntLE(24, 3) + 1 : img.readUInt16LE(26) & 16383
    const h = extended ? img.readUIntLE(27, 3) + 1 : img.readUInt16LE(28) & 16383
    assert.equal(w, count * size)
    assert.equal(h, count * size)
  })
