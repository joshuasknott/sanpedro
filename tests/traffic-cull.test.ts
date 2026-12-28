import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { Grid } from '../src/math.ts'
import { renderer } from '../src/traffic/render.ts'
import { models, type Car } from '../src/traffic/vehicles.ts'
import { town } from './fixture.ts'

function view(camera: THREE.Camera) {
  camera.updateMatrixWorld()
  return new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  )
}

test('traffic tests live slots independently for the road, mirror and shadow map after a relocation', () => {
  const cars = new Grid<Car>(40)
  for (const z of [12, -25]) {
    const car = { pose: { x: 0, z, dx: 0, dz: -1 }, paint: 0x777777, kind: 0, taxi: false }
    cars.add(0, z, car, 120)
  }
  const { root, update } = renderer(town([]), cars)
  const body = root.getObjectByName(models[0].name)
  assert.ok(body instanceof THREE.InstancedMesh && body.frustumCulled && body.castShadow)
  const front = new THREE.PerspectiveCamera(55, 16 / 9, 0.075, 24500)
  front.position.y = 1.3
  const rear = front.clone()
  rear.rotation.y = Math.PI
  const forward = view(front),
    mirror = view(rear)
  const light = new THREE.OrthographicCamera(-5, 5, 5, -5, 1, 80)
  light.position.set(0, 25, 12)
  light.lookAt(0, 0, 12)
  const shadow = view(light)

  update(0, 0, [], 20, 135, false, 0)
  assert.equal(body.count, 1)
  assert.ok(!body.intersectsFrustum(forward))
  assert.ok(body.intersectsFrustum(shadow))
  assert.ok(body.intersectsFrustum(mirror))
  assert.ok(
    body.intersectsFrustum(new THREE.FrustumArray().setFromArrayCamera(new THREE.ArrayCamera([front, rear]))),
  )
  assert.ok(!body.intersectsFrustum(forward))
  const sortCentre = body.boundingSphere!.center.clone()

  // A later slot can be the only one seen. Never compact the shared array.
  update(0, 0, [], 40, 135, false, 1)
  const before = body.instanceMatrix.array.slice()
  assert.ok(body.intersectsFrustum(forward))
  assert.ok(body.intersectsFrustum(mirror))
  assert.equal(body.count, 2)
  assert.deepEqual(body.instanceMatrix.array, before)
  assert.deepEqual(body.boundingSphere!.center, sortCentre)

  update(0, 200, [], 40, 135, false, 2)
  assert.equal(body.count, 0)
  assert.ok(!body.visible && !body.intersectsFrustum(mirror))
  update(0, -25, [], 20, 135, false, 3)
  assert.ok(body.visible && body.intersectsFrustum(forward))
  assert.ok(!body.intersectsFrustum(shadow))
  assert.ok(!body.intersectsFrustum(mirror))
  root.position.z = 37
  root.updateMatrixWorld()
  assert.ok(body.intersectsFrustum(mirror))
})

test('a single camera drops only off-screen opaque non-casters and preserves the order, colours and full mirror list', () => {
  const cars = new Grid<Car>(40)
  for (const [i, z] of [9, -13, 21, -26, 65, -71, 83, -95, 110].entries()) {
    const car = { pose: { x: 0, z, dx: 0, dz: -1 }, paint: 0x315273 + 0x130904 * i, kind: 0, taxi: false }
    cars.add(0, z, car, 160)
  }
  const whole = renderer(town([]), cars),
    compact = renderer(town([]), cars)
  const eye = new THREE.PerspectiveCamera(58, 16 / 9, 0.075, 24500)
  eye.position.set(0, 1.4, 0)
  const all = new THREE.ArrayCamera([eye])
  const matrix = new THREE.Matrix4(),
    compare = new THREE.Matrix4()
  for (const camera of [eye, eye, all, undefined]) {
    const visible = camera === eye ? view(eye) : undefined
    whole.update(0, 0, [], 157, 120, false, 1)
    compact.update(0, 0, [], 157, 120, false, 1, camera)
    let dropped = 0,
      tinted = 0
    for (const [k, full] of whole.root.children.entries()) {
      if (!(full instanceof THREE.InstancedMesh) || !full.count) continue
      const mesh = compact.root.children[k]
      assert.ok(mesh instanceof THREE.InstancedMesh)
      assert.equal(mesh.name, full.name)
      if (!full.boundingSphere) full.computeBoundingSphere()
      if (!mesh.boundingSphere) mesh.computeBoundingSphere()
      assert.deepEqual(mesh.boundingSphere, full.boundingSphere)
      let kept = 0
      for (let i = 0; i < full.count; i++) {
        full.getMatrixAt(i, matrix)
        if (visible && full.count > 1 && !full.castShadow && !full.material.transparent) {
          const bounds = full.geometry.boundingSphere!.clone().applyMatrix4(matrix)
          bounds.radius += 0.1
          if (!visible.intersectsSphere(bounds)) {
            dropped++
            if (full.instanceColor) tinted++
            continue
          }
        }
        mesh.getMatrixAt(kept, compare)
        assert.deepEqual(compare.elements, matrix.elements)
        if (full.instanceColor) {
          assert.deepEqual(
            mesh.instanceColor!.array.slice(kept * 3, kept * 3 + 3),
            full.instanceColor.array.slice(i * 3, i * 3 + 3),
          )
        }
        kept++
      }
      assert.equal(mesh.count, kept)
      assert.equal(mesh.visible, kept > 0)
      if (kept) assert.deepEqual(mesh.instanceMatrix.updateRanges, [{ start: 0, count: 16 * kept }])
    }
    if (visible) assert.ok(dropped >= 10 && tinted > 0)
    else assert.equal(dropped, 0)
    eye.rotation.y += Math.PI
  }
})
