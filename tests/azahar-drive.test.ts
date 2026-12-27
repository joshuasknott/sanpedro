import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Vector3 } from 'three'
import { drive } from '../src/azahar/drive.ts'
import { court } from '../src/azahar/floor.ts'
import { porch } from '../src/azahar/roofs.ts'
import { Site } from '../src/heritage/site.ts'
import { inside } from '../src/math.ts'
import { Batch } from '../src/world/batch.ts'
import { town } from './fixture.ts'

test('court plants clear the approach, bridge and glazing without stretched triangles', () => {
  const site = new Site(town([]), [], 'court', 0, 0, 54)
  drive(site, 0.123, new Batch(), new Batch())
  const bridge = [
    [-1, 0],
    [1, 0],
    [1, 4.54],
    [-1, 4.54],
  ].flatMap(([u, v]) => {
    const [x, , z] = porch(u, 0, v)
    return [x, z]
  })
  const driveLane = [
    ...court.flatMap(([x, z]) => [x, z]),
    ...court
      .slice()
      .reverse()
      .flatMap(([x, , z]) => [x, Math.min(z, -6)]),
  ]
  const pots = [-2.47, 2.47].map((u) => porch(u, 0, 1.66))
  const heights = [0, 0]
  const sprays = site.near.children[0]
  assert.ok(sprays instanceof Mesh && sprays.material.alphaTest > 0)
  assert.ok(sprays.material.map.image.data.byteLength <= 256 * 256 * 4)
  assert.ok(site.main.count + site.fine.count + sprays.geometry.index.count / 3 < 8500)
  for (const geometry of [site.main.build(), site.fine.build(), sprays.geometry]) {
    const points = geometry.getAttribute('position')
    const ids = geometry.getIndex()!.array
    const triangle = [new Vector3(), new Vector3(), new Vector3()]
    for (let i = 0; i < ids.length; i += 3) {
      triangle.forEach((v, j) => v.fromBufferAttribute(points, ids[i + j]))
      // On level test ground only plants reach this height. A bad index
      // on a narrow stem can stretch a face back to the first paving vertex.
      if (geometry !== sprays.geometry && triangle.every((p) => p.y < 0.35)) continue
      for (const [j, p] of triangle.entries()) {
        assert.ok(p.distanceTo(triangle[(j + 1) % 3]) < 1.25)
        assert.ok(p.z < 0 && !inside(p.x, p.z, bridge) && !inside(p.x, p.z, driveLane))
        for (const [k, [x, , z]] of pots.entries()) {
          if (Math.hypot(p.x - x, p.z - z) < 1.25) heights[k] = Math.max(heights[k], p.y)
        }
      }
    }
    geometry.dispose()
  }
  sprays.material.map.dispose()
  sprays.material.dispose()
  for (const h of heights) assert.ok(h > 2.85 && h < 3.9)
})
