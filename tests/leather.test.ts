import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, MeshStandardMaterial } from 'three'
import { leather } from '../src/cockpit/trim.ts'
import { createGloves } from '../src/gloves/index.ts'

test('both gloves share the cockpit grain but keep their own leather finish', () => {
  const cabin = leather()
  const { root } = createGloves(cabin)
  const left = root.getObjectByName('Left glove')
  const right = root.getObjectByName('Right glove')
  assert(left instanceof Mesh && right instanceof Mesh)
  const glove = left.material
  assert(glove instanceof MeshStandardMaterial)
  assert.equal(right.material, glove)
  assert.notEqual(glove, cabin)
  assert(cabin.map && cabin.normalMap)
  assert.equal(glove.map, cabin.map)
  assert.equal(glove.normalMap, cabin.normalMap)
  assert.deepEqual(glove.normalScale, cabin.normalScale)
  assert.deepEqual(glove.color, cabin.color)
  assert.equal(glove.vertexColors, cabin.vertexColors)
  assert.equal(glove.roughness, 0.56)
  assert.equal(cabin.roughness, 0.69)
})
