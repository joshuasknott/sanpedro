import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createEstates } from '../src/estates/index.ts'
import type { Assets } from '../src/world/assets.ts'
import { Buildings } from '../src/world/buildings.ts'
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
  checkPass(root, camera, light, true)
  checkPass(root, camera, camera, false)
})

test('Calle 16 building ranges follow the mirror, sun, headlights and main camera independently', (t) => {
  // Only the facade atlases need a canvas. Use the real streets and packed geometry.
  const context: object = new Proxy({}, { get: () => () => context })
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
  const x = -1334.22,
    z = 1073.43,
    y = streets.surface(x, z)
  const buildings = new Buildings({ streets, textures: {} } as Assets)
  buildings.update(x, z, 280, 135)
  const { root } = buildings
  root.updateMatrixWorld()
  const camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.075, 24500)
  camera.position.set(x - 4.78, y + 2.82, z - 4.05)
  camera.lookAt(x + 3.28, y + 0.93, z + 2.78)
  const mirror = new THREE.PerspectiveCamera(2 * THREE.MathUtils.radToDeg(Math.atan(0.36)), 512 / 144, 0.18, 24500)
  mirror.position.set(x, y + 1.32, z)
  mirror.lookAt(x - 4.78, y + 1.32, z - 4.05)
  const sun = new THREE.OrthographicCamera(-43, 43, 43, -43, 1, 250)
  sun.position.set(x - 65, y + 90, z + 49)
  sun.lookAt(x, y, z)
  const beam = new THREE.PerspectiveCamera(74, 1, 0.48, 76)
  beam.position.set(x + 1.65, y + 0.635, z + 1.4)
  beam.lookAt(x + 11.6, y - 0.69, z + 9.8)
  checkPass(root, camera, mirror, false)
  checkPass(root, camera, sun, true)
  checkPass(root, camera, beam, true)
  checkPass(root, camera, camera, false)
})

function checkPass(root: THREE.Group, camera: THREE.Camera, pass: THREE.Camera, shadow: boolean) {
  const renderer = {} as THREE.WebGLRenderer
  const scene = new THREE.Scene()
  const group = new THREE.Group()
  const triangle = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  pass.updateMatrixWorld()
  const view = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(pass.projectionMatrix, pass.matrixWorldInverse),
  )
  let trimmed = 0
  root.traverseVisible((mesh) => {
    if (!(mesh instanceof THREE.Mesh) || (shadow && !mesh.castShadow)) return
    const { geometry, material } = mesh
    const index = geometry.index!
    const draw = mesh.intersectsFrustum(view)
    if (draw) {
      if (shadow) mesh.onBeforeShadow(renderer, scene, camera, pass, geometry, material, group)
      else mesh.onBeforeRender(renderer, scene, pass, geometry, material, group)
    }
    const { start, count } = geometry.drawRange
    if (draw && count < index.count) trimmed++
    const submitted = geometry.index!
    const end = draw ? Math.min(submitted.count, start + count) : 0
    let j = draw ? start : 0
    for (let i = 0; i < index.count; i += 3) {
      // The active index can skip interior gaps. Check it is an ordered
      // subsequence and prove every omitted face misses this pass.
      if (
        j < end &&
        index.array[i] === submitted.array[j] &&
        index.array[i + 1] === submitted.array[j + 1] &&
        index.array[i + 2] === submitted.array[j + 2]
      ) {
        j += 3
        continue
      }
      for (let j = 0; j < 3; j++) triangle[j].fromBufferAttribute(geometry.attributes.position, index.array[i + j])
      assert.ok(
        view.planes.some((plane) => triangle.every((vertex) => plane.distanceToPoint(vertex) < 0)),
        'a skipped triangle could intersect the camera',
      )
    }
    assert.equal(j, end)
    if (draw) {
      if (shadow) mesh.onAfterShadow(renderer, scene, camera, pass, geometry, material, group)
      else mesh.onAfterRender(renderer, scene, pass, geometry, material, group)
    }
    assert.equal(geometry.index, index)
    assert.deepEqual(geometry.drawRange, { start: 0, count: Infinity })
  })
  assert.ok(trimmed > 0)
}
