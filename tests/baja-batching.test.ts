import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createEstates } from '../src/estates/index.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

test('estate batches trim only off-screen triangles and restore the full range between passes', () => {
  const streets = loadStreets()
  const { root, update } = createEstates({ streets } as Assets)
  const x = -1348,
    z = 1590,
    y = streets.surface(x, z)
  update(x, z, 0, 240, false, 135)
  root.updateMatrixWorld()
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.075, 24500)
  camera.position.set(x, y + 2.82, z + 6.26)
  camera.lookAt(x, y + 0.93, z - 4.3)
  const light = new THREE.OrthographicCamera(-43, 43, 43, -43, 1, 250)
  light.position.set(x - 65, y + 90, z + 49)
  light.lookAt(x, y, z)
  const renderer = {} as THREE.WebGLRenderer
  const scene = new THREE.Scene()
  const group = new THREE.Group()
  const triangle = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  for (const pass of [light, camera]) {
    pass.updateMatrixWorld()
    const view = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(pass.projectionMatrix, pass.matrixWorldInverse),
    )
    let trimmed = 0
    root.traverseVisible((mesh) => {
      if (!(mesh instanceof THREE.Mesh) || (pass === light && !mesh.castShadow)) return
      const { geometry, material } = mesh
      const index = geometry.index!
      const draw = mesh.intersectsFrustum(view)
      if (draw) {
        if (pass === light) mesh.onBeforeShadow(renderer, scene, camera, light, geometry, material, group)
        else mesh.onBeforeRender(renderer, scene, camera, geometry, material, group)
      }
      const { start, count } = geometry.drawRange
      if (draw && count < index.count) trimmed++
      for (let i = 0; i < index.count; i += 3) {
        if (draw && i >= start && i < start + count) continue
        for (let j = 0; j < 3; j++)
          triangle[j].fromBufferAttribute(geometry.attributes.position, index.array[i + j])
        assert.ok(
          view.planes.some((plane) => triangle.every((vertex) => plane.distanceToPoint(vertex) < 0)),
          'a skipped triangle could intersect the camera',
        )
      }
      if (draw) {
        if (pass === light) mesh.onAfterShadow(renderer, scene, camera, light, geometry, material, group)
        else mesh.onAfterRender(renderer, scene, camera, geometry, material, group)
      }
      assert.deepEqual(geometry.drawRange, { start: 0, count: Infinity })
    })
    assert.ok(trimmed > 0)
  }
})
