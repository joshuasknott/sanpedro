import assert from 'node:assert/strict'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { encodeSurface } from '../scripts/map/surface-codec.ts'
import { decodeSurface } from '../src/world/surface-codec.ts'
import { data } from './fixture.ts'

test('production surface preserves every tile offset, vertex and ordered triangle', async (t) => {
  const original = data('surface.bin')
  const raw = gunzipSync(original)
  const ground = new Int16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2)
  const packed = encodeSurface(ground)
  t.diagnostic(`Surface: ${original.length} -> ${packed.length} bytes`)
  assert.ok(packed.length < original.length / 2)
  const stream = new Response(packed).body!.pipeThrough(new DecompressionStream('gzip'))
  const buffer = await new Response(stream).arrayBuffer()
  assert.deepEqual(decodeSurface(buffer), ground)
})

test('cell wrap, edge offsets, reversed indices and long jumps round-trip across tiles', () => {
  const small = [-160, 160, 3, 1, 3200, 3200, 12, 0, 0, 0, 199, 200, 1, 0, 2, 1]
  const large = [0, 0, 300, 1, ...new Array(300 * 3).fill(0), 299, 0, 298]
  const ground = new Int16Array([...small, ...large, ...small])
  const bytes = Uint8Array.from(gunzipSync(encodeSurface(ground)))
  assert.deepEqual(decodeSurface(bytes.buffer), ground)
  assert.throws(() => decodeSurface(bytes.buffer.slice(0, -1)), /literal/)
})

test('invalid surface headers, sizes, vertices and references are rejected', () => {
  const ground = new Int16Array([0, 0, 3, 1, 0, 0, 1, 200, 0, 1, 0, 200, 1, 0, 1, 2])
  const bytes = Uint8Array.from(gunzipSync(encodeSurface(ground)))
  assert.throws(() => decodeSurface(bytes.buffer.slice(0, 7)), /format/)
  assert.throws(() => decodeSurface(bytes.buffer.slice(0, -1)), /length/)
  assert.throws(() => decodeSurface(new Uint8Array([...bytes, 0]).buffer), /length/)
  function corrupt(offset: number, value: number) {
    const changed = bytes.slice()
    changed[offset] = value
    return () => decodeSurface(changed.buffer)
  }
  assert.throws(corrupt(0, 0), /format/)
  assert.throws(corrupt(4, 255), /header/)
  assert.throws(corrupt(13, 255), /tile/)
  assert.throws(corrupt(16, 13), /vertex/)
  assert.throws(corrupt(22, 201), /vertex/)
  assert.throws(corrupt(bytes.length - 3, 2), /index/)
  assert.throws(corrupt(bytes.length - 1, 0), /index/)
  assert.throws(() => encodeSurface(ground.slice(0, -1)), /tile/)
  ground[4] = 3201
  assert.throws(() => encodeSurface(ground), /vertex/)
  ground[4] = 0
  ground[15] = 3
  assert.throws(() => encodeSurface(ground), /index/)
})
