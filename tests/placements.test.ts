import assert from 'node:assert/strict'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { encodePlacements, generate, loadMap } from '../scripts/map/placements.ts'
import { travel, travellers } from '../src/people/routes.ts'
import type { Mark, Projection } from '../src/roads/paint.ts'
import type { Frame } from '../src/roads/path.ts'
import type { Batch, V } from '../src/world/batch.ts'
import { decodePlacements, magic, placementFile } from '../src/world/placements.ts'

// Observe the actual clipper before GPU float conversion. Matching endpoints
// alone would miss changed topology near facet edges and kerb height jumps.
function stamp(projection: Projection, mark: Mark) {
  const xyz: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  projection.stamp(
    {
      vertex(p: V, colour: number, u: number, v: number) {
        uv.push(u, v)
        return xyz.push(...p) / 3 - 1
      },
      triangle(a: number, b: number, c: number) {
        indices.push(a, b, c)
      },
    } as Batch,
    mark,
  )
  return { xyz, uv, indices }
}

test('baked placements preserve sites, people, collisions and projected road paint', (t) => {
  const map = loadMap()
  const original = generate(map)
  const compressed = encodePlacements(original)
  // Original 1.1 MB budget plus 300 kB for urban transforms and walk/cycle paths.
  assert.ok(compressed.length < 1.4e6)
  const bytes = Uint8Array.from(gunzipSync(compressed))
  const { trees, roads, urban, paths } = decodePlacements(bytes.buffer)
  assert.throws(() => decodePlacements(bytes.buffer.slice(0, -1)))
  assert.equal(placementFile, 'placements.bin?v=' + magic.toString(16))
  bytes.set(new TextEncoder().encode('SP01'))
  assert.throws(() => decodePlacements(bytes.buffer), /Unknown placements format/)

  assert.ok(urban.sites.length && urban.solids.length && paths.length)
  assert.deepEqual(urban, original.urban)
  assert.deepEqual(paths, original.paths)
  const people = travellers(paths)
  const live = travellers(original.paths)
  assert.deepEqual(people, live)
  for (const t of [0, 17.5, 240]) {
    people.forEach((person, i) => assert.deepEqual(travel(person, t), travel(live[i], t)))
  }

  let collision = 0,
    paint = 0,
    vertices = 0,
    triangles = 0
  for (const [expected, actual] of [
    [original.trees.solids, trees.solids],
    [original.roads.solids, roads.solids],
  ]) {
    assert.equal(actual.length, expected.length)
    expected.forEach((a, i) => {
      const b = actual[i]
      collision = Math.max(collision, Math.hypot(a.x - b.x, a.z - b.z) + Math.abs(a.r - b.r))
    })
  }
  assert.ok(collision < 0.00001)
  assert.equal(trees.plants.length, original.trees.plants.length)
  original.trees.plants.forEach((a, i) => {
    const b = trees.plants[i]
    assert.equal(a.kind, b.kind)
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.000002)
    for (const key of ['width', 'height', 'yaw', 'tone'] as const) assert.ok(Math.abs(a[key] - b[key]) < 0.000051)
  })

  function frame(a: Frame, b: Frame) {
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.000002)
    assert.equal(Math.fround(a.dx), b.dx)
    assert.equal(Math.fround(a.dz), b.dz)
  }
  assert.equal(roads.posts.length, original.roads.posts.length)
  original.roads.posts.forEach((a, i) => {
    const b = roads.posts[i]
    frame(a, b)
    for (const key of ['slot', 'extra', 'size', 'span'] as const) assert.equal(a[key], b[key])
  })
  assert.equal(roads.marks.length, original.roads.marks.length)
  original.roads.marks.forEach((a, i) => {
    const b = roads.marks[i]
    frame(a.a, b.a)
    frame(a.b, b.b)
    for (const key of ['slot', 'width', 'colour', 'cycle'] as const) assert.equal(a[key], b[key])
    const before = stamp(map.projection, a),
      after = stamp(map.projection, b)
    assert.deepEqual(after.indices, before.indices, 'mark ' + i)
    assert.equal(after.xyz.length, before.xyz.length)
    for (let j = 0; j < before.xyz.length; j += 3) {
      paint = Math.max(
        paint,
        Math.hypot(
          before.xyz[j] - after.xyz[j],
          before.xyz[j + 1] - after.xyz[j + 1],
          before.xyz[j + 2] - after.xyz[j + 2],
        ),
      )
    }
    for (let j = 0; j < before.uv.length; j++) assert.ok(Math.abs(before.uv[j] - after.uv[j]) < 0.00001)
    vertices += before.xyz.length / 3
    triangles += before.indices.length / 3
  })
  assert.ok(triangles > 0 && paint < 0.001)
  t.diagnostic(
    JSON.stringify({
      gzipBytes: compressed.length,
      sites: urban.sites.length,
      urbanColliders: urban.solids.length,
      paths: paths.length,
      people: people.length,
      vertices,
      triangles,
      maxPaintM: paint,
      maxCollisionM: collision,
    }),
  )
})

test('malformed path counts cannot overrun a placement record', () => {
  const nodes = [
    { x: -1, z: 0 },
    { x: 1, z: 0 },
  ]
  const compressed = encodePlacements({
    trees: { plants: [], solids: [] },
    roads: { marks: [], posts: [], solids: [] },
    urban: { sites: [], solids: [] },
    paths: [{ nodes, length: 2, step: 2, bike: true, promenade: false, avenue: true, verge: false }],
  })
  const bytes = Uint8Array.from(gunzipSync(compressed))
  assert.deepEqual(decodePlacements(bytes.buffer).paths[0].nodes, nodes)
  // The first path follows the eight-word header in this fixture.
  new DataView(bytes.buffer).setUint32(32, 3)
  assert.throws(() => decodePlacements(bytes.buffer), /Invalid pedestrian path/)
})
