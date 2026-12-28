import assert from 'node:assert/strict'
import test from 'node:test'
import { deck, island, mainPool, pockets, smallPool } from '../src/azahar/basins.ts'
import { details, garden } from '../src/azahar/garden.ts'
import { angle, east, gardenPlot, local, south, walls } from '../src/azahar/site.ts'
import { Site, type Solid } from '../src/heritage/site.ts'
import { inside, TAU } from '../src/math.ts'
import { geometry } from '../src/trees/geometry.ts'
import type { Planting } from '../src/trees/planting.ts'
import { town } from './fixture.ts'

function makeGarden() {
  const streets = town([])
  const plants: Planting[] = []
  const solids: Solid[] = []
  const site = new Site(streets, solids, 'garden', east, south, 60, angle)
  garden(streets, plants, solids)
  const sprays = details(site, 0.07)
  return { plants, solids, site, sprays }
}

test('garden leaves the through-drive, gate recesses and side walk free', () => {
  const { plants, solids } = makeGarden()
  assert.ok(plants.every(({ yaw }) => yaw >= 0 && yaw < TAU))
  for (const p of [...plants, ...solids]) {
    const { x, z } = local(p.x, p.z)
    const r = 'r' in p ? p.r : 0
    const at = `${x.toFixed(2)}, ${z.toFixed(2)}`
    assert.ok(gardenPlot(p.x, p.z), at)
    assert.ok(z <= -9.6 || z >= -3.9, at)
    assert.ok(z + r < -9.25 || z - r > -3.9, at)
    if (x > -1.6 || x < -38) assert.ok(z - r > -2.9 || z + r < -9.65, at)
    if (z >= -2.4 && z <= 24.8) assert.ok(x + r < 0.25 || x - r > 1.72, at)
  }
  for (const p of plants) {
    const { x, z } = local(p.x, p.z)
    if (z > 0 && z < 22 && x > 0 && ['hedge', 'oleander', 'bougainvillea'].includes(p.kind)) {
      assert.ok(x - 1.24 * p.width > 1.35, 'shrub intrudes on side walk')
    }
  }
  assert.ok(plants.some((p) => p.kind === 'date'))
  assert.ok(plants.some((p) => p.kind === 'fan'))
  assert.ok(plants.some((p) => p.kind === 'carob' && local(p.x, p.z).x < -35))
})

test('shrubs stay inside the angled returns on both streets', () => {
  const { plants } = makeGarden()
  // Test both crown shapes and the actual instance rotation. Checking only
  // the trunk leaves the end of a spray free to poke into the pavement.
  for (const tier of [0, 1] as const) {
    for (const kind of ['hedge', 'oleander', 'bougainvillea'] as const) {
      const crown = geometry(kind, tier)
      const vertices = crown.getAttribute('position')
      for (const p of plants) {
        if (p.kind !== kind) continue
        const origin = local(p.x, p.z)
        if (origin.z < -4.13 || (origin.x > -37 && origin.x < 0)) continue
        const c = Math.cos(p.yaw + angle) * p.width
        const s = Math.sin(p.yaw + angle) * p.width
        for (let i = 0; i < vertices.count; i++) {
          const x = origin.x + vertices.getX(i) * c + vertices.getZ(i) * s
          const z = origin.z + vertices.getZ(i) * c - vertices.getX(i) * s
          const west = -40.16 - ((z + 4.13) * 3.96) / 35.58
          const east = 3.31 + ((z + 2.18) * 0.34) / 33.33
          assert.ok(x > west + 0.17 && x < east - 0.17, `${kind} tier ${tier} at ${x.toFixed(2)}, ${z.toFixed(2)}`)
        }
      }
      crown.dispose()
    }
  }
})

