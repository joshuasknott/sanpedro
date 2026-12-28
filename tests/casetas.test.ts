import assert from 'node:assert/strict'
import test from 'node:test'
import { Raycaster, Vector3 } from 'three'
import { casetas } from '../src/estates/casetas.ts'
import { createEstates } from '../src/estates/index.ts'
import { Collision } from '../src/game/collision.ts'
import { edges } from '../src/math.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const estates = createEstates({ streets } as Assets)
const world = new Collision(streets)
world.add(estates.solids)

test('all three DGC outbuildings stop a walker along every surveyed edge before chunks load', () => {
  const areas = new Map([
    [598, 21.5321],
    [521, 12.6079],
    [337, 13.2311],
  ])
  for (const { lot, p } of casetas) {
    let area = 0
    edges(p, (x, z, xx, zz) => {
      area += (xx * z - x * zz) / 2
      const dx = xx - x,
        dz = zz - z
      const length = Math.hypot(dx, dz)
      const n = Math.ceil(length / 0.08)
      for (let i = 0; i <= n; i++) {
        // A shoulder just touching the exterior should already meet solid masonry.
        const u = x + (dx * i) / n - (0.29 * dz) / length,
          v = z + (dz * i) / n + (0.29 * dx) / length
        assert.ok(world.test(u, v, 0.31), `gap at ${lot} near ${u}, ${v}`)
      }
    })
    assert.ok(Math.abs(area - areas.get(lot)!) < 0.001)
    areas.delete(lot)
  }
  assert.equal(areas.size, 0)
})

test('the estate shell reaches grade and casts a shadow under each pitched roof', () => {
  const count = estates.solids.length
  for (const site of casetas) {
    const { x, z, p, lot } = site
    estates.update(x, z, 0, 35)
    const above = streets.surface(x, z) + 6
    function roof(u: number, v: number) {
      const ray = new Raycaster(new Vector3(u, above, v), new Vector3(0, -1, 0), 0, 4)
      const hit = ray.intersectObject(estates.root.children[0])[0]
      assert.ok(hit?.object.castShadow && hit.object.receiveShadow, `missing roof at ${lot}`)
      return hit.point.y
    }
    const crown = roof(x, z)
    edges(p, (a, b, c, d) => {
      const u = (a + c) / 2,
        v = (b + d) / 2
      const out = new Vector3(b - d, 0, c - a).normalize()
      const edge = roof(u + 0.05 * out.x, v + 0.05 * out.z)
      assert.ok(crown - edge > (lot === 521 ? 0.1 : 0.4), `flat roof on ${lot}`)
      // Cast from inside to distinguish masonry from the doors and trim.
      for (const h of [0.03, 1.55]) {
        const origin = new Vector3(u, streets.surface(u, v) + h, v).addScaledVector(out, -0.3)
        const ray = new Raycaster(origin, out, 0, 0.31)
        assert.ok(
          ray.intersectObject(estates.root.children[0]).some((hit) => Math.abs(hit.distance - 0.3) < 0.002),
          `missing wall at ${u}, ${v}`,
        )
      }
    })
  }
  assert.equal(estates.solids.length, count)
})
