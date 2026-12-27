import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BufferGeometry,
  Matrix4,
  type DataTexture,
  type InstancedBufferAttribute,
  type Material,
  type WebGLRenderer,
} from 'three'
import { Cast, crank } from '../src/people/mesh.ts'

function poses(material: Material) {
  const shader = { uniforms: {}, vertexShader: '' } as Parameters<Material['onBeforeCompile']>[0]
  material.onBeforeCompile(shader, {} as WebGLRenderer)
  return shader.uniforms.poses as { value: DataTexture }
}

test('compiled colour and shadow passes follow the same live pose rows as the crowd changes', () => {
  const cast = new Cast()
  const a = cast.add(new BufferGeometry(), 'walk', true)
  const b = cast.add(new BufferGeometry(), 'ride', true)
  const colour = poses(a.material as Material)
  const shadow = poses(b.customDepthMaterial!)
  const matrix = new Matrix4()
  const palette = new Float32Array(4)
  const versions = new Map<DataTexture, number>()
  for (const n of [3, 12, 17, 64, 0, 5, 1]) {
    cast.begin()
    for (let i = 0; i < n; i++) {
      const mesh = i % 2 ? a : b
      palette[0] = n + i
      matrix.makeTranslation(i, n, 0)
      assert.ok(cast.start(mesh, matrix, palette))
      cast.joint(crank, matrix)
    }
    if (n === 64) assert.equal(cast.start(a, matrix, palette), false)
    cast.end()
    assert.equal(colour.value, shadow.value)
    const texture = colour.value
    const { width, height, data } = texture.image
    if (!data) throw new Error('Missing pose data')
    assert.ok(height >= n)
    if (!n) {
      assert.ok(!a.visible && !b.visible)
      assert.equal(texture.version, versions.get(texture))
      continue
    }
    if (n <= 17) assert.ok(height <= 24)
    assert.ok(texture.version > (versions.get(texture) ?? 0))
    versions.set(texture, texture.version)
    for (const mesh of [a, b]) {
      if (!mesh.visible) continue
      assert.deepEqual(mesh.instanceMatrix.updateRanges, [{ start: 0, count: mesh.count * 16 }])
      for (let j = 0; j < mesh.count; j++) {
        const i = j * 2 + Number(mesh === a)
        assert.equal(mesh.geometry.attributes.row.getX(j), i)
        assert.equal(data[i * width * 4 + crank * 16 + 12], i)
        assert.equal(data[(i * width + 68) * 4], n + i)
      }
    }
  }
})

test('instance rows upload again only when an actor moves to a different pose slot', () => {
  const cast = new Cast()
  const a = cast.add(new BufferGeometry(), 'walk', true)
  const b = cast.add(new BufferGeometry(), 'ride', true)
  const row = b.geometry.getAttribute('row') as InstancedBufferAttribute
  const matrix = new Matrix4()
  const palette = new Float32Array(4)
  function frame(first: boolean) {
    cast.begin()
    if (first) cast.start(a, matrix, palette)
    cast.start(b, matrix, palette)
    cast.end()
  }
  frame(true)
  const version = row.version
  assert.equal(row.getX(0), 1)
  frame(true)
  assert.equal(row.version, version)
  frame(false)
  assert.equal(row.getX(0), 0)
  assert.ok(row.version > version)
})
