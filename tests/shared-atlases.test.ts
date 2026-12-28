import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { finishes } from '../src/estates/finishes.ts'
import { finish } from '../src/landmarks/geometry.ts'
import { churchSurface } from '../src/landmarks/roof.ts'

test('the four estate districts share the same atlas and lamp mask with separate materials', () => {
  const materials = Array.from({ length: 4 }, () => finishes())
  const [estates, patio, pasaje, bajada] = materials
  assert.equal(new Set(materials).size, 4)
  assert.equal(new Set(materials.map((m) => m.map)).size, 1)
  assert.equal(new Set(materials.map((m) => m.emissiveMap)).size, 1)
  const { map, emissiveMap } = estates
  assert.ok(map instanceof THREE.DataTexture && emissiveMap instanceof THREE.DataTexture)
  assert.equal(map.image.data.byteLength, 256 * 1408 * 4)
  assert.equal(map.colorSpace, THREE.SRGBColorSpace)
  assert.equal(map.wrapS, THREE.RepeatWrapping)
  assert.equal(map.minFilter, THREE.LinearMipmapLinearFilter)
  assert.equal(map.generateMipmaps, true)
  assert.deepEqual(emissiveMap.image.data, new Uint8Array(88 * 4).fill(255, 28, 32))

  estates.onBeforeCompile = () => {}
  estates.emissiveIntensity = 1.45
  patio.emissiveIntensity = 1.3
  assert.equal(patio.onBeforeCompile, THREE.Material.prototype.onBeforeCompile)
  assert.equal(estates.emissiveIntensity, 1.45)
  assert.equal(pasaje.emissiveIntensity, 0)
  assert.equal(bajada.emissiveIntensity, 0)
})

test('the church and San Luis share clay pixels but keep independent roughness and lighting', () => {
  const church = finish(churchSurface(), 0.86)
  const villa = finish(churchSurface(), 0.84)
  villa.emissiveIntensity = 0
  assert.ok(church.map === villa.map && church.map instanceof THREE.DataTexture)
  assert.equal(church.map.image.data.byteLength, 256 * 512 * 4)
  assert.equal(church.map.colorSpace, THREE.NoColorSpace)
  assert.equal(church.map.wrapS, THREE.RepeatWrapping)
  assert.equal(church.map.minFilter, THREE.LinearMipmapLinearFilter)
  assert.equal(church.map.generateMipmaps, true)
  assert.equal(church.roughness, 0.86)
  assert.equal(villa.roughness, 0.84)
  assert.equal(church.emissiveIntensity, 0.84)
})

test('after synchronous world construction the next load gets fresh copies with identical bytes', async () => {
  function textures() {
    const { map, emissiveMap } = finishes()
    assert.ok(map instanceof THREE.DataTexture && emissiveMap instanceof THREE.DataTexture)
    return [map, emissiveMap, churchSurface()]
  }
  const previous = textures()
  await Promise.resolve()
  const next = textures()
  for (const [i, texture] of previous.entries()) {
    assert.ok(texture.source !== next[i].source)
    assert.deepEqual(texture.image, next[i].image)
  }
})
