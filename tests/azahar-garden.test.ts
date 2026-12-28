import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Triangle, Vector3 } from 'three'
import { deck, island, mainPool, pockets, smallPool } from '../src/azahar/basins.ts'
import { pavedDrive } from '../src/azahar/floor.ts'
import { details, garden } from '../src/azahar/garden.ts'
import { lightFoliage } from '../src/azahar/garden-lights.ts'
import { leafVeins, packLeafUV, paddle, sword } from '../src/azahar/leaves.ts'
import { angle, east, gardenPlot, local, south, walls, world } from '../src/azahar/site.ts'
import { Site, type Solid } from '../src/heritage/site.ts'
import { inside, TAU } from '../src/math.ts'
import { geometry } from '../src/trees/geometry.ts'
import type { Planting } from '../src/trees/planting.ts'
import { Batch, colorMaterial } from '../src/world/batch.ts'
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
            if (y < 0.28 && z < 0) {
              const base = world(x, z)
              assert.ok(!pavedDrive(base.x, base.z), where + ' grows through the drive')
            }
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

function overIsland(x: number, z: number) {
  return Math.hypot(x - island.x, z - island.z) < 5
}

test('cypress and terrace sprays fit their planting beds and use only the green atlas swatch', () => {
  const { sprays } = makeGarden()
  const g = sprays.build()
  const p = g.getAttribute('position')
  const uv = g.getAttribute('uv')
  const counts = [0, 0]
  const pocket = pockets[1]
  let roots = 0,
    canopy = 0,
    skirt = 0
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i)
    if (overIsland(x, z)) continue
    const radius = Math.hypot(x - pocket.x, z - pocket.z)
    if (radius < 2) {
      const h = p.getY(i) - 0.07
      assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 0.25 && uv.getY(i) >= 0 && uv.getY(i) <= 0.5)
      assert.ok(z > 10.32 && h > -0.055 && h < 4.3)
      if (h < 0) roots++
      if (h < 2.14) {
        assert.ok(radius < pocket.r - 0.04)
        if (h > 0.3) skirt++
      } else canopy++
      continue
    }
    const side = x > 0 ? 0 : 1
    const [cx, cz, r] = side ? [-39.87, 3.47, 0.67] : [2.53, 19.04, 0.54]
    assert.ok(Math.hypot(x - cx, z - cz) < 1.55 * r + 0.14)
    assert.ok(x < 3.5 && x > -41)
    assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 0.25 && uv.getY(i) >= 0 && uv.getY(i) <= 0.5)
    counts[side]++
  }
  assert.ok(counts.every((n) => n > 0))
  assert.ok(roots > 50 && skirt > 40 && canopy > 20)
  const ids = g.index!.array
  let faces = 0
  for (let i = 0; i < ids.length; i += 3) {
    if (
      !overIsland(p.getX(ids[i]), p.getZ(ids[i])) &&
      Math.hypot(p.getX(ids[i]) - pocket.x, p.getZ(ids[i]) - pocket.z) >= 2
    )
      faces++
  }
  assert.ok(faces < 600)
  g.dispose()
})

test('the island fringe hangs from the solid fans and stays on the porch palm swatch', () => {
  const { site, sprays } = makeGarden()
  const core = site.main.build()
  const p = core.attributes.position
  const solid = new Set<string>()
  for (let i = 0; i < p.count; i++) {
    if (overIsland(p.getX(i), p.getZ(i))) solid.add([p.getX(i), p.getY(i), p.getZ(i)].join(','))
  }
  const g = sprays.build()
  const { position, uv, normal, color } = g.attributes
  let joins = 0,
    hanging = 0
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i)
    if (!overIsland(x, z)) continue
    assert.ok(y > 6 && y < 14)
    for (const v of [color.getX(i), color.getY(i), color.getZ(i)]) assert.ok(v >= 0 && v <= 1)
    const u = uv.getX(i) * 256,
      v = uv.getY(i) * 256
    assert.ok(u >= 194 && u < 254 && v >= 131 && v < 175)
    if (v < 145) {
      assert.ok(solid.has([x, y, z].join(',')), 'detached from the opaque blade')
      joins++
    }
  }
  const ids = g.index!.array
  const face = new Triangle()
  const n = new Vector3(),
    corner = new Vector3()
  for (let i = 0; i < ids.length; i += 3) {
    face.a.fromBufferAttribute(position, ids[i])
    if (!overIsland(face.a.x, face.a.z)) continue
    face.b.fromBufferAttribute(position, ids[i + 1])
    face.c.fromBufferAttribute(position, ids[i + 2])
    face.getNormal(n)
    for (let j = 0; j < 3; j++) {
      const id = ids[i + j],
        next = ids[i + ((j + 1) % 3)]
      assert.ok(n.dot(corner.fromBufferAttribute(normal, id)) > 0, 'inverted pleat')
      if (uv.getY(id) * 256 < 160 && uv.getY(next) * 256 > 165 && position.getY(id) - position.getY(next) > 0.4)
        hanging++
    }
  }
  assert.ok(joins > 200 && hanging > 150)
  g.dispose()
  core.dispose()
})

