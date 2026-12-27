import test from 'node:test'
import assert from 'node:assert/strict'
import type { BufferAttribute } from 'three'
import { createTracks } from '../src/effects/tracks.ts'
import type { Streets } from '../src/world/town.ts'

function skid() {
  const tracks = createTracks({ surface: () => 0 } as Streets)
  const { geometry } = tracks.mesh
  const attrs = Object.values(geometry.attributes) as BufferAttribute[]
  let z = 0
  function push(time: number, n: number) {
    for (let i = 0; i < n; i++) tracks.point(0, time, 0, 0, (z += 0.25), 1, 0, 0.8)
    tracks.flush(time)
  }
  push(0, 1) // Link the wheel without writing a quad.
  return { tracks, attrs, push, capacity: geometry.index!.count / 6 }
}

test('pending tyre uploads survive skipped renders and split at the end of the ring', () => {
  const { attrs, push, capacity } = skid()
  push(1, capacity - 2)
  for (const attr of attrs) attr.clearUpdateRanges()
  push(2, 1)
  push(3, 3)
  for (const attr of attrs) {
    const stride = attr.itemSize * 4
    assert.deepEqual(attr.updateRanges, [
      { start: (capacity - 2) * stride, count: 2 * stride },
      { start: 0, count: 2 * stride },
    ])
  }
  for (let i = 0; i < capacity * 2; i++) push(4, 1)
  for (const attr of attrs) assert.ok(attr.updateRanges.length <= 2)
})

test('fading preserves pending deposits and only changes colours until the last track expires', () => {
  const { tracks, attrs, push } = skid()
  push(1, 2)
  push(8, 3)
  for (const attr of attrs) attr.clearUpdateRanges()
  push(20, 1)
  const color = tracks.mesh.geometry.getAttribute('color') as BufferAttribute
  assert.deepEqual(color.updateRanges, [
    { start: 5 * 16, count: 16 },
    { start: 0, count: 2 * 16 },
  ])
  for (const attr of attrs) attr.clearUpdateRanges()
  const versions = attrs.map((attr) => attr.version)
  tracks.flush(21)
  assert.equal(color.getW(0), 0.4)
  assert.deepEqual(color.updateRanges, [{ start: 0, count: 2 * 16 }])
  attrs.forEach((attr, i) => assert.equal(attr.version, versions[i] + Number(attr === color)))
  tracks.flush(43)
  assert.equal(tracks.mesh.visible, false)
  for (const attr of attrs) assert.equal(attr.updateRanges.length, 0)
})
