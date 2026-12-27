import assert from 'node:assert/strict'
import test from 'node:test'
import { deck, mainPool, smallPool, island, pockets } from '../src/azahar/basins.ts'
import { angle, east, level, local, south } from '../src/azahar/site.ts'
import { terrace, teakMaterial } from '../src/azahar/terrace.ts'
import { Site, type Solid } from '../src/heritage/site.ts'
import { edges, inside, mix, TAU } from '../src/math.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const solids: Solid[] = []
const site = new Site(loadStreets(), solids, 'terrace', east, south, 40, angle)
const y = level - site.root.position.y
const water = new Batch()
terrace(site, y, water)
const props = solids.map(({ x, z, r }) => ({ ...local(x, z), r }))
const meshes = [site.main, site.fine, site.stone, water].map((b) => b.build())
const [, , timber, surface] = meshes

function footprint(path: number[]) {
  let sum = 0
  edges(path, (x, z, a, b) => (sum += x * b - z * a))
  return Math.abs(sum) / 2
}

const circle = (r: number, n: number) => 0.5 * n * r * r * Math.sin(TAU / n)

function area(mesh: typeof surface, height: number) {
  const p = mesh.attributes.position
  const index = mesh.index!
  let sum = 0
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i),
      b = index.getX(i + 1),
      c = index.getX(i + 2)
    if ([a, b, c].some((k) => Math.abs(p.getY(k) - height) > 1e-5)) continue
    const dx = (k: number) => p.getX(k) - p.getX(a)
    const dz = (k: number) => p.getZ(k) - p.getZ(a)
    const signed = dz(b) * dx(c) - dx(b) * dz(c)
    assert.ok(signed > 0, 'folded or degenerate horizontal face')
    sum += signed / 2
  }
  return sum
}

test('curved decking, island and water cover the terrace once, with three planting openings', () => {
  const gravel = circle(0.76, 40)
  const holes = pockets.reduce((a, p) => a + circle(p.r, 28), gravel)
  const wet = area(surface, y - 0.092)
  assert.ok(Math.abs(wet - footprint(mainPool) - footprint(smallPool) + circle(island.r, 40)) < 0.001)
  assert.ok(Math.abs(area(timber, y) + wet + holes - footprint(deck)) < 0.001)
  for (const mesh of meshes) {
    const p = mesh.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        h = p.getY(i)
      assert.ok(Number.isFinite(x + z + h))
      // Covered terrace, projecting bedroom and lower western wing.
      if (x <= 0 && x >= -33.4)
        assert.ok(z >= (x >= -7.68 ? 21.06 : x >= -21.02 ? 13.89 : x >= -28.07 ? 10.3 : 10.96))
      if (h > y + 0.08) assert.ok(!inside(x, z, mainPool) && !inside(x, z, smallPool))
    }
  }
})

test('pool rims block a walker while paths between seating, pool and house stay open', () => {
  const clearance = (x: number, z: number) => Math.min(...props.map((p) => Math.hypot(p.x - x, p.z - z) - p.r))
  const sample = (path: number[], closed: boolean, check: (x: number, z: number) => boolean) => {
    edges(
      path,
      (x, z, a, b) => {
        const n = Math.ceil(Math.hypot(a - x, b - z) / 0.1)
        for (let i = 0; i <= n; i++) {
          const u = mix(x, a, i / n),
            v = mix(z, b, i / n)
          assert.ok(check(u, v), u + ', ' + v)
        }
      },
      closed,
    )
  }
  for (const pool of [mainPool, smallPool]) sample(pool, true, (x, z) => clearance(x, z) < 0.31)
  for (const path of [
    [-9.09, 15, -9.09, 19, -9.1, 21, -10.2, 22.36, -11.4, 22.84, -13.9, 22.84],
    [-9.09, 19.5, -8.23, 21.5, -0.42, 21.56],
    [-8.92, 22.5, -8.9, 25.5, -1, 25.5],
    [-29, 13, -29, 19, -29, 24, -26.94, 26.84, -25.45, 27.61, -24, 27.6, -20, 26.9, -15, 24],
  ])
    sample(path, false, (x, z) => clearance(x, z) > 0.31)
})

test('terrace fits the shared batches with a repeatable plank texture', () => {
  const mat = teakMaterial()
  assert.ok(mat.map?.generateMipmaps)
  const data = mat.map!.image.data
  assert.ok(data instanceof Uint8Array && data.byteLength <= 2 * 1024 * 1024)
  assert.ok(meshes.reduce((n, m) => n + m.index!.count / 3, 0) < 5600)
  mat.map!.dispose()
  mat.dispose()
})
