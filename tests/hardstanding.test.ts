import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { loadMap } from '../scripts/map/placements.ts'
import { centroid, edges } from '../src/math.ts'
import { at, plan } from '../src/villas/plan.ts'
import { groundTile } from '../src/world/ground.ts'

test('Calle 16 garage meets the brick runner across both leaves without paving over the verge', () => {
  const { streets, ground } = loadMap()
  const [floors, style, ...p] = streets.data.buildings.find((b) => b[2] === -1445.35 && b[3] === 920.4)!
  let area = 0
  edges(p, (x, z, a, b) => (area += (a * z - b * x) / 2))
  const center = centroid(p)
  const v = plan({ ...center, floors, style, p, area, base: streets.height(center.x, center.z) + 0.12 }, streets)
  const s = v.entry
  assert.ok(v.annex && v.seed % 4 !== 1 && s.w > 3.7 && s.id === 0)
  let h = 0
  while (h < ground.length && (ground[h] !== -1600 || ground[h + 1] !== 800))
    h += 4 + 3 * (ground[h + 2] + ground[h + 3])
  assert.ok(h < ground.length)
  const tile = groundTile(streets, ground, h)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(tile.position, 3))
  geometry.setIndex(new BufferAttribute(tile.elements, 1))
  const mesh = new Mesh(geometry, new MeshBasicMaterial())
  const check = (u: number, d: number, finish: number) => {
    const [x, , z] = at(s, s.w / 2 + u, 0, d)
    const ray = new Raycaster(new Vector3(x, v.base + 1, z), new Vector3(0, -1, 0), 0, 2)
    const hits = ray.intersectObject(mesh)
    assert.equal(hits.length, 1, `gap or overlap at ${u}, ${d}`)
    assert.equal(tile.kind[hits[0].face!.a], finish)
    assert.ok(Math.abs(hits[0].point.y - streets.surface(x, z)) < 0.0001)
  }
  for (const u of [-2.55, -1.2, 0, 1.2, 2.55]) {
    for (let i = 0; i < 21; i++) check(u, 0.04 + i * 0.02, 5 | (3 << 4))
    check(u, 0.55, 5 | (4 << 4))
    check(u, 1.9, 5 | (4 << 4))
    check(u, 3.1, 1 | (4 << 4))
  }
  for (const u of [-2.96, 2.96]) check(u, 0.31, 0)
  mesh.material.dispose()
  geometry.dispose()
})
