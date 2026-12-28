import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createUrban } from '../src/urban/index.ts'
import { furnitureSelection } from '../src/urban/selection.ts'
import type { Assets } from '../src/world/assets.ts'
import { Horizon } from '../src/world/horizon.ts'
import { loadStreets } from './fixture.ts'

function frustum(camera: THREE.Camera) {
  camera.updateMatrixWorld()
  return new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  )
}

function matrices(mesh: THREE.InstancedMesh) {
  return Array.from({ length: mesh.count }, (_, i) => {
    const matrix = new THREE.Matrix4()
    mesh.getMatrixAt(i, matrix)
    return matrix
  })
}

// Independent of the selector's bounding spheres. A single separating plane
// must exclude every transformed vertex, so no triangle can cross the view.
function outside(mesh: THREE.InstancedMesh, matrix: THREE.Matrix4, view: THREE.Frustum) {
  const p = new THREE.Vector3()
  const vertices = mesh.geometry.attributes.position
  return view.planes.some((plane) => {
    for (let i = 0; i < vertices.count; i++) {
      p.fromBufferAttribute(vertices, i).applyMatrix4(matrix)
      if (plane.distanceToPoint(p) >= -0.01) return false
    }
    return true
  })
}

test('High walking and driving retain every visible fixture and off-camera sun caster in order', (t) => {
  const context = new Proxy({}, { get: () => () => ({ addColorStop() {} }) })
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => ({ getContext: () => context }) },
  })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'document', previous)
    else Reflect.deleteProperty(globalThis, 'document')
  })
  const assets = {
    streets: loadStreets(),
    region: new Uint16Array(297 * 277),
    sierra: new Uint16Array(46 * 450),
    textures: {},
  } as Assets
  const district = createUrban(assets)
  const scene = new THREE.Scene()
  const sky = new Horizon(scene, assets)
  const camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.075, 24500)
  scene.add(district.root, camera)
  const pools = district.root.children.filter((m) => m instanceof THREE.InstancedMesh)
  const { sun } = sky
  let rejected = 0,
    behind = 0
  for (const [x, z, yaw, drive] of [
    [-1425.11, 960.657, -2.506494, false],
    [-1425.11, 960.657, 0.635, false],
    [-1358.79, 1034.787, -2.506494, true],
    [-1433, 1009, 0.21, false],
  ] as const) {
    const xx = x + (drive ? 6.26 * Math.sin(yaw) : 0)
    const zz = z + (drive ? 6.26 * Math.cos(yaw) : 0)
    camera.position.set(xx, assets.streets.surface(xx, zz) + (drive ? 2.82 : 1.64), zz)
    camera.rotation.set(drive ? -0.16 : -0.055, yaw, 0, 'YXZ')
    camera.fov = drive ? 55 : 68
    camera.updateProjectionMatrix()
    district.update(x, z, 1, 594, false, 135)
    sky.update(camera, 1, 594, false)
    scene.updateMatrixWorld()
    const eye = frustum(camera)
    const active = pools.filter((m) => m.visible)
    // A caller without select() must see the original neighbourhood.
    const all = active.map((m) => {
      assert.ok(m.intersectsFrustum(eye))
      return matrices(m)
    })
    const previousSun = sun.shadow.camera.matrixWorld.clone()
    district.select(camera, sun)
    for (const m of active) assert.equal(m.intersectsFrustum(eye), m.count > 0)
    assert.ok(sun.shadow.camera.matrixWorld.equals(previousSun))
    sun.shadow.updateMatrices(sun)
    const light = frustum(sun.shadow.camera)
    for (const [i, mesh] of active.entries()) {
      const selected = matrices(mesh)
      if (mesh.castShadow) {
        assert.equal(mesh.intersectsFrustum(sun.shadow.getFrustum()), selected.length > 0)
        assert.deepEqual(matrices(mesh), selected)
      }
      let kept = 0
      for (const matrix of all[i]) {
        if (selected[kept]?.equals(matrix)) {
          if (mesh.castShadow && outside(mesh, matrix, eye) && !outside(mesh, matrix, light)) behind++
          kept++
        } else {
          assert.ok(outside(mesh, matrix, eye), mesh.name)
          if (mesh.castShadow) assert.ok(outside(mesh, matrix, light), mesh.name)
          rejected++
        }
      }
      assert.equal(kept, selected.length)
    }
    const versions = pools.map((m) => m.instanceMatrix.version)
    district.update(x, z, 2, 594, false, 135)
    district.select(camera, sun)
    for (const m of active) m.intersectsFrustum(eye)
    assert.deepEqual(
      pools.map((m) => m.instanceMatrix.version),
      versions,
    )
    // Stationary time-of-day changes happen before the streaming fast path.
    district.update(x, z, 3, 594, true, 135)
    district.select(camera, sun)
    for (const [i, m] of active.entries()) {
      assert.ok(m.intersectsFrustum(eye))
      assert.deepEqual(matrices(m), all[i])
    }
  }
  assert.ok(rejected > 0 && behind > 0)
})

