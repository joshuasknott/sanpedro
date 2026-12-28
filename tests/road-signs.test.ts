import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { loadMap } from '../scripts/map/placements.ts'
import { boards, ink, numbers, streetSlot, uv } from '../src/roads/atlas.ts'
import { layout } from '../src/roads/layout.ts'
import { shift, Track } from '../src/roads/path.ts'
import { buildPosts } from '../src/roads/signs.ts'
import { bendFeet } from '../src/roads/sites.ts'

test('street plates share strips without crossing a guide, the works triangle or a beach panel', () => {
  const slots = [
    ...boards.map((_, i) => ink.guide + i * 2),
    ...numbers.map(streetSlot),
    ink.bend,
    ink.hotel,
    ink.dining,
    ink.works,
    ink.deadEnd,
    ink.walk,
    ink.walkBack,
  ]
  assert.equal(ink.works, 94)
  for (const [i, slot] of slots.entries()) {
    const [x, y] = uv(slot, 0, 0)
    const [u, v] = uv(slot, 1, 1)
    assert.ok(0 < x && x < u && u < 1 && 0 < y && y < v && v < 1)
    for (const other of slots.slice(0, i)) {
      const [a, b] = uv(other, 0, 0)
      const [c, d] = uv(other, 1, 1)
      assert.ok(u < a || x > c || v < b || y > d, `overlap between ${slot} and ${other}`)
    }
  }
})

const { streets, projection } = loadMap()
const { posts, solids, marks } = layout(streets, projection.pavedLane)

test('turns in Guadalmina have a clear plate facing the approach', () => {
  // Approach way, junction station, destination. Read both faces on two-way approaches.
  for (const [id, station, street] of [
    [63223341, 384, '16'],
    [63223304, 1192, '16'],
    [63225150, 509, '8'],
    [63223304, 936, '14'],
    [187611979, 161, '14B'],
    [187611979, 298, '15'],
    [63225159, 752, '4'],
    [63223304, 1235, '5'],
    [77958874, 81, '7'],
    [63225155, 298, '7'],
    [63225157, 240, '6'],
    [63225155, 154, '6A'],
  ] as const) {
    const t = new Track(streets.data.roads.find((r) => r.id === id)!)
    const at = t.at(station)
    const plate = posts.find((p) => p.slot === streetSlot(street) && Math.hypot(p.x - at.x, p.z - at.z) < 18)
    assert.ok(plate && !projection.pavedLane(plate.x, plate.z), `${t.road.name} to Calle ${street}`)
    for (const s of t.road.one ? [station - 17] : [station - 17, station + 17]) {
      if (s < 0 || s > t.length) continue
      const eye = t.at(s)
      const x = plate.x - eye.x,
        z = plate.z - eye.z
      assert.ok(
        Math.abs(x * plate.dx + z * plate.dz) > 0.45 * Math.hypot(x, z),
        `edge-on Calle ${street} from ${id}`,
      )
    }
  }
})

test('both ends of Calle 16 retain clear, two-sided plates beside the directional controls', () => {
  const blades = posts.filter((p) => p.slot === streetSlot('16'))
  assert.equal(blades.length, 2)
  const group = new THREE.Group()
  const material = new THREE.MeshBasicMaterial({ map: new THREE.Texture() })
  Array.from(buildPosts(group, blades, streets, material))
  assert.equal(group.children.length, 1)
  for (const [x, z, control] of [
    [-1453, 918, ink.one],
    [-1076, 1229, ink.closed],
  ]) {
    const local = posts.filter((p) => Math.hypot(p.x - x, p.z - z) < 14)
    assert.ok(local.some((p) => p.slot === control))
    const p = local.find((p) => p.slot === streetSlot('16'))!
    assert.ok(p && !projection.pavedLane(p.x, p.z))
    assert.equal(solids.filter((q) => q.x === p.x && q.z === p.z).length, 1)
    // A ray on the reader's right should sample the same half of the lettering on either face.
    for (const side of [-1, 1]) {
      const eye = shift(p, (side * p.span) / 4, -5 * side)
      const ray = new THREE.Raycaster(
        new THREE.Vector3(eye.x, streets.surface(p.x, p.z) + 2.21, eye.z),
        new THREE.Vector3(side * p.dx, 0, side * p.dz),
      )
      const hit = ray.intersectObject(group)[0]
      assert.ok(hit?.uv && Math.abs(hit.uv.x - uv(p.slot, 0.75, 0.5)[0]) < 0.001)
    }
  }
})

