import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { house } from '../src/azahar/house.ts'
import { villaProbes } from '../src/azahar/reflections.ts'
import { angle, east, south } from '../src/azahar/site.ts'
import { Site } from '../src/heritage/site.ts'
import { Batch } from '../src/world/batch.ts'
import { town } from './fixture.ts'

test('every bay keeps one physical width and one display index across both glass triangles', () => {
  const site = new Site(town([]), [], 'glass', east, south, 54, angle)
  house(site, 0, new Batch())
  const glass = site.panels.build()
  const p = glass.getAttribute('position'),
    uv = glass.getAttribute('uv')
  assert.equal(p.count, 40 * 4)
  assert.equal(uv.count, p.count)
  let west = 0,
    blind = 0,
    picture = 0
  for (let i = 0; i < p.count; i += 4) {
    const w = Math.hypot(p.getX(i + 1) - p.getX(i), p.getZ(i + 1) - p.getZ(i))
    const tag = Math.floor(uv.getX(i) * 0.5)
    for (let j = 0; j < 4; j++) {
      const u = uv.getX(i + j),
        v = uv.getY(i + j)
      assert.equal(Math.floor(u * 0.5), tag)
      assert.equal(Math.floor(v), Math.round(w * 100))
      // A whole-number crossing would wrap the room halfway up the pane.
      const s = u - tag * 2,
        t = v - Math.floor(v)
      assert.ok(Math.abs(s - (j === 1 || j === 2 ? 0.998 : 0.002)) < 0.0001)
      assert.ok(Math.abs(t - (j >= 2 ? 0.998 : 0.002)) < 0.0001)
    }
    // The two finishes at the front should cover a whole pane each,
    // with no material changes in the middle of a triangle.
    const court = p.getZ(i) > 0 && p.getZ(i) < 0.2
    if (court && p.getY(i) > 3.54 && tag % 4 === 2 && Math.abs(p.getX(i) + 6.2) < 0.62) {
      blind++
      assert.ok(Math.abs(w - 1.2) < 0.001)
      assert.ok(Math.abs(p.getX(i + 1) + 6.2) < 0.62)
    }
    if (court && p.getY(i) < 3.54 && p.getX(i) > -6 && p.getX(i) < -2.5) {
      picture++
      assert.ok(Math.abs(w - 3.31) < 0.001)
      assert.ok(p.getX(i + 1) > -6 && p.getX(i + 1) < -2.5)
    }
    if (p.getX(i) < -30 && p.getZ(i) < -3.8 && p.getY(i) < 3.54 && w > 4) {
      west++
      const [x, y, z] = villaProbes[2]
      assert.ok(Math.abs((p.getX(i) + p.getX(i + 1)) * 0.5 - x) < 0.01)
      assert.ok(y > p.getY(i) && y < p.getY(i + 2))
      assert.ok(p.getZ(i) - z > 1.5 && p.getZ(i) - z < 1.7)
    }
  }
  assert.equal(west, 1)
  assert.equal(blind, 1)
  assert.equal(picture, 1)
  glass.dispose()
})

test('the reflection atlas has one equal-area strip per probe in daylight and in the evening', () => {
  const a = readFileSync(new URL('../public/art/azahar.webp', import.meta.url))
  assert.equal(a.toString('ascii', 8, 12), 'WEBP')
  const extended = a.toString('ascii', 12, 16) === 'VP8X'
  const w = extended ? a.readUIntLE(24, 3) + 1 : a.readUInt16LE(26) & 16383
  const h = extended ? a.readUIntLE(27, 3) + 1 : a.readUInt16LE(28) & 16383
  assert.equal(w, 1024)
  assert.equal(h, 336 * 2 * villaProbes.length)
  assert.ok(w * h <= 1024 * 2048)
})
