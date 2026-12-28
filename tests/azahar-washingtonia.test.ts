import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh } from 'three'
import { drive } from '../src/azahar/drive.ts'
import { porch } from '../src/azahar/roofs.ts'
import { Site } from '../src/heritage/site.ts'
import { Batch } from '../src/world/batch.ts'
import { town } from './fixture.ts'

test('both Washingtonias share the bed atlas and meet the solid crown without an open rim', () => {
  const site = new Site(town([]), [], 'porch', 0, 0, 54)
  drive(site, 0, new Batch(), new Batch())
  assert.equal(site.near.children.length, 1)
  const mesh = site.near.children[0]
  assert.ok(mesh instanceof Mesh && mesh.material.alphaTest > 0)
  const { position, uv, gardenLight } = mesh.geometry.attributes
  const core = site.main.build()
  const points = core.attributes.position
  const solid = new Set(
    Array.from({ length: points.count }, (_, i) => [points.getX(i), points.getY(i), points.getZ(i)].join(',')),
  )
  const pixels = mesh.material.map.image.data
  let cut = 0
  for (let y = 176; y < 208; y++) {
    const alpha = (x: number) => pixels[(y * 256 + x) * 4 + 3]
    // Keep the adjoining leaf cutouts clear and the inner skin opaque.
    assert.equal(alpha(192), 0)
    for (let x = 196; x < 232; x++) assert.equal(alpha(x), 255)
    for (let x = 232; x < 256; x++) if (alpha(x)) cut++
  }
  assert.ok(cut > 180 && cut < 570)
  for (const side of [-2.47, 2.47]) {
    const [x, y, z] = porch(side, 0.068 + 0.158, 1.66)
    const height = 2.29 + side * 0.023
    const rim = new Set<string>()
    let scars = 0
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i) * 256,
        v = uv.getY(i) * 256
      if (u <= 192 || v < 176 || v >= 208) continue
      const px = position.getX(i),
        py = position.getY(i),
        pz = position.getZ(i)
      if (Math.hypot(px - x, pz - z) > 1) continue
      const t = (py - y) / height
      assert.ok(gardenLight.getX(i) > 0)
      assert.ok(
        Math.hypot(px - x - 1.04 * 0.15 * t * t, pz - z - 1.04 * (-0.13 * t + 0.05 * Math.sin(4 * t))) < 0.205,
      )
      if (u > 232) scars++
      else if (Math.abs(t - 1) < 1e-5) rim.add([px, py, pz].join(','))
    }
    assert.equal(rim.size, 10)
    for (const point of rim) assert.ok(solid.has(point))
    assert.ok(scars >= 160)
  }
  core.dispose()
  mesh.geometry.dispose()
  mesh.material.map.dispose()
  mesh.material.dispose()
})
