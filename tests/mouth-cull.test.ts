import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createMouth } from '../src/mouth/index.ts'
import { riverProbes } from '../src/mouth/survey.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

test('Guadalmina trims only triangles outside each walking, shadow and reflection view', () => {
  const streets = loadStreets()
  const { root, update } = createMouth({ streets, textures: {} } as Assets)
  const scene = new THREE.Scene()
  scene.add(root)
  scene.updateMatrixWorld()
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]

  function check(camera: THREE.Camera, shadow?: THREE.Camera) {
    const view = shadow ?? camera
    view.updateMatrixWorld()
    const frustum = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse),
    )
    let original = 0,
      submitted = 0
    for (const mesh of root.children) {
      assert.ok(mesh instanceof THREE.Mesh)
      if (!mesh.visible || (shadow && !mesh.castShadow) || !frustum.intersectsObject(mesh)) continue
      const { geometry, material } = mesh
      const index = geometry.index!
      original += index.count
      let first = 0,
        end = 0
      if (mesh.intersectsFrustum(frustum)) {
        if (shadow) mesh.onBeforeShadow(null!, scene, camera, shadow, geometry, material, null!)
        else mesh.onBeforeRender(null!, scene, camera, geometry, material, null!)
        first = geometry.drawRange.start
        end = Math.min(index.count, first + geometry.drawRange.count)
        assert.ok(first % 3 === 0 && end % 3 === 0 && end > first)
        submitted += end - first
        if (shadow) mesh.onAfterShadow(null!, scene, camera, shadow, geometry, material, null!)
        else mesh.onAfterRender(null!, scene, camera, geometry, material, null!)
        assert.deepEqual(geometry.drawRange, { start: 0, count: Infinity })
      }
      // Every omitted triangle must lie wholly behind a single clipping plane.
      for (let i = 0; i < index.count; i += 3) {
        if (i >= first && i < end) continue
        for (let j = 0; j < 3; j++) corners[j].fromBufferAttribute(geometry.attributes.position, index.array[i + j])
        assert.ok(
          frustum.planes.some((plane) => corners.every((p) => plane.distanceToPoint(p) < 0)),
          mesh.name,
        )
      }
    }
    return { original, submitted }
  }

  function walk(x: number, z: number, yaw: number) {
    update(x, z, 0, 594, false, 135)
    const eye = new THREE.PerspectiveCamera(68, 16 / 9, 0.075, 24500)
    eye.position.set(x, streets.surface(x, z) + 1.64, z)
    eye.rotation.set(-0.055, yaw, 0, 'YXZ')
    return eye
  }

  // Offscreen reeds still cast into the sun's view as we leave the beach.
  const beach = walk(-1469, 2127, -1.17)
  const light = new THREE.OrthographicCamera(-43, 43, 43, -43, 1, 250)
  const target = new THREE.Vector3(-1469, streets.height(-1469, 2127), 2127)
  light.position.copy(target).addScaledVector(new THREE.Vector3(-0.55, 0.74, 0.41).normalize(), 122)
  light.lookAt(target)
  const shadows = check(beach, light)
  assert.ok(shadows.submitted > 0 && shadows.submitted < shadows.original)
  const exit = check(beach)
  assert.ok(exit.original > 0 && exit.submitted === 0)
  const outlet = check(walk(-1514, 2143, 2.83))
  assert.ok(outlet.submitted > 0 && outlet.submitted < outlet.original)

  const { x, z } = riverProbes[6]
  update(x, z, 0, 594, false, 135)
  const probe = new THREE.PerspectiveCamera(90, 1, 0.075, 24500)
  probe.position.set(x, streets.surface(x, z) + 0.37, z)
  for (const [dx, dy, dz] of [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 0, 1],
    [0, 0, -1],
    [0, 1, 0],
  ]) {
    probe.up.set(0, dy ? 0 : 1, -dy)
    probe.lookAt(x + dx, probe.position.y + dy, z + dz)
    check(probe)
  }
})
