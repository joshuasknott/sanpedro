import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Texture } from 'three'
import { createParque } from '../src/parque/index.ts'
import { east, south } from '../src/parque/sites.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

test('Calle 4 hedge covers its collision line from soil to crown with one textured draw', () => {
  const streets = loadStreets()
  const privet = new Texture()
  const { root, solids } = createParque({ streets, textures: { privet } } as Assets)
  assert.deepEqual(solids, createParque({ streets } as Assets).solids)
  const leaves = root.children.filter((m): m is Mesh => m instanceof Mesh && m.material.map === privet)
  assert.equal(leaves.length, 1)
  const { geometry } = leaves[0]
  assert.ok(geometry.index!.count / 3 < 600)
  const { position, uv } = geometry.attributes
  const line = solids.filter((s) => s.r === 0.34)
  assert.ok(line.length > 20)
  for (const s of line) {
    let low = Infinity,
      high = -Infinity
    for (let i = 0; i < position.count; i++) {
      const x = east - position.getZ(i),
        z = south + position.getX(i)
      if (Math.abs(z - s.z) > 0.32) continue
      assert.ok(Math.abs(x - s.x) < 0.6)
      const h = root.position.y + position.getY(i) - streets.surface(x, z)
      low = Math.min(low, h)
      high = Math.max(high, h)
    }
    assert.ok(low < 0 && high > 1 && high < 1.4)
  }
  const u = Array.from({ length: uv.count }, (_, i) => uv.getX(i))
  assert.ok(Math.max(...u) - Math.min(...u) > 7, 'keep leaf scale along the full length')
})
