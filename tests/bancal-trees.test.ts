import assert from 'node:assert/strict'
import test from 'node:test'
import { bancalSolids } from '../src/estates/bancal.ts'
import { layout, type Solid } from '../src/estates/layout.ts'
import { tendedGround } from '../src/estates/paths.ts'
import { pools, poolTerraces } from '../src/estates/pools.ts'
import { solarCanopy } from '../src/estates/solar.ts'
import { Collision } from '../src/game/collision.ts'
import { drivewayMask } from '../src/groundcover/driveways.ts'
import { distance } from '../src/math.ts'
import { bancalGardens, inBancalBed } from '../src/trees/bancal.ts'
import { geometry } from '../src/trees/geometry.ts'
import { hedgeSprays } from '../src/trees/hedge.ts'
import { plantings } from '../src/trees/planting.ts'
import { nearPolygon, plantingSites } from '../src/trees/siting.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const local = ({ x, z }: { x: number; z: number }) => x > -1416 && x < -1320 && z > 925 && z < 1027
const solids: Solid[] = []
layout(solids)
pools(streets, solids)
const barriers = [...solids.filter(local), ...bancalSolids, ...solarCanopy.posts]
const fitted = bancalGardens.map(([kind, x, z, width, height, yaw, tone]) => ({
  kind,
  x,
  z,
  width,
  height,
  yaw,
  tone,
}))

test('Calle 16 keeps the raised bed and removes both misplaced pines and their trunk collisions', () => {
  const all = plantings(streets)
  const plants = all.plants.filter(local),
    trunks = all.solids.filter(local)
  for (const [x, z] of [
    [-1358.324, 955.534],
    [-1335.989, 974.46],
  ])
    assert.ok(inBancalBed(x, z))
  for (const p of [...plants, ...trunks]) assert.ok(!inBancalBed(p.x, p.z))
  for (const [x, z] of [
    [-1378.28, 955.94],
    [-1377.47, 954.86],
    [-1376.55, 954],
  ])
    assert.ok(plants.some((p) => p.x === x && p.z === z))
  const collision = new Collision(streets)
  collision.add(barriers)
  collision.add(trunks.filter((t) => !fitted.some((p) => distance(p, t) === 0)))
  for (const tree of fitted) {
    const near = plants.filter((p) => distance(p, tree) < 1.25)
    assert.deepEqual(near, [tree])
    assert.ok(!collision.test(tree.x, tree.z, 0.65))
    const shrub = tree.kind === 'hedge' || tree.kind === 'oleander'
    assert.equal(trunks.filter((t) => distance(tree, t) === 0).length, shrub ? 0 : 1)
  }
})

test('moving crowns clear the villa wings and leave the gate, landings and pool decks open', () => {
  const drive = drivewayMask(streets),
    sites = plantingSites(streets)
  const paving = [...tendedGround, ...poolTerraces(streets)]
  const buildings = streets.data.buildings.map((b) => b.slice(2))
  for (const tree of fitted) {
    const { x, z, kind, width } = tree
    const shrub = kind === 'hedge' || kind === 'oleander'
    assert.ok(sites.free(x, z, 0.5, shrub, false, shrub ? 1.4 * width : 0))
    const wall = barriers.filter((p) => distance(p, tree) < 9)
    const paths = paving.filter((r) => nearPolygon(x, z, r, 9))
    const houses = buildings.filter((r) => nearPolygon(x, z, r, 9))
    hedgeSprays(tree, (part) => {
      const c = Math.cos(part.yaw) * part.width,
        s = Math.sin(part.yaw) * part.width
      const y = streets.surface(x, z) + (part.lift ?? 0)
      for (const level of [0, 1] as const) {
        const mesh = geometry(part.kind, level)
        const { position: p, treeShape: b } = mesh.attributes
        for (let i = 0; i < p.count; i++)
          for (const sign of [-1, 1]) {
            const u = p.getX(i) + sign * b.getX(i),
              v = p.getZ(i) + sign * b.getZ(i)
            const a = x + c * u + s * v,
              d = z - s * u + c * v
            assert.ok(!houses.some((r) => nearPolygon(a, d, r, 0.45)))
            if (y + part.height * (p.getY(i) + sign * b.getY(i)) - streets.surface(a, d) > 3.5) continue
            assert.ok((streets.nearest(a, d)?.edge ?? Infinity) > 2.6)
            assert.ok(!drive(a, d, 0.28) && !paths.some((r) => nearPolygon(a, d, r, 0.28)))
            for (const o of wall) assert.ok(Math.hypot(a - o.x, d - o.z) > o.r + 0.28)
          }
        mesh.dispose()
      }
    })
  }
})
