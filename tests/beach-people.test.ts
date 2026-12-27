import assert from 'node:assert/strict'
import test from 'node:test'
import { Group } from 'three'
import { generate, loadMap } from '../scripts/map/placements.ts'
import { boats } from '../src/coast/boats.ts'
import { guadalmina } from '../src/coast/guadalmina.ts'
import { Strand } from '../src/coast/model.ts'
import type { Disc } from '../src/game/collision.ts'
import { Session } from '../src/game/session.ts'
import { placeBanks } from '../src/golf/river.ts'
import { distance, Grid, mix, type Point } from '../src/math.ts'
import { blouse, linen, wardrobe } from '../src/people/figures.ts'
import { travel, travellers } from '../src/people/routes.ts'
import { stations } from '../src/skim/round.ts'
import type { Streets } from '../src/world/town.ts'

// Run the game's actual post, rope, groyne, skiff and golf fence placement.
// Discard the draw queues so the test needs neither a canvas nor an atlas.
function coastSolids(streets: Streets) {
  const solids: Disc[] = []
  const queue = { add() {} }
  const coast: Strand = Object.assign(Object.create(Strand.prototype), {
    root: new Group(),
    level: streets.surface,
    solids,
    main: queue,
    trim: queue,
    shade: queue,
  })
  guadalmina(coast, streets)
  boats(coast)
  placeBanks({
    streets,
    solid(x, z, r) {
      solids.push({ x, z, r })
    },
    main() {},
    close() {},
    text() {},
  })
  return solids
}

test('three December walkers stay on clear sand through both returns', () => {
  const map = loadMap()
  const { streets } = map
  const { trees, roads, urban, paths } = generate(map)
  const game = new Session(streets)
  for (const solids of [trees.solids, roads.solids, urban.solids, coastSolids(streets)]) game.physics.add(solids)
  game.title()
  const titleCar = { x: game.car.x, z: game.car.z }
  const sites = stations(streets)
  const people = travellers(paths)
  const beach = people.filter(({ path }) => sites.some((site) => path.nodes.every((p) => distance(p, site) < 90)))
  assert.equal(beach.length, 3)
  const pair = beach.filter((a) => distance(a.path.nodes[0], sites[0]) < 90)
  assert.equal(pair.length, 2)
  assert.equal(pair[0].path, pair[1].path)

  // Reserve the entire width of the player trails and existing lanes, including
  // the far side of each bend. A metre between samples is smaller than the buffer.
  const occupied = new Grid<Point>(12)
  function reserve(nodes: Point[]) {
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1],
        b = nodes[i]
      const n = Math.ceil(distance(a, b))
      for (let j = 0; j <= n; j++) {
        const x = mix(a.x, b.x, j / n),
          z = mix(a.z, b.z, j / n)
        occupied.add(x, z, { x, z }, 6)
      }
    }
  }
  for (const path of new Set(people.filter((a) => !beach.includes(a)).map((a) => a.path))) reserve(path.nodes)
  for (const spot of [0, 3]) {
    game.roam(spot)
    game.exitOrEnter()
    assert.ok(game.trail?.length)
    reserve(game.trail)
  }
  // Include the full three-metre boardwalks even if the trail ends short.
  for (const [x, z, angle, length] of [
    [-1483.41, 2114.12, -1.101, 26.65],
    [-1117.7, 1781.5, -0.532, 36],
    [-1061, 1731.5, -0.595, 34],
  ]) {
    reserve([
      { x, z },
      { x: x - length * Math.sin(angle), z: z + length * Math.cos(angle) },
    ])
  }

  const hit = { kind: 0 }
  for (const actor of beach) {
    assert.equal(actor.mode, 'walk')
    assert.ok([linen, blouse].includes(wardrobe(actor).style))
    const first = travel(actor, 0)
    const lap = 2 * (actor.path.length + Math.PI * actor.lane)
    assert.ok(travel(actor, 125).distance - first.distance > lap)
    for (let frame = 0; frame <= 125 * 20; frame++) {
      const t = frame / 20
      const p = travel(actor, t)
      const { x, z, yaw } = p
      assert.ok(!game.physics.test(x, z, 1.45, false) && !streets.inBuilding(x, z), 'wall, prop or fence')
      assert.ok(distance(p, titleCar) > 5)
      assert.ok(
        occupied.at(x, z).every((q) => distance(p, q) > 6),
        'existing lane or beach access',
      )
      for (const site of sites) {
        const u = x - site.x,
          v = z - site.z
        const along = -u * Math.sin(site.yaw) - v * Math.cos(site.yaw)
        const across = u * Math.cos(site.yaw) - v * Math.sin(site.yaw)
        assert.ok(Math.abs(across) > 10 + Math.max(0, along) * Math.tan(0.32), 'throw or approach')
      }
      for (const step of [-0.4, 0, 0.4]) {
        const a = x + step * Math.sin(yaw),
          b = z + step * Math.cos(yaw)
        const y = streets.index!.sample(a, b, hit)
        assert.equal(hit.kind, 9, 'sand under both feet')
        assert.ok(streets.shore(a) - b > 12 && y > 0.7, 'above the swash')
      }
      if (actor === pair[0]) {
        const gap = distance(p, travel(pair[1], t))
        assert.ok(gap > 0.9 && gap < 1.65, 'walk abreast without clipping or drifting')
      }
    }
  }
})
