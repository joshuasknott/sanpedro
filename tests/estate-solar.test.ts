import assert from 'node:assert/strict'
import test from 'node:test'
import { Work } from '../src/estates/finishes.ts'
import { createEstates } from '../src/estates/index.ts'
import { poolShade, solarCanopy } from '../src/estates/solar.ts'
import { Collision } from '../src/game/collision.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

test('the Calle 16 shade sits clear of the pool deck with a walkable centre', () => {
  const streets = loadStreets()
  const { solids } = createEstates({ streets } as Assets)
  const collision = new Collision(streets)
  collision.add(solids)
  const { x, z, posts } = solarCanopy
  assert.ok(Math.hypot(x + 1384.1, z - 977) < 1.2)
  for (const post of posts) {
    assert.ok(collision.test(post.x, post.z, 0.02))
    assert.ok(!streets.inBuilding(post.x, post.z))
  }
  // The main aisle and the strip between the pool and the posts.
  for (let u = -5.5; u <= 5.5; u += 0.25)
    for (const d of [0, -3.5]) assert.ok(!collision.test(x + 0.67 * u + 0.742 * d, z - 0.742 * u + 0.67 * d, 0.36))
  const work = new Work()
  poolShade(streets, work)
  const geometry = work.build()
  const p = geometry.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i)
    if (posts.some((a) => Math.hypot(a.x - x, a.z - z) < 0.24)) continue
    assert.ok(p.getY(i) > streets.surface(x, z) + 2.4)
  }
  geometry.dispose()
})
