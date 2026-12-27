import assert from 'node:assert/strict'
import test from 'node:test'
import { commonSamples } from '../src/view/samples.ts'

test('multisampling uses a common count even when the driver rounds colour and depth differently', () => {
  assert.deepEqual(commonSamples(Int32Array.of(4), Int32Array.of(2, 4), 4), { standard: 4, ultra: 4 })
  assert.deepEqual(commonSamples([8, 4, 2], [2, 4, 8], 8), { standard: 2, ultra: 4 })
  assert.deepEqual(commonSamples([8, 2], [8, 2], 4), { standard: 2, ultra: 2 })
})
test('unsupported multisample formats use ordinary render targets', () => {
  for (const color of [null, [], [0, 1], [2], [8]]) {
    assert.deepEqual(commonSamples(color, [4, 8], 4), { standard: 0, ultra: 0 })
  }
  assert.deepEqual(commonSamples([2, 4], null, 4), { standard: 0, ultra: 0 })
})
