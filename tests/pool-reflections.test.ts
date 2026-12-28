import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Mesh } from 'three'
import { poolAtlas, poolProbes, stripAt } from '../src/estates/glints.ts'
import { createEstates } from '../src/estates/index.ts'
import { pools, waterHeight } from '../src/estates/pools.ts'
import { inside } from '../src/math.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets(),
  rows = pools(streets, []),
  views = poolProbes(rows)

test('every panorama looks out from water inside its own ring and owns a distinct atlas strip', () => {
  const { width, height } = poolAtlas
  const pixels = new Uint8Array(width * height)
  assert.equal(views.length, rows.length)
  assert.equal(new Set(views.map((v) => v.pool)).size, rows.length)
  const manifest = views.map(({ x, z, pool, radius }, i) => {
    const y = waterHeight(streets, pool)
    assert.ok(
      inside(
        x,
        z,
        pool.ring.flatMap((r) => [r.x, r.z]),
      ),
    )
    assert.ok(y >= streets.surface(x, z) - 0.0001)
    const rect = stripAt(i)
    assert.ok(
      rect.top >= 0 && rect.top + rect.height <= height && rect.left >= 0 && rect.left + rect.width <= width,
    )
    for (let v = rect.top; v < rect.top + rect.height; v++)
      for (let u = rect.left; u < rect.left + rect.width; u++) assert.equal(pixels[v * width + u]++, 0)
    return [x.toFixed(2), y.toFixed(2), z.toFixed(2), radius.toFixed(2), rect]
  })
  // A change of order, radius or camera requires another bake (reflections.mjs pools).
  assert.equal(
    createHash('sha256').update(JSON.stringify(manifest)).digest('hex'),
    '17df637058400a16e5055209de46c65b1d9377767aa0ad6d765dda4472e8e549',
  )
})

test('the pool reflection image fits the declared atlas', () => {
  const img = readFileSync(new URL('../public/art/pools.webp', import.meta.url))
  assert.equal(img.toString('ascii', 8, 12), 'WEBP')
  const extended = img.toString('ascii', 12, 16) === 'VP8X'
  assert.equal(extended ? img.readUIntLE(24, 3) + 1 : img.readUInt16LE(26) & 16383, poolAtlas.width)
  assert.equal(extended ? img.readUIntLE(27, 3) + 1 : img.readUInt16LE(28) & 16383, poolAtlas.height)
})

test('a batched pool face points to one panorama, even after the cells stream back in', () => {
  const estates = createEstates({ streets } as Assets)
  const checked = new Set<number>()
  for (const i of [0, 13, 1, 0]) {
    const { x, z } = views[i]
    estates.update(x, z, i, 97, false, 50)
    let active = false
    estates.root.traverseVisible((mesh) => {
      if (!(mesh instanceof Mesh) || mesh.material.name !== 'Guadalmina · agua') return
      const { poolSite: sites, position } = mesh.geometry.attributes
      assert.equal(sites.count, position.count)
      const index = mesh.geometry.getIndex()!
      for (let t = 0; t < index.count; t += 3) {
        const a = index.getX(t),
          slot = sites.getZ(a) - 1
        assert.equal(sites.getZ(index.getX(t + 1)), slot + 1)
        assert.equal(sites.getZ(index.getX(t + 2)), slot + 1)
        if (slot < 0) continue // fountain
        const view = views[slot]
        assert.ok(view)
        assert.ok(Math.abs(sites.getX(a) - view.x) < 0.0002 && Math.abs(sites.getY(a) - view.z) < 0.0002)
        assert.ok(Math.abs(sites.getW(a) - view.radius) < 0.0002)
        assert.ok(Math.abs(position.getY(a) - waterHeight(streets, view.pool)) < 0.0002)
        if (i === slot) active = true
        checked.add(slot)
      }
    })
    assert.ok(active, 'missing water surface ' + i)
  }
  assert.ok(checked.size > 4)
})
