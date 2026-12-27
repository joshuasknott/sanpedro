import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Texture, Vector3, type InstancedMesh } from 'three'
import { generate, loadMap } from '../scripts/map/placements.ts'
import { layout } from '../src/estates/layout.ts'
import { pools } from '../src/estates/pools.ts'
import { Collision, type Disc } from '../src/game/collision.ts'
import { Session } from '../src/game/session.ts'
import { coastalPaths } from '../src/game/paths/index.ts'
import { distance, edges, Grid, type Point } from '../src/math.ts'
import { createParque } from '../src/parque/index.ts'
import { createParking } from '../src/parque/parking.ts'
import { createPatio } from '../src/patio/index.ts'
import { benches, east, south } from '../src/parque/sites.ts'
import { wardrobe } from '../src/people/figures.ts'
import { createPeople } from '../src/people/index.ts'
import { pass } from '../src/people/passing.ts'
import { Cast, head, hip, leg } from '../src/people/mesh.ts'
import { sit } from '../src/people/pose.ts'
import { neighbours, travel, travellers } from '../src/people/routes.ts'
import { parking } from '../src/traffic/parking.ts'
import type { Assets } from '../src/world/assets.ts'

test('Guadalmina outings stay on the pavement past lamps, gardens and both turns', () => {
  const map = loadMap()
  const { streets } = map
  const { trees, roads, urban, paths } = generate(map)
  const physics = new Collision(streets)
  const garden: Disc[] = []
  layout(garden)
  pools(streets, garden)
  for (const solids of [
    trees.solids,
    roads.solids,
    urban.solids,
    garden,
    parking(streets).solids,
    createParque({ streets } as Assets).solids,
    createParking({ streets } as Assets).solids,
    createPatio({ streets, textures: { stone: new Texture() } } as Assets).solids,
  ])
    physics.add(solids)
  // Reserve the player's marked routes, including the outer edge of Calle 16.
  for (const line of coastalPaths)
    edges(
      line,
      (x, z, u, v) => {
        if (Math.min(x, u) > -500 || Math.max(z, v) < 650) return
        const n = Math.ceil(4 * Math.hypot(u - x, v - z))
        for (let j = 0; j <= n; j++) physics.add([{ x: x + ((u - x) * j) / n, z: z + ((v - z) * j) / n, r: 0.31 }])
      },
      false,
    )
  const occupied = new Grid<Point>(8)
  const locals = neighbours()
  const all = travellers(paths)
  assert.deepEqual(
    all.filter((a) => a.singleFile),
    locals,
  )
  for (const path of new Set(all.filter((a) => !a.singleFile).map((a) => a.path)))
    for (const p of path.nodes) occupied.add(p.x, p.z, p, 3)
  const hit = { kind: 0 }
  assert.equal(locals.filter((a) => a.mode === 'walk').length, 11)
  assert.equal(locals.filter((a) => a.mode === 'jog').length, 4)
  // Reuse the second Calle 15 slot. Each beach approach should pass one
  // walker within sight from the opposite pavement, even at the far turn.
  const onStreet = (name: string) =>
    all.filter(
      (a) => a.path.verge && a.path.nodes.every((p) => streets.nearest(p.x, p.z)?.segment.road.name === name),
    )
  assert.equal(onStreet('Calle 15').length, 1)
  for (const [name, point] of [
    ['Calle 8', { x: -1569.5, z: 1366 }],
    ['Calle 13', { x: -1076.65, z: 1602.69 }],
  ] as const) {
    const passing = onStreet(name).filter(
      (a) => a.mode === 'walk' && a.path.nodes.every((p) => distance(p, point) < 35),
    )
    assert.equal(passing.length, 1, name)
  }
  // One short outing per residential approach. Count the whole street to
  // catch duplicate trips even if a new walker starts at the far end.
  for (const [name, view] of [
    ['Calle 10', { x: -1359.394, z: 1716.191 }],
    ['Calle 3', { x: -744.962, z: 979.042 }],
    ['Calle 6', { x: -740.427, z: 1307.603 }],
  ] as const) {
    const residents = onStreet(name)
    assert.equal(residents.length, 1, name)
    assert.equal(residents[0].mode, 'walk')
    assert.ok(distance(travel(residents[0], 0), view) < 48, name)
  }
  for (const actor of locals) {
    const { speed, path } = actor
    const first = travel(actor, 0)
    const radius = wardrobe(actor).umbrella ? 0.69 : 0.4
    const end = Math.ceil(((2 * path.length + 10) / speed) * 20)
    for (let frame = 0; frame <= end; frame++) {
      const p = travel(actor, frame / 20)
      const { x, z, yaw } = p
      assert.ok(
        !physics.test(x, z, radius, false) && !streets.inBuilding(x, z),
        'solid or player trail at ' + x + ',' + z,
      )
      assert.ok(
        occupied.at(x, z).every((q) => distance(p, q) > 2.5),
        'other walkers',
      )
      for (const step of [-0.42, 0, 0.42])
        for (const side of [-0.17, 0.17]) {
          const a = x + step * Math.sin(yaw) + side * Math.cos(yaw)
          const b = z + step * Math.cos(yaw) - side * Math.sin(yaw)
          const y = streets.index!.sample(a, b, hit)
          assert.equal(hit.kind, 5, 'pavement under both feet at ' + a + ',' + b)
          assert.ok(Math.abs(streets.surface(x, z) - y) < 0.05)
        }
    }
    assert.ok(travel(actor, end / 20).distance - first.distance > 2 * (path.length + Math.PI * actor.lane))
    assert.deepEqual(travel(actor, 0), first)
    for (const p of path.nodes) occupied.add(p.x, p.z, p, 3)
  }
})

