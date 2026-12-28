import assert from 'node:assert/strict'
import test from 'node:test'
import { forecourt } from '../src/azahar/forecourt.ts'
import { angle, east, level, south, world } from '../src/azahar/site.ts'
import { Site, type Solid } from '../src/heritage/site.ts'
import { geometry } from '../src/trees/geometry.ts'
import { plantings } from '../src/trees/planting.ts'
import { wellBuilder } from '../src/trees/wells.ts'
import { pavingStyle } from '../src/world/pavers.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const palms = plantings(streets).plants.filter(
  (p) => p.kind === 'fan' && Math.abs(p.x + 1411) < 8 && Math.abs(p.z - 982) < 11,
)

test('all three Calle 16 palm surrounds stay in the forecourt detail batch and follow the paving', () => {
  assert.equal(palms.length, 3)
  assert.equal(wellBuilder(streets)(palms), null)
  const solids: Solid[] = []
  const site = new Site(streets, solids, '135B', east, south, 54, angle)
  forecourt(site, level - site.root.position.y)
  assert.equal(site.near.children.length, 0)
  assert.equal(site.root.children.length, 1)
  const g = site.fine.build()
  const p = g.attributes.position
  const indices = g.index!.array
  for (const palm of palms) {
    const { dx, dz } = streets.nearest(palm.x, palm.z)!.segment
    const points = Array.from({ length: p.count }, (_, i) => {
      const { x, z } = world(p.getX(i), p.getZ(i))
      const u = (x - palm.x) * dx + (z - palm.z) * dz
      const v = (z - palm.z) * dx - (x - palm.x) * dz
      const r = Math.max(Math.abs(u), Math.abs(v))
      if (r > 0.65) return
      assert.ok(r > 0.349 && r < 0.431)
      const hit = { kind: 0 }
      const rise = p.getY(i) + site.root.position.y - streets.index!.sample(x, z, hit)
      assert.equal(hit.kind, 5)
      const snap = streets.nearest(x, z)!
      assert.equal(pavingStyle(snap.segment), 4)
      assert.ok(snap.edge > 0.7)
      assert.ok(r < 0.351 || r > 0.429 ? rise < 0 && rise > -0.005 : rise > 0.01 && rise < 0.02)
      return { u, v }
    })
    let area = 0,
      count = 0
    for (let i = 0; i < indices.length; i += 3) {
      const a = points[indices[i]],
        b = points[indices[i + 1]],
        c = points[indices[i + 2]]
      if (!a && !b && !c) continue
      assert.ok(a && b && c)
      const face = (b.v - a.v) * (c.u - a.u) - (b.u - a.u) * (c.v - a.v)
      assert.ok(face > 0)
      area += face / 2
      count++
    }
    // Four closed sides, leaving the dark soil of the ground shader uncovered.
    assert.ok(Math.abs(area - 4 * (0.43 ** 2 - 0.35 ** 2)) < 0.0001)
    assert.ok(count <= 24)
    assert.ok(solids.every((s) => Math.hypot(s.x - palm.x, s.z - palm.z) > 1))
  }
  g.dispose()
})

test('the three fan palm detail levels leave exposed soil inside the iron liner', () => {
  for (const lod of [0, 1, 2] as const) {
    const g = geometry('fan', lod)
    const p = g.attributes.position
    let radius = 0
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 0.2) continue
      radius = Math.max(radius, Math.hypot(p.getX(i), p.getZ(i)))
    }
    assert.ok(radius > 0)
    for (const palm of palms) assert.ok(radius * palm.width < 0.3)
    g.dispose()
  }
})
