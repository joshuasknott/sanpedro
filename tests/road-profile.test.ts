import test from 'node:test'
import assert from 'node:assert/strict'
import { BufferAttribute, Triangle, Vector3 } from 'three'
import { loadMap } from '../scripts/map/placements.ts'
import { groundTile } from '../src/world/ground.ts'
import { TILE } from '../src/world/surface.ts'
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

test('Calle 4 keeps its asphalt clear of kerb sediment across the Calle 14 and 16 forks', () => {
  const { streets, ground } = loadMap()
  // Sample world positions, so reordering or subdividing the streamed faces is harmless.
  const probes = [
    [-1485.12, 943.4], // Unnamed north arm of the Calle 14 junction (way 625812447)
    [-1494.7, 948.45], // Calle 14
    [-1455.18, 918.42], // Calle 16
  ]
  const [x, z] = probes[0]
  const east = Math.floor(x / TILE) * TILE,
    south = Math.floor(z / TILE) * TILE
  let h = 0
  while (h < ground.length && (ground[h] !== east || ground[h + 1] !== south))
    h += 4 + 3 * (ground[h + 2] + ground[h + 3])
  assert.ok(h < ground.length)
  const { position, kind, coords, elements } = groundTile(streets, ground, h)
  const p = new BufferAttribute(position, 3)
  const face = new Triangle()
  let cancellations = 0
  function check(x: number, z: number) {
    const sample = new Vector3(x, 0, z)
    const here = `at ${x}, ${z}`
    const snap = streets.nearest(x, z)!
    assert.equal(snap.segment.road.name, 'Calle 4', here)
    assert.ok(snap.edge < -1, here)
    for (let i = 0; i < elements.length; i += 3) {
      const a = elements[i],
        b = elements[i + 1],
        c = elements[i + 2]
      if ((kind[a] & 15) !== 1) continue
      face.setFromAttributeAndIndices(p, a, b, c)
      face.a.y = face.b.y = face.c.y = 0
      if (!face.containsPoint(sample)) continue
      const weights = face.getBarycoord(sample, new Vector3())!.toArray()
      // Mirror ground.ts: interpolate the magnitude separately from the lane sign.
      let offset = 0,
        signed = 0,
        width = 0,
        expectedWidth = 0,
        expectedLane = 0
      for (const [j, v] of [a, b, c].entries()) {
        const road = streets.nearest(p.getX(v), p.getZ(v))!.segment.road
        const w = weights[j]
        const half = coords[2 * v + 1] / 64
        offset += (w * coords[2 * v]) / 64
        signed += w * half
        width += w * Math.abs(half)
        expectedWidth += (w * road.width) / 2
        if (!road.one) expectedLane += (w * road.width) / 4
      }
      // One-way arms here are single lanes. The profile rounds to 1/64 m.
      assert.ok(Math.abs(width - expectedWidth) <= 1 / 128, `half-width ${here}`)
      assert.ok(Math.abs((width + signed) / 4 - expectedLane) <= 1 / 128, `wheel path ${here}`)
      assert.ok(width - Math.abs(offset) > 0.51, `inside the kerb band ${here}`)
      if (Math.abs(signed) < Math.abs(offset)) cancellations++
      return
    }
    assert.fail(`No asphalt face ${here}`)
  }
  for (const [x, z] of probes) check(x, z)
  assert.ok(cancellations > 0, 'Probes must exercise the former signed half-width cancellation')
})