test('a fresh draw can recover the full stream after a partial or empty selection', () => {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial(), 3)
  const camera = new THREE.PerspectiveCamera(60, 1, 0.075, 250)
  const rear = camera.clone()
  rear.rotation.y = Math.PI
  const sun = new THREE.DirectionalLight()
  sun.castShadow = true
  const selection = furnitureSelection([mesh])
  const front = frustum(camera),
    back = frustum(rear)
  const matrix = new THREE.Matrix4()
  function stream(z: number[]) {
    for (const [i, d] of z.entries()) mesh.setMatrixAt(i, matrix.makeTranslation(0, 0, d))
    mesh.instanceMatrix.needsUpdate = true
  }
  stream([12, -15, 22])
  const full = matrices(mesh)
  selection.select(camera, sun)
  assert.ok(mesh.intersectsFrustum(front))
  assert.deepEqual(matrices(mesh), [full[1]])
  const center = mesh.boundingSphere!.center.clone()
  assert.ok(mesh.intersectsFrustum(back))
  assert.deepEqual(matrices(mesh), full)
  for (const view of [undefined, new THREE.OrthographicCamera(), new THREE.ArrayCamera([camera, rear])]) {
    selection.select(camera, sun)
    mesh.intersectsFrustum(front)
    selection.select(view, sun)
    assert.ok(mesh.intersectsFrustum(front))
    assert.deepEqual(matrices(mesh), full)
  }
  selection.select(camera, sun)
  mesh.intersectsFrustum(front)
  sun.castShadow = false
  selection.select(camera, sun)
  assert.ok(mesh.intersectsFrustum(front))
  assert.deepEqual(matrices(mesh), full)
  sun.castShadow = true
  selection.select(camera, sun)
  mesh.intersectsFrustum(front)
  selection.reset()
  assert.ok(mesh.intersectsFrustum(front))
  assert.deepEqual(matrices(mesh), full)
  selection.select(camera, sun)
  stream([4, 6, 8])
  assert.ok(!mesh.intersectsFrustum(front))
  assert.equal(mesh.count, 0)
  mesh.instanceMatrix.clearUpdateRanges()
  const version = mesh.instanceMatrix.version
  selection.select(camera, undefined)
  assert.ok(mesh.intersectsFrustum(front))
  assert.equal(mesh.count, 3)
  // The CPU array can still hold an earlier prefix that never reached the GPU.
  assert.equal(mesh.instanceMatrix.version, version + 1)
  assert.deepEqual(mesh.instanceMatrix.updateRanges, [{ start: 0, count: 48 }])
  assert.deepEqual(
    matrices(mesh).map((m) => m.elements[14]),
    [4, 6, 8],
  )
  assert.ok(mesh.boundingSphere!.center.equals(center))
})
