import assert from 'node:assert/strict'
import test from 'node:test'
import { layout, type Solid } from '../src/estates/layout.ts'
import { tendedGround } from '../src/estates/paths.ts'
import { pools, poolTerraces } from '../src/estates/pools.ts'
import { Collision } from '../src/game/collision.ts'
import { drivewayMask } from '../src/groundcover/driveways.ts'
import { distance } from '../src/math.ts'
import { geometry } from '../src/trees/geometry.ts'
import { hedgeSprays } from '../src/trees/hedge.ts'
import { inLevanteBed, levanteGardens } from '../src/trees/levante.ts'
import { plantings } from '../src/trees/planting.ts'
import { nearPolygon, plantingSites } from '../src/trees/siting.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const barriers: Solid[] = []
layout(barriers)
pools(streets, barriers)
const local = ({ x, z }: { x: number; z: number }) => x > -1666 && x < -1588 && z > 1160 && z < 1235
const all = plantings(streets)
const plants = all.plants.filter(local)
const trunks = all.solids.filter(local)
const nearby = barriers.filter(local)
const fitted = levanteGardens.map(([kind, x, z, width, height, yaw, tone]) => ({
  kind,
  x,
  z,
  width,
  height,
  yaw,
  tone,
}))
const shrub = (kind: string) => kind === 'hedge' || kind === 'oleander'

test('Calle 4C replaces the west row, southern gums and forecourt palm with their collisions', () => {
  for (const p of [...plants, ...trunks]) assert.ok(!inLevanteBed(p.x, p.z))
  const fixed = new Collision(streets)
  fixed.add(nearby)
  fixed.add(trunks.filter((t) => !fitted.some((p) => distance(t, p) === 0)))
  for (const tree of fitted) {
    assert.deepEqual(
      plants.filter((p) => distance(p, tree) < 1.25),
      [tree],
    )
    assert.equal(trunks.filter((t) => distance(t, tree) === 0).length, shrub(tree.kind) ? 0 : 1)
    assert.ok(!fixed.test(tree.x, tree.z, 0.65))
  }
  assert.ok(plants.some((p) => p.kind === 'date' && p.x === -1633.75 && p.z === 1208.75))
  for (const { x, z } of plants) {
    assert.ok(!(x > -1648 && x < -1639 && z > 1193 && z < 1216))
    assert.ok(!(x > -1606 && x < -1600 && z > 1174 && z < 1182))
  }
})

test('both pool stairs lead to the lawn and the forecourt stays walkable beside the parking area', () => {
  const world = new Collision(streets)
  world.add(nearby)
  world.add(trunks)
  const angle = Math.atan2(5.15, 13.11)
  function check(u: number, d: number) {
    const x = -1626.715 + u * Math.cos(angle) + d * Math.sin(angle)
    const z = 1196.435 - u * Math.sin(angle) + d * Math.cos(angle)
    assert.ok(!world.test(x, z, 0.31))
  }
  for (let d = -8.4; d <= 8.5; d += 0.15) check(1.65, d)
  for (const d of [-8.44, 8.59]) for (let u = 1.65; u >= -9; u -= 0.15) check(u, d)
  for (let z = 1174; z <= 1198; z += 0.2) assert.ok(!world.test(-1604 + (z - 1174) * 0.2, z, 0.31))
})

test('swaying foliage clears the villa, terrace, water, walls and approaches in both detail levels', () => {
  const paving = [...tendedGround, ...poolTerraces(streets)]
  const houses = streets.data.buildings.map((b) => b.slice(2))
  const drive = drivewayMask(streets),
    sites = plantingSites(streets)
  let triangles = 0
  for (const tree of fitted) {
    const { kind, x, z, width } = tree
    assert.ok(sites.free(x, z, 0.5, shrub(kind), false, shrub(kind) ? width * 1.4 : 0))
    const walls = nearby.filter((o) => distance(o, tree) < 9)
    const paths = paving.filter((p) => nearPolygon(x, z, p, 9))
    const wings = houses.filter((p) => nearPolygon(x, z, p, 9))
    hedgeSprays(tree, (part) => {
      const c = Math.cos(part.yaw) * part.width,
        s = Math.sin(part.yaw) * part.width
      const base = streets.surface(x, z) + (part.lift ?? 0)
      for (const level of [0, 1] as const) {
        const mesh = geometry(part.kind, level)
        if (level === 0) triangles += mesh.index!.count / 3
        const { position: p, treeShape: b } = mesh.attributes
        for (let i = 0; i < p.count; i++)
          for (const sign of [-1, 1]) {
            const u = p.getX(i) + sign * b.getX(i),
              v = p.getZ(i) + sign * b.getZ(i)
            const a = x + c * u + s * v,
              d = z - s * u + c * v
            assert.ok(!wings.some((r) => nearPolygon(a, d, r, 0.45)))
            const y = base + part.height * (p.getY(i) + sign * b.getY(i))
            if (y - streets.surface(a, d) > 3.5) continue
            assert.ok((streets.nearest(a, d)?.edge ?? Infinity) > 2.6)
            assert.ok(!drive(a, d, 0.28) && !paths.some((r) => nearPolygon(a, d, r, 0.28)))
            for (const w of walls) assert.ok(Math.hypot(a - w.x, d - w.z) > w.r + 0.28)
          }
        mesh.dispose()
      }
    })
  }
  assert.ok(triangles < 9000)
})
