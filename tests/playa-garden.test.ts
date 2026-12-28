import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, Texture } from 'three'
import { gardenLayout } from '../src/playa/grounds.ts'
import { town } from './fixture.ts'

test('distant Playa gardens keep both planted batches and switch back without chattering', () => {
  const { root, plants, update } = gardenLayout(town([]), new Texture(), new Texture())
  const move = (distance: number) => update(-1253, 1738 + distance, 0, 594, false, 135)
  const trees = root.children.filter((mesh) => mesh instanceof InstancedMesh)
  assert.deepEqual(
    trees.map((m) => m.name),
    ['carob', 'hedge'],
  )
  const originals = trees.map((m) => {
    m.computeBoundingSphere()
    m.computeBoundingBox()
    return { geometry: m.geometry, transforms: m.instanceMatrix, hues: m.instanceColor, material: m.material }
  })
  move(360)
  for (const [i, m] of trees.entries()) assert.equal(m.geometry, originals[i].geometry)
  move(410)
  assert.ok(root.visible)
  const far = trees.map((m, i) => {
    const original = originals[i]
    assert.ok(m.geometry.index!.count < original.geometry.index!.count / 4)
    assert.equal(m.boundingSphere, null)
    assert.equal(m.boundingBox, null)
    assert.equal(m.count, plants.filter((p) => p.kind === m.name).length)
    assert.equal(m.instanceMatrix, original.transforms)
    assert.equal(m.instanceColor, original.hues)
    assert.equal(m.material, original.material)
    assert.ok(m.visible && m.castShadow && m.receiveShadow)
    m.computeBoundingSphere()
    return m.geometry
  })
  move(360)
  for (const [i, m] of trees.entries()) assert.equal(m.geometry, far[i])
  move(350)
  for (const [i, m] of trees.entries()) {
    assert.equal(m.geometry, originals[i].geometry)
    assert.equal(m.boundingSphere, null)
  }
  move(450)
  assert.ok(!root.visible)
  move(20)
  for (const [i, m] of trees.entries()) assert.equal(m.geometry, originals[i].geometry)
})
