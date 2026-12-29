import assert from 'node:assert/strict'
import test from 'node:test'
import { LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping } from 'three'
import { rippleField } from '../src/world/swell.ts'

test('sea ripples reuse one deterministic tile of linear data after a graphics reset', () => {
  const map = rippleField()
  assert.equal(map.image.width, 256)
  assert.equal(map.image.height, 256)
  assert.equal(map.image.data.byteLength, 256 * 256 * 4)
  assert.equal(map.wrapS, RepeatWrapping)
  assert.equal(map.wrapT, RepeatWrapping)
  assert.equal(map.colorSpace, NoColorSpace)
  assert.equal(map.premultiplyAlpha, false)
  assert.equal(map.generateMipmaps, true)
  assert.equal(map.minFilter, LinearMipmapLinearFilter)
  assert.deepEqual(map.image.data, rippleField().image.data)
})

test('filtered ripple samples recover the slope variance lost as a pixel covers more sea', () => {
  const { data, width, height } = rippleField().image
  let previous = -Infinity
  for (const size of [1, 4, 16, 64, 256]) {
    let missing = 0
    const count = size * size
    for (let y = 0; y < height; y += size) {
      for (let x = 0; x < width; x += size) {
        let sx = 0,
          sz = 0,
          alpha = 0,
          energy = 0
        for (let j = y; j < y + size; j++) {
          for (let i = x; i < x + size; i++) {
            const k = 4 * (j * width + i)
            const dx = data[k] / 255 - 0.5
            const dz = data[k + 1] / 255 - 0.5
            sx += dx
            sz += dz
            alpha += data[k + 3] / 255
            energy += dx * dx + dz * dz
          }
        }
        // A box filter averages all four channels before the shader runs.
        // Half an 8-bit step in the double-energy channel bounds the error.
        const resolved = (sx * sx + sz * sz) / (count * count)
        const variance = alpha / (2 * count) - resolved
        assert.ok(Math.abs(resolved + variance - energy / count) <= 0.25 / 255)
        missing += variance * count
      }
    }
    const mean = missing / (width * height)
    assert.ok(mean > previous)
    previous = mean
  }
})