test('the park spectator sits on the slats with both feet planted and leaves in rain', () => {
  const { streets } = loadMap()
  const x = east - 8.64,
    z = south + benches[1]
  const { root, update } = createPeople({ streets } as Assets)
  function seated(wet: boolean) {
    update(x, z, 7, 120, false, 95, wet)
    const m = new Matrix4()
    for (const batch of root.children as InstancedMesh[])
      for (let i = 0; i < batch.count; i++) {
        batch.getMatrixAt(i, m)
        if (Math.hypot(m.elements[12] - x, m.elements[14] - z) < 0.3) return m
      }
  }
  const seat = seated(false)
  assert.ok(seat)
  assert.equal(seated(true), undefined)
  assert.deepEqual(seated(false), seat)
  const base = streets.surface(x, z) + 0.019 + 0.438 + 0.0225
  assert.ok(Math.abs(seat.elements[13] - base) < 0.001)
  const cast = new Cast(),
    joints: Matrix4[] = []
  cast.joint = (id, m) => {
    joints[id] = seat.clone().multiply(m)
  }
  const floor = (u: number, v: number) => streets.surface(x + u, z + v) + 0.018 - base
  const pose = (t: number) =>
    sit(cast, t, floor(0.61, -0.094), floor(0.515, 0.094), (floor(0.74, 0) - floor(0.36, 0)) / 0.38)
  pose(0)
  const initial = joints[head]
  pose(7)
  assert.notDeepEqual(joints[head], initial)
  assert.ok(Math.abs(joints[hip].elements[13] - 0.084 - base) < 0.01)
  for (const foot of [leg + 2, leg + 5])
    for (const tip of [-0.198, 0.074]) {
      const sole = new Vector3(0, -0.081, tip).applyMatrix4(joints[foot])
      assert.ok(Math.abs(sole.y - streets.surface(sole.x, sole.z) - 0.018) < 0.003)
    }
})

test('a Calle 16 walker passes the avatar smoothly at the pier and splay, independent of camera and seek order', () => {
  const { streets } = loadMap()
  const game = new Session(streets)
  game.roam()
  game.exitOrEnter()
  assert.ok(game.walking)
  const people = createPeople({ streets } as Assets, game)
  const actor = neighbours().find((a) => a.seed === 0.44)!
  const hit = { kind: 0 }
  const matrix = new Matrix4()
  for (const [x, z, closest] of [
    [-1413.136, 967.426, 44.117],
    [-1409.024, 973.091, 38.95],
  ]) {
    const player = Object.assign(game.walker, { x, z })
    assert.ok(distance(travel(actor, closest), player) < 0.04)
    const sample = (time: number) => {
      const p = travel(actor, time)
      pass(actor, p, player, game.physics, false)
      return p
    }
    const before = sample(closest)
    let prev = sample(closest - 3)
    for (let frame = -179; frame <= 180; frame++) {
      const p = sample(closest + frame / 60)
      assert.ok(distance(p, player) > 0.72)
      assert.ok(distance(p, prev) < 1.6 / 60)
      assert.ok(Math.abs(p.yaw - prev.yaw) < 0.02)
      for (const d of [-0.19, 0.19]) {
        streets.index!.sample(p.x + d * Math.cos(p.yaw), p.z - d * Math.sin(p.yaw), hit)
        assert.equal(hit.kind, 5)
      }
      prev = p
    }
    assert.deepEqual(sample(closest), before)
    // Blocking the preferred line forces the kerb-side pass, still on
    // the paving. Keep the synthetic lamp out of the shared scene.
    const blocked = new Collision(streets)
    blocked.add([{ x: before.x, z: before.z, r: 0.14 }])
    const alternative = travel(actor, closest)
    pass(actor, alternative, player, blocked, false)
    assert.ok(distance(alternative, player) > 0.45)
    assert.ok(distance(alternative, before) > 1.2)
    assert.ok(!blocked.test(alternative.x, alternative.z, 0.38))
    // Crossing the centreline at walking speed must not flip the
    // pedestrian to the opposite side of the player in a single frame.
    for (const speed of [-2.3, 2.3]) {
      let prior: Point | undefined
      for (let frame = -90; frame <= 90; frame++) {
        const t = frame / 60
        const p = travel(actor, closest + t)
        const yaw = -0.935
        const crossing = { x: x - speed * t * Math.sin(yaw), z: z - speed * t * Math.cos(yaw), yaw, speed }
        pass(actor, p, crossing, game.physics, false)
        assert.ok(distance(crossing, p) > 0.72)
        if (prior) assert.ok(distance(prior, p) < 2.6 / 60)
        prior = p
      }
    }
    // Keep the camera away from the actual avatar. Replaying this frame
    // while driving must restore the unmodified world-space trajectory.
    for (const walking of [true, false, true]) {
      game.walking = walking
      people.update(x + 8, z, closest, 160)
      const batch = people.root.children.find((b) => b.name === 'Paseantes 2 / 0') as InstancedMesh
      assert.equal(batch.count, 1)
      batch.getMatrixAt(0, matrix)
      const expected = walking ? before : travel(actor, closest)
      assert.ok(distance({ x: matrix.elements[12], z: matrix.elements[14] }, expected) < 0.001)
    }
  }
})
