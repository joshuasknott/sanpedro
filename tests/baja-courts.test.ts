import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { Collision } from '../src/game/collision.ts'
import { centroid, edges, inside } from '../src/math.ts'
import { estate, plan } from '../src/villas/plan.ts'
import { terraces } from '../src/villas/porches.ts'
import { roof } from '../src/villas/roof.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

// Interior points of the six surveyed voids and east/west offsets to solid
// roof on both sides. Neither building order nor the cuts between wings matter.
const courts = [
  [-838.68, 1468.84, 7],
  [-826.87, 1457.84, 6],
  [-1242.46, 812.9, 8],
  [-1155.55, 1420.8, 3], // small lightwell beside the larger patio
  [-1141.99, 1418.96, 6],
  [-884.04, 1173.62, 11],
] as const

const streets = loadStreets()
const collision = new Collision(streets)
const roofs = new Batch()
const porches = new Batch()
const upper: number[][] = []
for (const [floors, style, ...p] of streets.data.buildings) {
  const { x, z } = centroid(p)
  if (!courts.some(([u, v]) => Math.hypot(x - u, z - v) < 60)) continue
  let area = 0,
    min = Infinity,
    max = -Infinity
  edges(p, (a, b, c, d) => {
    area += (b * c - a * d) / 2
    const y = streets.height(a, b)
    min = Math.min(min, y)
    max = Math.max(max, y)
  })
  const base = min + (max - min) * 0.43 + 0.12
  const lot = { x, z, floors, style, p, base, area }
  if (!estate(lot)) continue
  const villa = plan(lot, streets)
  for (const tier of villa.tiers ?? []) if (tier.start) upper.push(tier.p)
  if (villa.upper) upper.push(villa.upper.p)
  roof(villa, roofs, roofs)
  terraces(villa, porches, porches)
}

const material = new MeshBasicMaterial({ side: DoubleSide })
const caps = new Mesh(roofs.build(), material)
const verandas = new Mesh(porches.build(), material)
after(() => {
  caps.geometry.dispose()
  verandas.geometry.dispose()
  material.dispose()
})

function covered(mesh: Mesh, x: number, z: number) {
  const ray = new Raycaster(new Vector3(x, streets.surface(x, z) + 50, z), new Vector3(0, -1, 0))
  return ray.intersectObject(mesh, false).length > 0
}

test('roofed wings remain on both sides of every Baja courtyard', () => {
  for (const [x, z, offset] of courts) {
    for (const u of [x - offset, x + offset]) {
      assert.ok(streets.inBuilding(u, z), `missing footprint at ${u}, ${z}`)
      assert.ok(covered(caps, u, z), `missing roof at ${u}, ${z}`)
    }
  }
})

for (const [x, z] of courts) {
  test(`Baja courtyard at ${x}, ${z} stays open from ground to sky`, () => {
    const obstructions = []
    if (streets.inBuilding(x, z)) obstructions.push('footprint')
    if (collision.test(x, z, 0.31, false)) obstructions.push('wall')
    if (upper.some((p) => inside(x, z, p))) obstructions.push('upper storey')
    if (covered(caps, x, z)) obstructions.push('roof')
    if (covered(verandas, x, z)) obstructions.push('porch')
    assert.deepEqual(obstructions, [])
  })
}