test('Calle 4 rounds the utility building with a three-post finger sign on the paved return', () => {
  const post = posts.find((p) => p.slot === ink.bend)
  assert.ok(post)
  const hit = { kind: 0 }
  for (const offset of bendFeet) {
    const { x, z } = shift(post, offset)
    streets.index!.sample(x, z, hit)
    assert.equal(hit.kind, 5)
    assert.ok(solids.some((s) => s.x === x && s.z === z))
  }
  // A turning car used to clip the pointed end of the kerb here.
  for (const [x, z] of [
    [-1610, 1047.4],
    [-1607, 1048.5],
    [-1606, 1050.25],
  ]) {
    streets.index!.sample(x, z, hit)
    assert.equal(hit.kind, 1)
  }
  const group = new THREE.Group()
  const material = new THREE.MeshBasicMaterial({ map: new THREE.Texture() })
  Array.from(buildPosts(group, [post], streets, material))
  const base = streets.surface(post.x, post.z)
  // Sample the printed face, ensuring the lower arrows do not obscure one another.
  for (const [slot, offset, height] of [
    [ink.bend, -1.041, 2.51],
    [ink.hotel, -0.105, 1.993],
    [ink.dining, 0.741, 1.993],
  ]) {
    const eye = shift(post, offset, -6)
    const ray = new THREE.Raycaster(
      new THREE.Vector3(eye.x, base + height, eye.z),
      new THREE.Vector3(post.dx, 0, post.dz),
    )
    const face = ray.intersectObject(group)[0]
    const [u, v] = uv(slot, 0.5, 0.5)
    assert.ok(face?.uv && Math.hypot(face.uv.x - u, face.uv.y - v) < 0.001, `obscured sign ${slot}`)
  }
  material.map?.dispose()
  material.dispose()
})

test('Calle 6A stops towards Calle 6 and the beach arrow points down the spur', () => {
  const near = (p: { x: number; z: number }) => Math.hypot(p.x + 622, p.z - 1276) < 15
  const local = posts.filter(near)
  const stop = local.filter((p) => p.slot === ink.stop || p.slot === ink.yield)
  assert.deepEqual(
    stop.map((p) => p.slot),
    [ink.stop],
  )
  const [p] = stop
  assert.ok(p.dx < -0.5 && p.dz < -0.8)
  const paint = marks.filter((m) => near(m.a) && (m.slot === ink.stopLine || m.slot === ink.triangle))
  assert.deepEqual(
    paint.map((m) => m.slot),
    [ink.stopLine],
  )
  assert.ok(paint[0].a.dx * p.dx + paint[0].a.dz * p.dz > 0.99)
  const arrow = local.find((q) => q.slot === ink.walk)!
  assert.ok(arrow && arrow.dz * p.dx - arrow.dx * p.dz > 0.99)
})

test('Calle 5 hatching clears both arms and its give-way line follows Calle 4', () => {
  const local = marks.filter(({ a }) => Math.hypot(a.x + 1406, a.z - 893) < 14)
  const bars = local.filter((m) => m.slot === ink.plain)
  const hatches = bars.filter(({ a }) => a.z > 894 && a.z < 898)
  const dashes = bars.filter(({ a }) => a.z < 888)
  const tail = bars.filter(({ a }) => a.z >= 898)
  assert.equal(hatches.length, 5)
  assert.equal(tail.length, 1)
  assert.equal(dashes.length, 5)
  assert.equal(local.filter((m) => m.slot === ink.triangle).length, 1)
  const cross = streets.nearest(-1412, 887)!.segment
  assert.equal(cross.road.name, 'Calle 4')
  for (const { a } of dashes) assert.ok(Math.abs(a.dx * cross.dx + a.dz * cross.dz) < 0.02)
  const { a, b } = tail[0]
  assert.ok(b.z > a.z + 4 && Math.hypot(b.dx, b.dz) < 0.25)

  // Sample the full width before the asphalt clipper can hide a lost tip.
  const hit = { kind: 0 }
  for (const m of bars) {
    for (const side of [-0.5, 0, 0.5]) {
      const start = shift(m.a, side * m.width)
      const end = shift(m.b, side * m.width)
      for (let i = 0; i <= 24; i++) {
        const x = start.x + ((end.x - start.x) * i) / 24
        const z = start.z + ((end.z - start.z) * i) / 24
        streets.index!.sample(x, z, hit)
        assert.equal(hit.kind, 1, `off asphalt at ${x}, ${z}`)
        if (hatches.includes(m)) {
          const snap = streets.nearest(x, z)!
          assert.ok(snap.edge + snap.segment.road.width / 2 > 1.45, 'hatch across a driving line')
        }
      }
    }
  }
})
