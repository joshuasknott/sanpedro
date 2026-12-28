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
  const source = geometry.index
  if (shadow) mesh.onBeforeShadow(null!, scene, camera, shadow, geometry, material, null!)
  else mesh.onBeforeRender(null!, scene, camera, geometry, material, null!)
  const range = { ...geometry.drawRange }
  const packed = geometry.index === source ? undefined : geometry.index!
  if (shadow) mesh.onAfterShadow(null!, scene, camera, shadow, geometry, material, null!)
  else mesh.onAfterRender(null!, scene, camera, geometry, material, null!)
  assert.deepEqual(geometry.drawRange, { start: 0, count: Infinity })
  assert.equal(geometry.index, source)
  return packed ? { ...range, packed } : range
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
        const submitted = visible ? draw(mesh, scene, camera) : empty
        const { start, count } = submitted
        const selected = 'packed' in submitted ? (submitted.packed as THREE.BufferAttribute) : index
        if (!fades) assert.deepEqual({ start, count }, { start: clear.start, count: clear.count })
        if (visible) {
          const before = fades || pool ? Math.min(clear.count, index.count) : index.count
          saved += before - Math.min(count, index.count)
        }
        let j = start
        const end = Math.min(selected.count, start + count)
        for (let i = 0; i < index.count; i += 3) {
          if (
            j < end &&
            index.array[i] === selected.array[j] &&
            index.array[i + 1] === selected.array[j + 1] &&
            index.array[i + 2] === selected.array[j + 2]
          ) {
            j += 3
            continue
          }
          for (let j = 0; j < 3; j++) corners[j].fromBufferAttribute(attributes.position, index.array[i + j])
          if (view.planes.some((p) => corners.every((v) => p.distanceToPoint(v) < 0))) continue
          assert.ok(visible && fades && corners.every((v) => v.distanceTo(camera.position) >= 0.99 * 180))
        }
        assert.equal(j, end)
      })
    }
    assert.ok(saved > 0, 'expected trimmed indices for order ' + order)
  }
})

test('a cached interior gap is filled before its first face can enter the view', () => {
  const scene = new THREE.Scene()
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial())
  const g = mesh.geometry
  const positions: number[] = []
  for (const x of [-1, 8, 1]) {
    for (let i = 0; i < 500; i++) positions.push(x, 0, -10, x + 0.1, 0, -10, x, 0.1, -10)
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setIndex(Array.from({ length: positions.length / 3 }, (_, i) => i))
  trimBatch(mesh, 500, { fixed: true, compact: true })
  const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100)
  const near = draw(mesh, scene, camera)
  assert.ok('packed' in near)
  assert.equal(near.count, 3000)
  const version = near.packed.version
  camera.position.x = 1.5
  camera.updateMatrixWorld()
  const shifted = draw(mesh, scene, camera)
  assert.ok('packed' in shifted)
  assert.equal(shifted.packed, near.packed)
  assert.equal(shifted.packed.version, version)
  camera.position.x = 3.2
  camera.updateMatrixWorld()
  assert.deepEqual(draw(mesh, scene, camera), { start: 0, count: 4500 })
  camera.position.x = 0
  camera.updateMatrixWorld()
  assert.equal(draw(mesh, scene, camera).count, 3000)
  camera.right = 9
  camera.updateProjectionMatrix()
  assert.deepEqual(draw(mesh, scene, camera), { start: 0, count: 4500 })
})

test('array cameras keep any visible eye without filling the gap between runs', () => {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial())
  mesh.geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-4, 0, -10, -3, 0, -10, -4, 1, -10, 4, 0, -10, 5, 0, -10, 4, 1, -10], 3),
  )
  mesh.geometry.setIndex([0, 1, 2, 3, 4, 5])
  trimBatch(mesh, 1, { fixed: true })
  const left = new THREE.PerspectiveCamera(10, 1, 0.075, 100)
  const right = left.clone()
  const rig = new THREE.ArrayCamera([left, right])
  const frustum = new THREE.FrustumArray()
  assert.equal(mesh.intersectsFrustum(frustum.setFromArrayCamera(rig)), false)
  right.position.x = 4
  right.updateMatrixWorld()
  assert.equal(mesh.intersectsFrustum(frustum.setFromArrayCamera(rig)), true)
  assert.deepEqual(draw(mesh, new THREE.Scene(), rig), { start: 0, count: Infinity })
})
