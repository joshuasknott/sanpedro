import test from 'node:test'
import assert from 'node:assert/strict'
import { streetProfile } from '../src/world/road-profile.ts'
import { pavingStyle } from '../src/world/pavers.ts'
import { data, road, town } from './fixture.ts'

test('Baja paving follows named streets through survey nodes and stops before the 9A sand access', () => {
  const streets = town(JSON.parse(data('town.json').toString()).roads)
  for (const [name, style] of Object.entries({
    'Calle 16': 4,
    'Calle 6A': 3,
    'Calle 3': 2,
    'Calle 7': 1,
    'Calle 9A': 0,
    'Calle 19': 0,
  })) {
    const segments = streets.segments.filter((s) => s.road.name === name)
    assert.ok(segments.length, name)
    for (const s of segments) assert.equal(pavingStyle(s), style, name)
  }
})

test('the square grid stays in road metres across a collinear survey node', () => {
  const streets = town([road([-1400, 935, -1394, 943, -1388, 951], false, 'Calle 16', 4.5)])
  const at = (u: number, v: number) => [-1400 + 0.6 * u - 0.8 * v, 0, 935 + 0.8 * u + 0.6 * v]
  const position = new Float32Array([...at(7, 3), ...at(10, 3), ...at(10, 4), ...at(13, 4)])
  const kinds = Uint8Array.of(5, 5, 5, 5)
  const indices = Int16Array.of(0, 1, 2, 1, 3, 2)
  const { coords, elements, kind } = streetProfile(streets, position, new Float32Array(12), kinds, indices)
  assert.ok(kind.every((k) => k >> 4 === 4 && (k & 15) === 5))
  assert.deepEqual([...elements], [...indices])
  assert.deepEqual([...kinds], [5, 5, 5, 5])
  assert.deepEqual(
    [...coords].filter((_, i) => i % 2),
    [48, 48, 112, 112],
  )
  assert.equal(coords[2] - coords[0], 3 * 64)
  assert.equal(coords[4], coords[2])
  assert.equal(coords[6] - coords[4], 3 * 64)
})

test('metre joints line up on the cap and the reverse-wound face of a Baja kerb', () => {
  const streets = town([road([-1410, 900, -1390, 900], false, 'Calle 7', 6)])
  const position = new Float32Array([
    -1406, 0.135, 903, -1402, 0.135, 903, -1402, 0.135, 903.28, -1402, 0, 903, -1406, 0, 903, -1402, 0.135, 903,
    -1406, 0.135, 903,
  ])
  const result = streetProfile(
    streets,
    position,
    new Float32Array(position.length),
    Uint8Array.of(2, 2, 2, 11, 11, 11, 11),
    Int16Array.of(0, 1, 2, 3, 4, 6, 3, 6, 5),
  )
  assert.equal(result.coords[0], result.coords[12])
  assert.equal(result.coords[2], result.coords[10])
  assert.equal(result.coords[2] - result.coords[0], 4 * 64)
  assert.ok(result.kind.every((k) => k >> 4 === 1))
})

test('a shared corner splits only its render UVs and keeps both street finishes and normals', () => {
  const streets = town([
    road([-1410, 900, -1390, 900], false, 'Calle 16', 6),
    road([-1400, 890, -1400, 910], false, 'Calle 7', 6),
  ])
  const position = new Float32Array([-1396, 0, 904, -1393, 0, 904, -1395, 0, 905, -1396, 0, 907])
  const normal = new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0])
  const indices = Int16Array.of(0, 1, 2, 0, 2, 3)
  const result = streetProfile(streets, position, normal, Uint8Array.of(5, 5, 5, 5), indices)
  assert.deepEqual([...indices], [0, 1, 2, 0, 2, 3])
  assert.deepEqual(
    [...result.elements].map((i) => result.kind[i] >> 4),
    [4, 4, 4, 1, 1, 1],
  )
  for (const [j, i] of result.elements.entries()) {
    assert.deepEqual(result.position.slice(i * 3, i * 3 + 3), position.slice(indices[j] * 3, indices[j] * 3 + 3))
    assert.equal(result.normals[i * 3 + 1], 1)
  }
})
