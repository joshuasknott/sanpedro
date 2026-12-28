import assert from 'node:assert/strict'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { CustomBlending, InstancedMesh, Matrix4, Mesh } from 'three'
import { createStrand } from '../src/strand/index.ts'
import type { Assets } from '../src/world/assets.ts'
import { data, loadStreets } from './fixture.ts'

test('Guadalmina shingle sits on the beach clear of the timber access and the skiff', () => {
  const streets = loadStreets()
  const raw = gunzipSync(data('surface.bin'))
  const ground = new Int16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2)
  const { root, update } = createStrand({ streets, ground } as Assets)
  const [grit, stones, shadows] = root.children
  assert.ok(grit instanceof Mesh && stones instanceof InstancedMesh && shadows instanceof InstancedMesh)
  // Ground draws at -3, then the gravel, then seawater at 5 writes depth.
  assert.ok(grit.renderOrder > -3 && grit.renderOrder < 5)
  assert.equal(grit.material.transparent, false)
  assert.equal(grit.material.blending, CustomBlending)
  assert.equal(grit.material.depthWrite, false)
  const positions = grit.geometry.getAttribute('position')
  assert.ok(positions.count > 0)
  for (let i = 0; i < positions.count; i += 3) {
    const a = positions.getY(i),
      b = positions.getY(i + 1),
      c = positions.getY(i + 2)
    assert.ok(Math.min(a, b, c) <= 1.146 && Math.max(a, b, c) >= -0.006)
  }
  const transform = new Matrix4()
  const hit = { kind: 0 }
  const bays = new Set<number>()
  for (let x = -1520; x <= -1050; x += 10) {
    update(x, streets.shore(x) - 9, 0, 0, false, 140)
    assert.equal(stones.count, shadows.count)
    assert.ok(stones.count < stones.instanceMatrix.count / 2)
    for (let i = 0; i < stones.count; i++) {
      stones.getMatrixAt(i, transform)
      const m = transform.elements
      const radius = Math.hypot(m[0], m[2])
      if (m[5] >= 0.34 * radius) continue
      const [east, y, z] = m.slice(12, 15)
      assert.ok(Math.abs(streets.index!.sample(east, z, hit) - y) < 0.001)
      assert.equal(hit.kind, 9)
      assert.ok(Math.abs(0.453 * (east + 1483.41) - 0.892 * (z - 2114.12)) > 1.5 + radius)
      assert.ok(Math.hypot(east + 1448.4, z - 2123.25) >= 4)
      assert.ok(y > 0.32 && y < 0.9)
      bays.add(Math.floor(east / 50))
    }
  }
  assert.ok(bays.size >= 6)
  update(-1350, streets.shore(-1350) - 250, 0, 0)
  assert.equal(root.visible, false)
})