test('lower foliage stays inside the mulch and the overhanging blades clear a walker', () => {
  const { site } = makeGarden()
  const pocket = pockets[1]
  const top = 0.07 + 2.1
  const triangle = new Triangle()
  const normal = new Vector3()
  const corner = new Vector3()
  let overhang = 0
  let area = 0,
    west = Infinity,
    east = -Infinity,
    high = 0
  for (const batch of [site.main, site.fine]) {
    const g = batch.build()
    const ids = g.index!.array
    const { position: p, normal: n, uv } = g.attributes
    for (let i = 0; i < ids.length; i += 3) {
      const { a, b, c } = triangle
      a.fromBufferAttribute(p, ids[i])
      if (Math.hypot(a.x - pocket.x, a.z - pocket.z) > 2.5) continue
      b.fromBufferAttribute(p, ids[i + 1])
      c.fromBufferAttribute(p, ids[i + 2])
      triangle.getNormal(normal)
      // Only broad blades in the shadow-casting batch count toward
      // the fan. Stalks and short swords share the same paint.
      if (batch === site.main && uv.getY(ids[i]) > 1024.22) {
        area += triangle.getArea()
        west = Math.min(west, a.x, b.x, c.x)
        east = Math.max(east, a.x, b.x, c.x)
        high = Math.max(high, a.y, b.y, c.y)
      }
      // Only the part of each triangle below head height needs to fit.
      // Check the clipped endpoints as well as the original corners.
      for (const [j, v] of [a, b, c].entries()) {
        assert.ok(normal.dot(corner.fromBufferAttribute(n, ids[i + j])) > 0, 'fold turned inside out')
        assert.ok(v.z > 10.32, 'terrace glass')
        const radius = Math.hypot(v.x - pocket.x, v.z - pocket.z)
        if (v.y > top) {
          if (radius > pocket.r) overhang++
          continue
        }
        assert.ok(radius < pocket.r)
        for (const end of [a, b, c]) {
          if (end.y <= top) continue
          corner.lerpVectors(v, end, (top - v.y) / (end.y - v.y))
          assert.ok(Math.hypot(corner.x - pocket.x, corner.z - pocket.z) < pocket.r)
        }
      }
    }
    g.dispose()
  }
  assert.ok(overhang > 0)
  assert.ok(area > 7 && area < 9, 'terrace blade surface in square metres')
  assert.ok(east - west > 3.6 && east - west < 4.3, 'terrace fan span')
  assert.ok(high - 0.07 > 3.7 && high - 0.07 < 4.2, 'terrace spear height')
})

test('torn margins add no faces and the vein coordinates stay off the villa walls', () => {
  const paint = colorMaterial()
  lightFoliage(paint, { value: 0 })
  leafVeins(paint)
  const measure = (age: number) => {
    const leaves = new Batch()
    leaves.quad([1, 0, 2], [2, 0, 2], [2, 1, 2], [1, 1, 2], 0xffffff)
    paddle(leaves, [0, 0, 0], 0.41, 1.24, 2.46, 0.84, 0.28, age, 0.36, 0x4c774f, 1.07, 0.39)
    sword(leaves, [1, 0, 0], 0.8, 0.43, 0.7, 0.36, 0.04, 0.16, 0x708e49, 1.12)
    const mesh = leaves.addTo(new Group(), paint)!
    packLeafUV(mesh)
    const g = mesh.geometry
    const uv = g.attributes.uv
    assert.ok(uv.normalized && uv.array instanceof Uint8Array)
    for (let i = 0; i < 4; i++) assert.equal(uv.getY(i), 0)
    const ids = g.index!.array
    // The stalk and wall, parallel veins on a sword, and lateral veins
    // on a paddle each use a separate band over the whole triangle.
    const band = (i: number) => (uv.getY(i) === 0 ? 0 : uv.getY(i) < 0.22 ? 1 : 2)
    const regions = new Set<number>()
    let margins = 0
    for (let i = 4; i < uv.count; i++) if (band(i) === 2 && (uv.getX(i) === 0 || uv.getX(i) === 1)) margins++
    for (let i = 0; i < ids.length; i += 3) {
      const region = band(ids[i])
      regions.add(region)
      assert.equal(band(ids[i + 1]), region)
      assert.equal(band(ids[i + 2]), region)
    }
    assert.equal(regions.size, 3)
    g.dispose()
    return { margins, faces: ids.length / 3 }
  }
  const newLeaf = measure(0.15),
    oldLeaf = measure(0.89)
  assert.ok(newLeaf.margins > 0 && oldLeaf.margins > newLeaf.margins)
  assert.equal(oldLeaf.faces, newLeaf.faces)
  paint.dispose()
})

test('garden meshes are finite with distinct elevated crowns and modest close detail', () => {
  const { site, sprays } = makeGarden()
  assert.ok(site.main.count < 3000 && site.fine.count < 2400)
  assert.ok(site.main.count + site.fine.count + sprays.count <= 5847)
  for (const batch of [site.main, site.fine]) {
    const g = batch.build()
    for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite))
    assert.ok(
      g.attributes.color.array.every((v) => v >= 0 && v <= 1),
      'keep the packed colour buffer',
    )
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
