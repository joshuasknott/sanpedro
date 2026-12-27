import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { seaMesh } from '../src/world/horizon.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const sea = seaMesh(streets, new THREE.ShaderMaterial())
const geometry = sea.geometry
const indices = geometry.index!.array
const position = geometry.getAttribute('position')

function draw(camera: THREE.Camera) {
  sea.onBeforeRender(null!, null!, camera, geometry, sea.material, null!)
  const { start, count } = geometry.drawRange
  assert.ok(start >= 0 && count >= 0 && start + count <= indices.length)
  assert.equal(start % 3, 0)
  assert.equal(count % 3, 0)

  // Independent clip-space oracle. Every omitted triangle must be entirely
  // beyond a single clip plane, including all intermediate wave heights.
  const v = new THREE.Vector4()
  function mask(i: number, height: number) {
    v.set(position.getX(i), height, position.getZ(i), 1)
      .applyMatrix4(camera.matrixWorldInverse)
      .applyMatrix4(camera.projectionMatrix)
    return (v.x < -v.w ? 1 : 0) | (v.x > v.w ? 2 : 0) | (v.y < -v.w ? 4 : 0) | (v.y > v.w ? 8 : 0)
  }
  const outside = new Uint8Array(position.count)
  for (let i = 0; i < outside.length; i++) outside[i] = mask(i, -0.221) & mask(i, 0.507)
  for (let i = 0; i < indices.length; i += 3) {
    if (i >= start && i < start + count) continue
    if (!(outside[indices[i]] & outside[indices[i + 1]] & outside[indices[i + 2]])) {
      assert.fail(`potentially visible sea triangle ${i / 3} was dropped at ${camera.position.toArray()}`)
    }
  }
  return { start, count }
}

test('inland, mirror and main passes replace the range even with reused cameras', () => {
  const main = new THREE.PerspectiveCamera(55, 16 / 9, 0.075, 24500)
  main.position.set(0, 4, 0)
  main.updateMatrixWorld()
  assert.equal(draw(main).count, 0)
  const mirror = new THREE.PerspectiveCamera(2 * THREE.MathUtils.radToDeg(Math.atan(0.36)), 512 / 144, 0.18, 24500)
  mirror.position.copy(main.position)
  mirror.rotation.y = Math.PI
  mirror.updateMatrixWorld()
  assert.equal(draw(mirror).count, indices.length)
  assert.equal(draw(main).count, 0)
  main.rotation.y = -Math.PI / 2
  main.updateMatrixWorld()
  const east = draw(main)
  assert.ok(east.start > 0 && east.count > 0 && east.count < indices.length / 2)
  main.setViewOffset(3840, 1080, 1920, 0, 1920, 1080)
  assert.notDeepEqual(draw(main), east)
})

test('conservative at both horizon edges, across the swell and in banked aerial views', () => {
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.075, 24500)
  for (const [x, y, z, yaw, pitch, roll, aspect] of [
    [-1500, 0.5, streets.shore(-1500) - 5, 0, 0.02, 0, 32 / 9],
    [-1500, -0.215, streets.shore(-1500) + 2, 2, -0.3, 0.21, 9 / 16],
    [-750, 340, -480, 2.7, -1.1, -0.35, 16 / 9],
    [0, 3, 0, -Math.PI / 4, 0, 0, 16 / 9],
    [-4400, 1, 2010, 1.9, 0, 0, 4 / 3],
    [8000, -3, -3730, -1.5, 0.1, 0, 21 / 9],
  ]) {
    camera.position.set(x, y, z)
    camera.rotation.set(pitch, yaw, roll, 'YXZ')
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    draw(camera)
  }
})

test('a grazing view must keep waves even when the base plane is completely out of frame', () => {
  const camera = new THREE.OrthographicCamera(-8, 8, 0.01, -0.01, 0.075, 24500)
  for (const height of [-0.21, 0.49]) {
    camera.position.set(-1500, height, streets.shore(-1500) + 8)
    camera.updateMatrixWorld()
    const { start, count } = draw(camera)
    assert.ok(start > 0 && count > 0 && start + count < indices.length)
  }
})
