import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { Glare } from '../src/view/glare.ts'

test('glare reads the current HDR buffer and never samples its own draw target', () => {
  const glare = new Glare()
  const hdr = new THREE.WebGLRenderTarget(1919, 1080)
  let target: THREE.WebGLRenderTarget
  const seen = new Set<THREE.WebGLRenderTarget>()
  let draws = 0
  const renderer = {
    setRenderTarget(t: THREE.WebGLRenderTarget) {
      target = t
      seen.add(t)
    },
    render(mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>) {
      const u = mesh.material.uniforms
      const src = u.sourceImage.value
      assert.notEqual(src, target.texture)
      assert.equal(target.depthBuffer, false)
      assert.equal(target.width, Math.ceil(hdr.width / 4))
      assert.equal(target.height, Math.ceil(hdr.height / 4))
      if (draws % 3 === 0) assert.equal(src, hdr.texture)
      else {
        assert.notEqual(src, hdr.texture)
        assert.equal(u.spacing.value.x === 0, draws % 3 === 2)
        assert.equal(u.spacing.value.y === 0, draws % 3 === 1)
      }
      draws++
    },
  } as unknown as THREE.WebGLRenderer
  glare.render(renderer, hdr, 2, true, true, 0)
  assert.equal(draws, 0)
  assert.equal(glare.uniforms.glareMap.value, null)
  glare.render(renderer, hdr, 3, false, false, 0)
  assert.equal(draws, 0)
  glare.render(renderer, hdr, 3, false, false, 0.65)
  const dry = glare.uniforms.glareStrength.value
  const image = glare.uniforms.glareMap.value
  assert.ok(dry > 0 && image)
  glare.render(renderer, hdr, 3, false, false, 0)
  assert.equal(draws, 3)
  assert.equal(glare.uniforms.glareStrength.value, 0)
  assert.equal(glare.uniforms.glareMap.value, image)
  glare.render(renderer, hdr, 4, true, true, 0)
  assert.ok(glare.uniforms.glareStrength.value > dry)
  assert.equal(glare.uniforms.glareMap.value, image)
  assert.equal(seen.size, 2)
  hdr.setSize(321, 579)
  glare.render(renderer, hdr, 4, true, false, 0)
  assert.equal(seen.size, 2)
  let disposed = 0
  for (const t of seen) t.addEventListener('dispose', () => disposed++)
  glare.render(renderer, hdr, 2, false, false, 0)
  glare.release()
  assert.equal(disposed, 2)
  assert.equal(draws, 9)
  assert.equal(glare.uniforms.glareStrength.value, 0)
  assert.equal(glare.uniforms.glareMap.value, null)
  hdr.dispose()
})
