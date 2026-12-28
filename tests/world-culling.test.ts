import assert from 'node:assert/strict'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import * as THREE from 'three'
import { createEstates } from '../src/estates/index.ts'
import type { Assets } from '../src/world/assets.ts'
import { Buildings } from '../src/world/buildings.ts'
import { trimBatch } from '../src/world/chunks.ts'
import { Ground } from '../src/world/ground.ts'
import { createRegion, fadeLimit, installDistanceFade, type Air } from '../src/world/region.ts'
import { data, loadStreets } from './fixture.ts'

function install(t: test.TestContext) {
  const { fog_fragment, fog_vertex } = THREE.ShaderChunk
  t.after(() => {
    Object.assign(THREE.ShaderChunk, { fog_fragment, fog_vertex })
  })
  installDistanceFade()
}

function draw(mesh: THREE.Mesh, scene: THREE.Scene, camera: THREE.Camera, shadow?: THREE.Camera) {
  const { geometry, material } = mesh
  assert.ok(!Array.isArray(material))
  if (shadow) mesh.onBeforeShadow(null!, scene, camera, shadow, geometry, material, null!)
  else mesh.onBeforeRender(null!, scene, camera, geometry, material, null!)
  const range = { ...geometry.drawRange }
  if (shadow) mesh.onAfterShadow(null!, scene, camera, shadow, geometry, material, null!)
  else mesh.onAfterRender(null!, scene, camera, geometry, material, null!)
  assert.deepEqual(geometry.drawRange, { start: 0, count: Infinity })
  return range
}

test('only the installed radial fog clips opaque building runs, independently of shadows and other cameras', (t) => {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 500)
  const light = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 500)
  const material = new THREE.MeshLambertMaterial()
  const g = new THREE.BufferGeometry()
  const positions = [160, 98, 130].flatMap((d) => [-1, -1, -d, 1, -1, -d, 0, 1, -d])
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setIndex([0, 1, 2, 3, 4, 5, 6, 7, 8])
  const mesh = new THREE.Mesh(g, material)
  trimBatch(mesh, 48, { fade: fadeLimit })
  const full = { start: 0, count: 9 }
  scene.fog = new THREE.Fog(0, 10, 100)
  assert.deepEqual(draw(mesh, scene, camera), full)
  install(t)
  // Keep the partly dissolved middle face. A light can still see all three.
  assert.deepEqual(draw(mesh, scene, camera), { start: 3, count: 3 })
  assert.deepEqual(draw(mesh, scene, camera, light), full)
  const rig = new THREE.Group()
  rig.position.z = -75
  const mirror = camera.clone()
  rig.add(mirror)
  rig.updateMatrixWorld()
  assert.deepEqual(draw(mesh, scene, mirror), full)
  scene.fog.far = 65
  assert.equal(draw(mesh, scene, camera).count, 0)
  material.fog = false
  assert.deepEqual(draw(mesh, scene, camera), full)
  material.fog = true
  scene.overrideMaterial = new THREE.MeshDepthMaterial()
  assert.deepEqual(draw(mesh, scene, camera), full)
  scene.overrideMaterial = null
  scene.fog = new THREE.FogExp2()
  assert.deepEqual(draw(mesh, scene, camera), full)
  scene.fog = null
  assert.deepEqual(draw(mesh, scene, camera), full)
})

test('Calle 16 keeps every potentially visible terrain, building and frontage triangle in both directions', (t) => {
  install(t)
  const context: object = new Proxy(
    {},
    { get: (_, key) => (key === 'getImageData' ? () => ({ data: [] }) : () => context) },
  )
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
  const assets = {
    streets,
    textures: {},
    ground: new Int16Array(Uint8Array.from(gunzipSync(data('surface.bin'))).buffer),
    region: new Uint16Array(Uint8Array.from(data('region.bin')).buffer),
  } as Assets
  const x = -1425,
    z = 960
  const ground = new Ground(assets, {} as Air, [], 64)
  const buildings = new Buildings(assets)
  const estates = createEstates(assets)
  const region = createRegion(assets, {} as Air)
  ground.update(x, z, 265)
  buildings.update(x, z, 265, 54)
  estates.update(x, z, 0, 265, false, 54)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.075, 24500)
  camera.position.set(x, streets.height(x, z) + 1.7, z)
  const view = new THREE.Frustum(),
    matrix = new THREE.Matrix4()
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  for (const [root, order] of [
    [region, 6],
    [ground.root, -3],
    [buildings.root, 0],
    [estates.root, -4],
  ] as const) {
    let saved = 0
    for (const yaw of [-2.506494, Math.PI - 2.506494]) {
      camera.rotation.set(-0.055, yaw, 0, 'YXZ')
      camera.updateMatrixWorld()
      view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      root.traverseVisible((mesh) => {
        if (!(mesh instanceof THREE.Mesh) || mesh.material.transparent) return
        const visible = mesh.intersectsFrustum(view)
        const empty = { start: 0, count: 0 }
        const pool = root === estates.root && mesh.material instanceof THREE.MeshPhongMaterial
        const fades = root === buildings.root || (root === estates.root && !pool)
        assert.equal(mesh.renderOrder, pool ? 0 : order)
        const { index, attributes } = mesh.geometry
        scene.fog = null
        const clear = visible ? draw(mesh, scene, camera) : empty
        scene.fog = new THREE.Fog(0, 5, 180)
        const { start, count } = visible ? draw(mesh, scene, camera) : empty
        if (!fades) assert.deepEqual({ start, count }, clear)
        if (visible) {
          const before = fades || pool ? Math.min(clear.count, index.count) : index.count
          saved += before - Math.min(count, index.count)
        }
        for (let i = 0; i < index.count; i += 3) {
          if (i >= start && i < start + count) continue
          for (let j = 0; j < 3; j++) corners[j].fromBufferAttribute(attributes.position, index.array[i + j])
          if (view.planes.some((p) => corners.every((v) => p.distanceToPoint(v) < 0))) continue
          assert.ok(visible && fades && corners.every((v) => v.distanceTo(camera.position) >= 0.99 * 180))
        }
      })
    }
    assert.ok(saved > 0, 'expected trimmed indices for order ' + order)
  }
})
