import assert from 'node:assert/strict'
import test from 'node:test'
import type { InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three'
import { createSpray } from '../src/skim/spray.ts'
import type { Splash } from '../src/skim/types.ts'

const hit: Splash = { x: 0, y: 0, z: 0, at: 2, yaw: Math.PI / 2, strength: 1, last: false }

test('ripples follow the current sea and orient their wake along the throw', () => {
  const sea = (x: number, z: number, time: number) => 0.03 * x - 0.05 * z + 0.2 * (time - hit.at)
  const { root, update } = createSpray(sea)
  const [foam, spray] = root.children as Mesh[]
  update(2.8, [hit], true)
  assert.ok(foam.visible && !spray.visible)
  assert.equal((foam.material as ShaderMaterial).uniforms.night.value, true)
  const { position, impact } = foam.geometry.attributes
  const count = foam.geometry.drawRange.count
  assert.ok(count > 0)
  for (let i = 0; i < count; i++) {
    const j = foam.geometry.index!.getX(i)
    const x = position.getX(j),
      z = position.getZ(j)
    assert.ok(Math.abs(x + impact.getY(j)) < 0.0001)
    assert.ok(Math.abs(z + impact.getX(j)) < 0.0001)
    const above = position.getY(j) - sea(x, z, 2.8)
    assert.ok(above > 0 && above < 0.02)
  }
  update(3.5, [hit], false)
  assert.ok(!foam.visible && !spray.visible)
  assert.equal(foam.geometry.drawRange.count, 0)
})

test('only the latest 16 impacts draw and replay reproduces airborne droplets', () => {
  const { root, update } = createSpray(() => 0)
  const [foam, spray] = root.children as Mesh[]
  const drops = spray.geometry as InstancedBufferGeometry
  const centers = drops.attributes.centerSize
  update(2.1, [hit], false)
  const perHit = drops.instanceCount
  const perRing = foam.geometry.drawRange.count
  assert.ok(perHit > 0 && perRing > 0)
  const snapshot = centers.array.slice(0, perHit * 4)
  for (let i = 0; i < perHit; i++) {
    assert.ok(centers.getY(i) > 0 && centers.getY(i) < 0.4)
  }
  update(
    2.1,
    Array.from({ length: 25 }, (_, x) => ({ ...hit, x })),
    true,
  )
  assert.equal(drops.instanceCount, 16 * perHit)
  assert.equal(foam.geometry.drawRange.count, 16 * perRing)
  assert.ok(centers.getX(0) > 23 && centers.getX(drops.instanceCount - 1) > 8)
  update(1.9, [hit], false)
  assert.equal(drops.instanceCount, 0)
  update(2.1, [hit], false)
  assert.deepEqual(centers.array.slice(0, perHit * 4), snapshot)
})
