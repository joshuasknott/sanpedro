import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createAzahar } from '../src/azahar/index.ts'
import { level, world } from '../src/azahar/site.ts'
import { Session } from '../src/game/session.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

test('135B keeps every visible face in order across walks, mirrors and independent shadow passes', () => {
  const streets = loadStreets()
  const texture = new THREE.Texture()
  const assets = {
    streets,
    textures: { setts: texture, tile: texture, plaster: texture, azahar: texture, refraction: new THREE.Texture() },
  } as Assets
  const site = createAzahar(assets, new Session(streets).garden, { value: 0 })
  site.update(-1425.11, 960.657, 0, 594, false, 135, false)
  const scene = new THREE.Scene()
  scene.add(site.root)
  scene.updateMatrixWorld()
  const meshes: THREE.Mesh[] = []
  const plants: THREE.Mesh[] = []
  site.root.traverseVisible((mesh) => {
    if (mesh instanceof THREE.Mesh && mesh.geometry.hasAttribute('gardenLight')) {
      if (mesh.material.alphaTest) plants.push(mesh)
      else meshes.push(mesh)
    }
  })
  assert.equal(plants.length, 1)
  const gain = plants[0].geometry.getAttribute('gardenLight')
  assert.ok(gain.normalized && gain.array instanceof Uint8Array)
  assert.equal(gain.count, plants[0].geometry.getAttribute('position').count)
  assert.ok(gain.array.some((v) => v > 0))
  assert.equal(meshes.length, 2)
  assert.equal(meshes.filter((m) => m.castShadow).length, 1)

  const street = new THREE.PerspectiveCamera(68, 16 / 9, 0.075, 24500)
  street.position.set(-1425.11, 26.85, 960.657)
  street.rotation.set(-0.055, -2.506494, 0, 'YXZ')
  const gate = world(1, -6.4)
  const mirror = new THREE.PerspectiveCamera(40, 512 / 144, 0.18, 24500)
  mirror.position.set(gate.x, level + 1.32, gate.z)
  const courtyard = world(-21, 16)
  mirror.lookAt(courtyard.x, level + 1, courtyard.z)
  const sun = new THREE.OrthographicCamera(-13, 13, 13, -13, 1, 250)
  sun.position.set(courtyard.x - 55, level + 74, courtyard.z + 41)
  sun.lookAt(courtyard.x, level, courtyard.z)
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  for (const mesh of meshes) {
    const { geometry, material } = mesh
    const original = geometry.index!
    const source = original.array.slice()
    assert.equal(mesh.renderOrder, -6)
    assert.equal(geometry.groups.length, 0)
    function check(camera: THREE.Camera, shadow = false) {
      camera.updateMatrixWorld()
      const view = new THREE.Frustum().setFromProjectionMatrix(
        new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      )
      if (shadow) mesh.onBeforeShadow(null!, scene, street, camera, geometry, material, null!)
      else mesh.onBeforeRender(null!, scene, camera, geometry, material, null!)
      const selected = geometry.index!
      const { start, count } = geometry.drawRange
      const end = Math.min(start + count, selected.count)
      if (shadow || camera instanceof THREE.ArrayCamera || !mesh.frustumCulled) assert.equal(selected, original)
      let next = start
      // The actual draw must be an ordered subsequence. Every omitted triangle
      // must lie wholly outside one world-space clipping plane.
      for (let i = 0; i < source.length; i += 3) {
        if (
          next < end &&
          source[i] === selected.array[next] &&
          source[i + 1] === selected.array[next + 1] &&
          source[i + 2] === selected.array[next + 2]
        ) {
          next += 3
          continue
        }
        for (let j = 0; j < 3; j++)
          corners[j].fromBufferAttribute(geometry.attributes.position, source[i + j]).applyMatrix4(mesh.matrixWorld)
        assert.ok(view.planes.some((plane) => corners.every((p) => plane.distanceToPoint(p) < 0)))
      }
      assert.equal(next, end)
      if (shadow) mesh.onAfterShadow(null!, scene, street, camera, geometry, material, null!)
      else mesh.onAfterRender(null!, scene, camera, geometry, material, null!)
      assert.equal(geometry.index, original)
      assert.deepEqual(geometry.drawRange, { start: 0, count: Infinity })
      return { selected, version: selected.version, count: end - start }
    }
    const first = check(street)
    assert.ok(first.count > 0 && first.count < original.count)
    if (mesh.castShadow) check(sun, true)
    const repeat = check(street)
    assert.equal(repeat.selected, first.selected)
    assert.equal(repeat.version, first.version)
    check(mirror)
    assert.equal(check(street).count, first.count)
    assert.equal(check(new THREE.ArrayCamera()).count, original.count)
    mesh.frustumCulled = false
    assert.equal(check(street).count, original.count)
    assert.deepEqual(original.array, source)
  }
})
