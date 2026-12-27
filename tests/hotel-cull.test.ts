import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createHeritage } from '../src/heritage/index.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

test('Hotel Guadalmina keeps crossing faces, render order and veil in beach, mirror and shadow passes', (t) => {
  const context = new Proxy({}, { get: () => () => {} })
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => ({ getContext: () => context }) },
  })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'document', previous)
    else Reflect.deleteProperty(globalThis, 'document')
  })

  const streets = loadStreets()
  const { root, update } = createHeritage({ streets, textures: {} } as Assets)
  const hotel = root.getObjectByName('Hotel Guadalmina · obras')!
  const scene = new THREE.Scene()
  scene.add(root)
  scene.updateMatrixWorld()
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const eye = new THREE.PerspectiveCamera(68, 16 / 9, 0.075, 24500)

  function check(camera: THREE.Camera, shadow = false) {
    camera.updateMatrixWorld()
    const view = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    let original = 0,
      submitted = 0
    hotel.traverseVisible((mesh) => {
      if (!(mesh instanceof THREE.Mesh) || (shadow && !mesh.castShadow)) return
      assert.equal(mesh.renderOrder, 0)
      const { geometry, material } = mesh
      assert.equal(geometry.groups.length, 0)
      if (material.transparent) {
        assert.equal(mesh.onBeforeRender, THREE.Mesh.prototype.onBeforeRender)
        assert.equal(mesh.onBeforeShadow, THREE.Mesh.prototype.onBeforeShadow)
      }
      if (!view.intersectsObject(mesh)) return
      const index = geometry.index!
      if (shadow) mesh.onBeforeShadow(null!, scene, eye, camera, geometry, material, null!)
      else mesh.onBeforeRender(null!, scene, camera, geometry, material, null!)
      const { start, count } = geometry.drawRange
      const end = Math.min(index.count, start + count)
      assert.ok(start % 3 === 0 && end % 3 === 0 && end >= start)
      original += index.count
      submitted += end - start
      if (shadow) mesh.onAfterShadow(null!, scene, eye, camera, geometry, material, null!)
      else mesh.onAfterRender(null!, scene, camera, geometry, material, null!)
      assert.deepEqual(geometry.drawRange, { start: 0, count: Infinity })

      // Verify skipped triangles in world space independently of the local batch boxes.
      for (let i = 0; i < index.count; i += 3) {
        if (i >= start && i < end) continue
        for (let j = 0; j < 3; j++)
          corners[j]
            .fromBufferAttribute(geometry.attributes.position, index.array[i + j])
            .applyMatrix4(mesh.matrixWorld)
        assert.ok(view.planes.some((p) => corners.every((v) => p.distanceToPoint(v) < 0)))
      }
    })
    assert.ok(submitted > 0 && submitted < original)
    return submitted
  }

  function walk(x: number, z: number, yaw: number) {
    update(x, z, 0, 594, false, 135)
    eye.position.set(x, streets.surface(x, z) + 1.64, z)
    eye.rotation.set(-0.055, yaw, 0, 'YXZ')
    return check(eye)
  }

  const beach = walk(-1469, 2127, -1.17)
  const entrance = walk(-1400, 1815, 0)
  const mirror = new THREE.PerspectiveCamera(2 * THREE.MathUtils.radToDeg(Math.atan(0.36)), 512 / 144, 0.18, 24500)
  mirror.position.copy(eye.position)
  mirror.quaternion.copy(eye.quaternion)
  mirror.rotateY(Math.PI)
  check(mirror)

  const sun = new THREE.OrthographicCamera(-43, 43, 43, -43, 1, 250)
  sun.position.copy(eye.position).addScaledVector(new THREE.Vector3(-0.55, 0.74, 0.41).normalize(), 122)
  sun.lookAt(eye.position)
  check(sun, true)
  assert.equal(check(eye), entrance)
  walk(-1400, 1915, -1.3)
  assert.equal(walk(-1469, 2127, -1.17), beach)
})
