import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Batch, colorMaterial } from '../src/world/batch.ts'

function sample(light = 1) {
  const batch = new Batch()
  // Two unequal faces share a diagonal. UVs include animation and atlas offsets.
  batch.quad([0, 0, 0], [4, 0, 0], [1, 2, -1], [0, 1, 3], 0x010203, 3.5, 0.75, 2048, -11, 0.37)
  batch.cylinder(-1874, 12, 530, 0.63, 0.34, 2, 7, 0x7c34e0)
  // Degenerate face with one adjustable channel at the very end of the batch.
  const i = batch.vertex([0, 0, 0], 0)
  batch.vertex([0, 0, 0], 0xffffff)
  batch.vertex([0, 0, 0], 0x0000ff, 0, 0, light)
  batch.triangle(i, i + 1, i + 2)
  return batch
}

function bytesPerVertex(g: THREE.BufferGeometry) {
  const arrays = Object.values(g.attributes).map((a) => a.array)
  const buffers = new Set(arrays.map((a) => a.buffer))
  const bytes = arrays.reduce((n, a) => n + a.byteLength, 0)
  assert.equal(
    bytes,
    [...buffers].reduce((n, b) => n + b.byteLength, 0),
  )
  return bytes / g.attributes.position.count
}

test('static batches halve normal and colour storage without changing topology, bounds or shadows', () => {
  const reference = sample().build()
  const group = new THREE.Group()
  const batch = sample()
  const mesh = batch.addTo(group, colorMaterial(), true, false)!
  assert.equal(group.children[0], mesh)
  assert.ok(mesh.castShadow && !mesh.receiveShadow)
  assert.equal(batch.count, 0)
  assert.equal(batch.addTo(group, colorMaterial()), undefined)

  const g = mesh.geometry
  assert.deepEqual(g.index!.array, reference.index!.array)
  assert.deepEqual(g.attributes.position.array, reference.attributes.position.array)
  assert.deepEqual(g.boundingSphere, reference.boundingSphere)
  assert.equal(bytesPerVertex(reference), 44)
  assert.equal(bytesPerVertex(g), 24)
  assert.ok(!g.hasAttribute('uv'))
  assert.ok(g.attributes.normal.array instanceof Int16Array)
  assert.ok(g.attributes.color.array instanceof Uint16Array)
  for (const key of ['normal', 'color']) {
    const packed = g.attributes[key]
    assert.ok(packed.normalized)
    const tolerance = key === 'normal' ? 0.5 / 32767 : 0.5 / 65535
    for (let i = 0; i < packed.count; i++) {
      for (let k = 0; k < 3; k++) {
        const exact = reference.attributes[key].getComponent(i, k)
        assert.ok(Math.abs(packed.getComponent(i, k) - exact) <= tolerance)
      }
    }
  }
  assert.equal(new THREE.Color().fromBufferAttribute(g.attributes.color, 2).getHex(), 0x010203)
})

test('texture maps and custom shaders retain exact Float32 UVs, including coordinates beyond unit range', () => {
  const map = new THREE.Texture()
  const lit = colorMaterial()
  lit.emissiveMap = map
  const wind = colorMaterial()
  wind.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      'vec3 transformed = position * uv.x;',
    )
  }
  const reference = sample().build()
  for (const material of [colorMaterial(map), lit, wind, new THREE.MeshBasicMaterial({ alphaMap: map })]) {
    const g = sample().addTo(new THREE.Group(), material)!.geometry
    assert.deepEqual(g.attributes.uv.array, reference.attributes.uv.array)
    assert.equal(bytesPerVertex(g), 32)
  }
  const raw = sample().addTo(new THREE.Group(), new THREE.ShaderMaterial())!.geometry
  assert.equal(bytesPerVertex(raw), 44)
})

test('one out-of-range channel preserves the entire Float32 colour stream', () => {
  for (const light of [1.125, -0.25, NaN, Infinity]) {
    const g = sample(light).addTo(new THREE.Group(), colorMaterial())!.geometry
    assert.deepEqual(g.attributes.color.array, sample(light).build().attributes.color.array)
    assert.ok(!g.attributes.color.normalized)
    assert.ok(g.attributes.normal.normalized)
    assert.equal(bytesPerVertex(g), 30)
  }
})

test('direct builds remain editable and mergeable across colour ranges', () => {
  const a = sample().build().rotateY(0.72)
  a.attributes.uv.setXY(0, 2.25, -3)
  a.attributes.position.setZ(0, -1)
  a.computeVertexNormals()
  const merged = mergeGeometries([a, sample(2).build()])
  for (const attr of Object.values(merged.attributes)) {
    assert.ok(attr.array instanceof Float32Array)
    assert.ok(!attr.normalized)
  }
  assert.equal(merged.attributes.uv.getX(0), 2.25)
  assert.equal(merged.attributes.color.getZ(merged.attributes.color.count - 1), 2)
})
