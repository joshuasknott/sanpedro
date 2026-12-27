import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Texture, Vector3, type InstancedMesh } from 'three'
import { generate, loadMap } from '../scripts/map/placements.ts'
import { layout } from '../src/estates/layout.ts'
import { pools } from '../src/estates/pools.ts'
import { Collision, type Disc } from '../src/game/collision.ts'
import { coastalPaths } from '../src/game/paths/index.ts'
import { distance, edges, Grid, type Point } from '../src/math.ts'
import { createParque } from '../src/parque/index.ts'
import { createParking } from '../src/parque/parking.ts'
import { createPatio } from '../src/patio/index.ts'
import { benches, east, south } from '../src/parque/sites.ts'
import { wardrobe } from '../src/people/figures.ts'
import { createPeople } from '../src/people/index.ts'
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
  assert.equal(locals.filter((a) => a.mode === 'walk').length, 8)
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
