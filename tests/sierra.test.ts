import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import type { Assets } from '../src/world/assets.ts'
import { Horizon } from '../src/world/horizon.ts'
import { loadRawRelief } from '../src/world/relief.ts'
import { data, loadStreets } from './fixture.ts'

const scene = new THREE.Scene()
const relief = await loadRawRelief((name) => Uint8Array.from(data(name)).buffer)
new Horizon(scene, { streets: loadStreets(), ...relief, textures: {} } as Assets)
const mesh = scene.children.find(
  (m) => m instanceof THREE.Mesh && m.geometry.getAttribute('position').count === 46 * 450,
) as THREE.Mesh
const g = mesh.geometry
const source = g.index!
const original = source.array.slice()
const pos = g.getAttribute('position')
const normals = g.getAttribute('normal').array.slice()

function draw(camera: THREE.Camera) {
  camera.updateMatrixWorld()
  mesh.onBeforeRender(null!, scene, camera, g, mesh.material as THREE.Material, null!)
  const index = g.index!
  const count = Math.min(g.drawRange.count, index.count)
  assert.equal(g.drawRange.start, 0)
  assert.equal(count % 3, 0)
  // Independent clip-space test on every vertex. Reject a triangle
  // only when all three corners lie outside the same side plane.
  const v = new THREE.Vector4()
  const outside = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i), 1)
      .applyMatrix4(camera.matrixWorldInverse)
      .applyMatrix4(camera.projectionMatrix)
    outside[i] = (v.x < -v.w ? 1 : 0) | (v.x > v.w ? 2 : 0) | (v.y < -v.w ? 4 : 0) | (v.y > v.w ? 8 : 0)
  }
  // Check the exact winding and order of the retained subsequence.
  let j = 0
  for (let i = 0; i < original.length; i += 3) {
    const a = original[i],
      b = original[i + 1],
      c = original[i + 2]
    if (j < count && a === index.array[j] && b === index.array[j + 1] && c === index.array[j + 2]) j += 3
    else if (!(outside[a] & outside[b] & outside[c])) assert.fail('missing Sierra triangle ' + i / 3)
  }
  assert.equal(j, count)
  mesh.onAfterRender(null!, scene, camera, g, mesh.material as THREE.Material, null!)
  assert.equal(g.index, source)
  assert.equal(g.drawRange.count, Infinity)
  return { index, count, version: index.version }
}

test('Sierra keeps original faces across the seam, map edges, sun and asymmetric views', () => {
  assert.equal(mesh.renderOrder, 6)
  assert.equal(source.count, 40500 * 3)
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.075, 24500)
  for (const [x, y, z, aspect] of [
    [0, 4, 0, 16 / 9],
    [-4400, 1, 2010, 32 / 9],
    [1900, 40, -2900, 9 / 16],
    [-750, 340, -480, 21 / 9],
  ]) {
    camera.position.set(x, y, z)
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    for (let i = 0; i < 24; i++) {
      camera.rotation.set(0.25 * Math.sin(i), (Math.PI * i) / 12, 0.21 * Math.cos(i), 'YXZ')
      draw(camera)
    }
  }
  camera.position.set(0, 5, 0)
  camera.lookAt(-840, 226, 485)
  draw(camera)
  camera.setViewOffset(3840, 1080, 1920, 0, 1920, 1080)
  draw(camera)
  camera.setViewOffset(3840, 1080, 0, 0, 1920, 1080)
  draw(camera)
  assert.deepEqual(g.getAttribute('normal').array, normals)
  assert.deepEqual(source.array, original)
})

test('alternating mirror and main views reuse indices and retain full fallback', () => {
  const main = new THREE.PerspectiveCamera(55, 16 / 9, 0.075, 24500)
  const mirror = new THREE.PerspectiveCamera(2 * THREE.MathUtils.radToDeg(Math.atan(0.36)), 512 / 144, 0.18, 24500)
  mirror.rotation.y = Math.PI
  const front = draw(main),
    back = draw(mirror)
  assert.ok(front.count > 0 && front.count < source.count / 2)
  assert.ok(back.count > 0 && back.count < source.count * 0.7)
  assert.notEqual(front.index, back.index)
  main.position.z += 0.01
  const again = draw(main)
  assert.equal(again.index, front.index)
  assert.equal(again.version, front.version)
  assert.equal(draw(mirror).version, back.version)
  main.rotation.y = Math.PI / 2
  assert.ok(draw(main).version > front.version)
  assert.equal(draw(new THREE.ArrayCamera([main, mirror])).index, source)
  mesh.frustumCulled = false
  assert.equal(draw(main).index, source)
  mesh.frustumCulled = true
})
