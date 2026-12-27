import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, MultiplyBlending, RepeatWrapping } from 'three'
import { island, pockets } from '../src/azahar/basins.ts'
import { details } from '../src/azahar/garden.ts'
import { Site } from '../src/heritage/site.ts'
import { town } from './fixture.ts'

const site = new Site(town([]), [], 'palms', 0, 0, 50)
const y = 0.07
details(site, y)

test('one near pass adds palm scars without duplicating the shadow caster', () => {
  assert.equal(site.near.children.length, 1)
  const mesh = site.near.children[0]
  assert.ok(mesh instanceof Mesh)
  assert.ok(!mesh.castShadow && !mesh.material.depthWrite)
  assert.equal(mesh.material.blending, MultiplyBlending)
  assert.ok(mesh.material.premultipliedAlpha)
  const map = mesh.material.map
  assert.equal(map.wrapT, RepeatWrapping)
  assert.ok(map.generateMipmaps && map.image.data.byteLength <= 1024 * 1024)
  assert.ok(mesh.geometry.index.count / 3 < 900)

  // A crack in the UV seam or a mismatch between the two trunk profiles
  // would show as a floating stripe against the water or house.
  const main = site.main.build().attributes.position
  const xyz = (a: typeof main, i: number) => [a.getX(i), a.getY(i), a.getZ(i)].join(',')
  const points = new Set(Array.from({ length: main.count }, (_, i) => xyz(main, i)))
  const { position, uv } = mesh.geometry.attributes
  const regions = new Set()
  for (let i = 0; i < position.count; i++) {
    if (uv.getX(i) < 0.5) {
      assert.ok(points.has(xyz(position, i)))
      continue
    }
    assert.ok(Math.abs(position.getY(i) - (y - 0.035)) < 1e-5)
    const bed = [{ ...island, r: 0.76 }, ...pockets].find(
      (p) => Math.hypot(position.getX(i) - p.x, position.getZ(i) - p.z) <= p.r + 0.00001,
    )
    assert.ok(bed)
    regions.add(bed.x)
    assert.equal(uv.getY(i) > 0.5, bed === pockets[1])
  }
  assert.equal(regions.size, 3)
})

test('fallen leaves lie in the recessed soil and the understory stays below the citrus crown', () => {
  const p = site.fine.build().attributes.position
  const pocket = pockets[1]
  let litter = 0,
    lowLeaves = 0
  for (let i = 0; i < p.count; i++) {
    const d = Math.hypot(p.getX(i) - pocket.x, p.getZ(i) - pocket.z)
    if (d > 1.6) continue
    const h = p.getY(i) - y
    if (h < 0) {
      assert.ok(d < pocket.r)
      if (h >= -0.035) litter++
    }
    if (h > 0.06 && h < 0.34 && d < pocket.r) lowLeaves++
  }
  assert.ok(litter > 100 && lowLeaves > 100)
})
