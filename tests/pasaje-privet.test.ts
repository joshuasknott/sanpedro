import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Texture } from 'three'
import { clamp } from '../src/math.ts'
import { createPasaje } from '../src/pasaje/index.ts'
import { descent, drive, sand } from '../src/pasaje/sites.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

test('Calle 3 privet covers both walks from soil to crown in one local cutout batch', () => {
  const streets = loadStreets()
  const { root, update } = createPasaje({
    streets,
    textures: { worn: new Texture(), lawn: new Texture() },
  } as Assets)
  const lane = root.children[0]
  const leaves = lane.children.filter((m): m is Mesh => m instanceof Mesh && m.name === 'Calle 3 · aligustre')
  assert.equal(leaves.length, 1)
  const [mesh] = leaves
  assert.ok(mesh.material.alphaTest > 0 && !mesh.castShadow)
  assert.ok(mesh.geometry.index!.count / 3 < 7000)
  const p = mesh.geometry.attributes.position
  for (const line of [drive, descent]) {
    const start = line.at(0)
    const bands = new Uint8Array(Math.floor(line.length / 2))
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i)
      const u = (x - start.x) * line.ux + (z - start.z) * line.uz
      const q = line.at(clamp(u, 0, line.length))
      const d = Math.hypot(x - q.x, z - q.z)
      assert.ok(d > 0.9, 'keep leaf tips clear of the walk')
      if (d > 1.25 || u < 0 || u >= 2 * bands.length) continue
      const h = p.getY(i) - streets.surface(x, z)
      const bin = Math.floor(u / 2)
      if (h < 0.24) bands[bin] |= 1
      if (h > 1.35 && h < 1.78) bands[bin] |= 2
      if (h > 1.95) bands[bin] |= 4
    }
    // Allow for the inner mitre, which shortens the hedge at the turn.
    assert.ok(bands.slice(1, -1).every((bits) => bits === 7))
  }
  update(sand.x, sand.z, 0, 265, false, 54)
  assert.ok(lane.visible && mesh.visible)
  update(-450, 1160, 0, 265, false, 176)
  assert.ok(lane.visible && !mesh.visible)
})
