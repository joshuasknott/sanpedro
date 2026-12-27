import assert from 'node:assert/strict'
import test from 'node:test'
import { RedFormat } from 'three'
import { island, mainPool, smallPool } from '../src/azahar/basins.ts'
import { waterline } from '../src/azahar/waterline.ts'

test('the teak and water share a continuous rim around both basins, steps and palm island', () => {
  const map = waterline()
  const { data, width, height } = map.image
  assert.equal(map.format, RedFormat)
  assert.equal(data.length, width * height)
  assert.ok(data.length <= 128 * 1024)
  const at = (x: number, z: number) =>
    (Number(data[Math.floor(((z - 12) * height) / 16) * width + Math.floor(((x + 30) * width) / 32)]) * 1.6) / 255
  for (const path of [mainPool, smallPool]) {
    for (let i = 0, j = path.length - 2; i < path.length; j = i, i += 2) {
      for (let t = 0; t < 1; t += 0.125) {
        const x = path[j] + t * (path[i] - path[j])
        const z = path[j + 1] + t * (path[i + 1] - path[j + 1])
        assert.ok(at(x, z) < 0.05, `rim missing at ${x},${z}`)
      }
    }
  }
  for (let i = 0; i < 64; i++) {
    const a = (i * Math.PI) / 32
    assert.ok(at(island.x + Math.cos(a) * island.r, island.z + Math.sin(a) * island.r) < 0.05)
  }
  for (const offset of [-0.62, -0.29, 0.12, 0.47, 0.91, 1.2]) {
    assert.ok(Math.abs(at(-4, 22.02 + offset) - Math.abs(offset)) < 0.04)
  }
  assert.equal(at(-20, 21), 1.6)
  assert.equal(at(-29, 14), 1.6)
  map.dispose()
})
