import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { trimVilla } from '../src/azahar/cull.ts'
import { angle, east, south, world } from '../src/azahar/site.ts'
import { Batch, colorMaterial } from '../src/world/batch.ts'

test('rotated villa keeps crossing faces and restores all indices for other cameras and shadows', () => {
  const batch = new Batch()
  function wall(x: number) {
    for (let i = 0; i < 90; i++) batch.box(x, 0, -4 - i * 0.1, 1, 2, 0.1, 0xffffff)
  }
  wall(-20)
  const crossing = batch.count * 3
  batch.quad([-10, -1, -10], [10, -1, -10], [10, 1, -10], [-10, 1, -10], 0xffffff)
  wall(20)

  const scene = new THREE.Scene()
  const mesh = batch.addTo(scene, colorMaterial(), true)!
  mesh.position.set(east, 25, south)
  mesh.rotation.y = -angle
  mesh.updateMatrixWorld()
  const { geometry, material } = mesh
  const indices = geometry.index!.array.slice()
  trimVilla(mesh)
  const renderer = {} as THREE.WebGLRenderer
  const group = new THREE.Group()
  const player = new THREE.PerspectiveCamera()
  player.position.set(64, 4, 0)
  player.updateMatrixWorld()
  function range(x: number, shadow = false) {
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30)
    const eye = world(x, 0)
    camera.position.set(eye.x, 25, eye.z)
    camera.rotation.y = -angle
    camera.updateMatrixWorld()
    if (shadow) mesh.onBeforeShadow(renderer, scene, player, camera, geometry, material, group)
    else mesh.onBeforeRender(renderer, scene, camera, geometry, material, group)
    const { start, count } = geometry.drawRange
    if (shadow) mesh.onAfterShadow(renderer, scene, player, camera, geometry, material, group)
    else mesh.onAfterRender(renderer, scene, camera, geometry, material, group)
    assert.deepEqual(geometry.drawRange, { start: 0, count: Infinity })
    return { start, end: start + count }
  }
  const middle = range(0)
  assert.ok(middle.start > 0 && middle.end < indices.length)
  assert.ok(middle.start <= crossing && middle.end >= crossing + 6)
  assert.equal(range(-20).start, 0)
  assert.equal(range(20).end, indices.length)
  assert.deepEqual(range(0), middle)
  assert.deepEqual(range(0, true), middle)
  assert.equal(range(-20, true).start, 0)
  assert.equal(range(20, true).end, indices.length)
  const excluded = range(60, true)
  assert.equal(excluded.start, excluded.end)
  assert.deepEqual(range(0), middle)
  mesh.frustumCulled = false
  assert.deepEqual(range(60, true), { start: 0, end: Infinity })
  assert.deepEqual(geometry.index!.array, indices)
})
