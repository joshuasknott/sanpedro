import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createTurf } from '../src/golf/turf.ts'
import type { Assets } from '../src/world/assets.ts'
import { data, loadStreets } from './fixture.ts'

const streets = loadStreets()
const fairways = new Uint8Array(data('fairways.bin')).buffer
const turf = createTurf({ fairways, textures: {} } as Assets)
const camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.075, 24500)

function frustum() {
  camera.updateMatrixWorld()
  return new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  )
}

test('Calle 16 skips the first fully faded fairway and resets the eye for cockpit mirrors', () => {
  const x = -1383.114,
    z = 1006.005
  camera.position.set(x, streets.surface(x, z) + 1.64, z)
  camera.rotation.set(-0.055, -2.50535, 0, 'YXZ')
  const view = frustum()
  turf.update(x, z, 0, 594, camera.position)
  const candidates = turf.root.children.filter((m) => m.visible && view.intersectsObject(m))
  assert.ok(candidates.length > 0)
  assert.ok(candidates.every((m) => !m.intersectsFrustum(view)))

  turf.update(x, z, 0, 594)
  assert.ok(candidates.every((m) => m.intersectsFrustum(view)))
  camera.rotateY(Math.PI)
  const rear = frustum()
  for (const mesh of turf.root.children) {
    if (mesh.visible) assert.equal(mesh.intersectsFrustum(rear), rear.intersectsObject(mesh))
  }
})

test('every culled triangle is outside the actual camera frustum or beyond fog range', () => {
  const tri = new THREE.Triangle(),
    closest = new THREE.Vector3()
  let skipped = 0,
    kept = 0
  for (const [x, z, dx, dz, yaw, range] of [
    [-1383.114, 1006.005, 0, 0, -2.50535, 594],
    [-1383.114, 1006.005, 0, 9, 2.77, 594],
    [-1334, 1073, -4.78, -4.05, -2.27, 594],
    [-1225, 1166, 7, 5, 0.88, 468],
    [-1600, 1656, 0, 0, -1, 265],
    [-1400, 1550, -29, 10, 1.6, 760],
  ]) {
    camera.position.set(x + dx, streets.surface(x, z) + 2, z + dz)
    camera.rotation.set(-0.08, yaw, 0.01, 'YXZ')
    const view = frustum()
    turf.update(x, z, 0, range, camera.position)
    for (const mesh of turf.root.children) {
      if (!(mesh instanceof THREE.Mesh) || !mesh.visible || !view.intersectsObject(mesh)) continue
      if (mesh.intersectsFrustum(view)) {
        kept++
        continue
      }
      const p = mesh.geometry.attributes.position,
        ids = mesh.geometry.index.array
      for (let i = 0; i < ids.length; i += 3) {
        tri.setFromAttributeAndIndices(p, ids[i], ids[i + 1], ids[i + 2])
        const outside = view.planes.some(
          (plane) =>
            plane.distanceToPoint(tri.a) < 0 &&
            plane.distanceToPoint(tri.b) < 0 &&
            plane.distanceToPoint(tri.c) < 0,
        )
        assert.ok(outside || tri.closestPointToPoint(camera.position, closest).distanceTo(camera.position) > range)
        skipped++
      }
    }
  }
  assert.ok(kept > 0 && skipped > 0)
})
