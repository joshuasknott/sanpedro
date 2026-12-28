import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { loadMap } from '../scripts/map/placements.ts'
import { chapel } from '../src/heritage/chapel.ts'
import { island, islandBed } from '../src/heritage/island.ts'
import { Site, type Solid } from '../src/heritage/site.ts'
import { groundTile } from '../src/world/ground.ts'

const { streets, ground } = loadMap()
const solids: Solid[] = []
const site = new Site(streets, solids, 'Capilla', -1432.609, 868.816, 36, (-50 * Math.PI) / 180)
chapel(site)
const material = new MeshBasicMaterial()
const main = site.main.addTo(site.root, material)!
const fine = site.fine.addTo(site.near, material)!
site.root.updateMatrixWorld()
const { x, z, radius } = island

test('the Calle 4/5 inset masks overlapping turf without adding a solid or covering the lamp', () => {
  assert.ok(islandBed(-1408.599, 891.953))
  assert.ok(islandBed(x + radius + 0.1, z, 0.15))
  assert.ok(!islandBed(x + radius + 0.2, z, 0.15))
  assert.ok(!islandBed(-1410.865, 891.735, 0.18))
  for (const p of solids) assert.ok(!islandBed(p.x, p.z, p.r + 0.31))
})

test('the chapel inset sits on the streamed terrain and stays inside the raised splitter', () => {
  let h = 0
  while (h < ground.length && (ground[h] !== -1440 || ground[h + 1] !== 800))
    h += 4 + 3 * (ground[h + 2] + ground[h + 3])
  assert.ok(h < ground.length)
  const tile = groundTile(streets, ground, h)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(tile.position, 3))
  geometry.setIndex(new BufferAttribute(tile.elements, 1))
  const terrain = new Mesh(geometry, material)
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 2)
  for (let i = 0; i < 64; i++) {
    const a = ((i + 0.25) * Math.PI) / 32
    for (const r of [0.65, 1.53, 1.68, radius - 0.012, radius + 0.01]) {
      const u = x + r * Math.cos(a),
        v = z + r * Math.sin(a)
      const y = streets.surface(u, v)
      ray.ray.origin.set(u, y + 1, v)
      const [floor] = ray.intersectObject(terrain)
      assert.ok(Math.abs(floor.point.y - y) < 0.0001)
      // Kind 5 with the Calle 4/5 ochre finish in the upper nibble.
      assert.ok([0, 5 | (1 << 4)].includes(tile.kind[floor.face!.a]), 'grass or ochre paving only')
      assert.ok(streets.nearest(u, v)!.edge > 0.35)
      const [hit] = ray.intersectObject(main)
      if (r > radius) {
        assert.ok(!hit)
        continue
      }
      const rise = hit.point.y - floor.point.y
      assert.ok(r < 1.57 ? rise > 0.01 && rise < 0.03 : rise > 0.045 && rise < 0.08)
    }
  }
  // The skirt must penetrate the terrain at every joint, even on the downhill side.
  const points = main.geometry.attributes.position
  const p = new Vector3()
  const buried = new Set<number>()
  for (let i = 0; i < points.count; i++) {
    p.fromBufferAttribute(points, i).applyMatrix4(main.matrixWorld)
    if (Math.abs(Math.hypot(p.x - x, p.z - z) - radius) > 0.001) continue
    if (p.y < streets.surface(p.x, p.z) - 0.01) buried.add(Math.round(Math.atan2(p.z - z, p.x - x) * 100))
  }
  assert.ok(buried.size >= 32)
  for (const [u, v] of [
    [-1408.75, 892.72],
    [-1409.36, 893.15],
    [-1408.63, 893.51],
  ]) {
    ray.ray.origin.set(u, streets.surface(u, v) + 1, v)
    const [patch] = ray.intersectObject(fine)
    const [fill] = ray.intersectObject(main)
    const rise = patch.point.y - fill.point.y
    assert.ok(rise > 0.01 && rise < 0.03)
  }
})
