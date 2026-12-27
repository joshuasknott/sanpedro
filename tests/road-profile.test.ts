import test from 'node:test'
import assert from 'node:assert/strict'
import { streetProfile } from '../src/world/road-profile.ts'
import { straight, loadStreets } from './fixture.ts'

test('the Calle 9A boardwalk fades through natural grass just inland of the sand', () => {
  const streets = loadStreets()
  const edge = 2123.2
  const x = -1480
  const kind = { kind: 0 }
  streets.index!.sample(x, edge + 0.4, kind)
  assert.equal(kind.kind, 9)
  streets.index!.sample(x, edge - 0.4, kind)
  assert.equal(kind.kind, 0)
  const position = new Float32Array([x, 0, edge, x, 0, edge - 2, x, 0, edge - 33, x, 0, edge - 3, x, 0, edge + 3])
  const { coords } = streetProfile(
    streets,
    position,
    new Float32Array(position.length),
    Uint8Array.of(0, 0, 0, 5, 9),
    new Int16Array(),
  )
  assert.ok(Math.abs(coords[0] / 64) < 0.25)
  assert.ok(Math.abs(coords[2] / 64 - 2) < 0.25)
  assert.equal(coords[4] / 64, 24)
  assert.equal(coords[6], 0)
  assert.equal(coords[8], 0)
})

test('raised kerbs follow the stone face and keep out of the road shader', () => {
  const { street } = straight(8)
  // Three consecutive corner pairs. The road itself has three separate vertices.
  const positions = new Float32Array([
    4, 0, 0, 4, 0, 4, 4, 0.135, 0, 4, 0.135, 4, 7, 0, 4, 7, 0.135, 4, -4, 0, 1, 0, 0, 2, 4, 0, 1,
  ])
  const kinds = Uint8Array.from([11, 11, 11, 11, 11, 11, 1, 1, 1])
  const normal = new Float32Array(positions.length)
  const indices = Int16Array.from([6, 7, 8, 0, 1, 3, 0, 3, 2, 1, 4, 5, 1, 5, 3])
  const { coords: uv, normals, elements } = streetProfile(street, positions, normal, kinds, indices)
  assert.deepEqual([...uv].slice(0, 12), [0, 0, 256, 0, 0, 64, 256, 64, 448, 0, 448, 64])
  assert.ok(normal[0] < -0.99 && normal[2] === 0)
  assert.ok(normal[3] < -0.99 && normal[5] === 0)
  assert.ok(elements[9] >= kinds.length)
  assert.ok(normals[3 * elements[9] + 2] > 0.99)
  assert.equal(indices[9], 1)
  assert.ok(normal[14] > 0.99 && normal[12] === 0)
  assert.equal(Math.abs(uv[12]), 256)
  assert.equal(uv[12], -uv[16])
  assert.equal(uv[14], 0)
  assert.equal(uv[15], 256)
})

test('a service road has just one pair of wheel paths', () => {
  const { street } = straight(4.2)
  const { coords: uv } = streetProfile(
    street,
    new Float32Array(3),
    new Float32Array(3),
    Uint8Array.of(1),
    new Int16Array(),
  )
  assert.equal(uv[0], 0)
  assert.ok(uv[1] < 0)
  assert.ok(Math.abs(uv[1] / 64 + 2.1) < 0.01)
})