test('the broadleaf canopy clears the house, side path and drive through its full growth range', () => {
  const { plants } = makeGarden()
  const footprint = walls.flat()
  const clearance = 0.04 // 35 mm wind displacement and placement rounding
  for (const kind of ['orange', 'carob'] as const) {
    for (const tier of [0, 1] as const) {
      const crown = geometry(kind, tier)
      const p = crown.getAttribute('position')
      const shape = crown.getAttribute('treeShape')
      for (const tree of plants) {
        if (tree.kind !== kind) continue
        const origin = local(tree.x, tree.z)
        const c = Math.cos(tree.yaw + angle) * tree.width
        const s = Math.sin(tree.yaw + angle) * tree.width
        const where = `${kind} at ${origin.x.toFixed(2)}, ${origin.z.toFixed(2)}`
        for (const end of [-1, 1]) {
          for (let i = 0; i < p.count; i++) {
            const u = p.getX(i) + end * shape.getX(i)
            const v = p.getZ(i) + end * shape.getZ(i)
            const x = origin.x + u * c + v * s
            const z = origin.z + v * c - u * s
            const y = (p.getY(i) + end * shape.getY(i)) * tree.height
            if (z > -8.4 && z < -4) assert.ok(y > 2.1, where)
            if (x > 0.2 && x < 1.76 && z > -0.23 && z < 24.8) assert.ok(y > 2.1, where)
            for (const dx of [-clearance, clearance]) {
              for (const dz of [-clearance, clearance]) assert.ok(!inside(x + dx, z + dz, footprint), where)
            }
          }
        }
      }
      crown.dispose()
    }
  }
})

test('only the island fans and recessed tree pockets break the deck', () => {
  const { solids, plants } = makeGarden()
  let fans = 0
  const counts = pockets.map(() => 0)
  for (const p of solids) {
    const { x, z } = local(p.x, p.z)
    if (!inside(x, z, deck)) continue
    assert.ok(!inside(x, z, smallPool))
    if (inside(x, z, mainPool)) {
      assert.ok(Math.hypot(x - island.x, z - island.z) + p.r <= 0.76)
      fans++
    } else {
      const index = pockets.findIndex((b) => Math.hypot(x - b.x, z - b.z) + p.r <= b.r)
      assert.notEqual(index, -1, `unexpected trunk at ${x},${z}`)
      counts[index]++
    }
  }
  assert.equal(fans, 3)
  assert.deepEqual(counts, [1, 2])
  for (const p of plants) {
    const { x, z } = local(p.x, p.z)
    assert.ok(!inside(x, z, mainPool) && !inside(x, z, smallPool))
  }
})

test('cypress sprays stay inside the railings and use only the green atlas swatch', () => {
  const { sprays } = makeGarden()
  const g = sprays.build()
  const p = g.getAttribute('position')
  const uv = g.getAttribute('uv')
  const counts = [0, 0]
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i)
    const side = x > 0 ? 0 : 1
    const [cx, cz, r] = side ? [-39.87, 3.47, 0.67] : [2.53, 19.04, 0.54]
    assert.ok(Math.hypot(x - cx, z - cz) < 1.55 * r + 0.14)
    assert.ok(x < 3.5 && x > -41)
    assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 0.25 && uv.getY(i) >= 0 && uv.getY(i) <= 0.5)
    counts[side]++
  }
  assert.ok(counts.every((n) => n > 0))
  assert.ok(sprays.count < 600)
  g.dispose()
})

test('garden meshes are finite with distinct elevated crowns and modest close detail', () => {
  const { site } = makeGarden()
  assert.ok(site.main.count < 3000 && site.fine.count < 2400)
  for (const batch of [site.main, site.fine]) {
    const g = batch.build()
    for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite))
    const p = g.getAttribute('position')
    if (batch === site.main) {
      const spread = [false, false, false]
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          z = p.getZ(i),
          y = p.getY(i)
        if (Math.hypot(x - island.x, z - island.z) < 5) {
          if (y > 9 && x < island.x - 2.4) spread[0] = true
          if (y > 12 && z < island.z - 1) spread[1] = true
          if (y > 10 && x > island.x + 2.4) spread[2] = true
        }
        if (x > -28 && x < -22 && z < 13) assert.ok(z > 10.32, 'leaves through the terrace glazing')
      }
      assert.ok(spread.every(Boolean), 'island crowns must splay apart above the roof')
    }
    g.dispose()
  }
})
