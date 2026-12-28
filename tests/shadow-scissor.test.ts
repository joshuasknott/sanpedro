import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createMirrors } from '../src/cockpit/mirrors.ts'
import type { Assets } from '../src/world/assets.ts'
import { Horizon } from '../src/world/horizon.ts'
import { batchProjection } from '../src/world/shadowScissor.ts'
import { town } from './fixture.ts'

function fixture() {
  const scene = new THREE.Scene()
  const sky = new Horizon(scene, {
    streets: town([]),
    region: new Uint16Array(297 * 277),
    sierra: new Uint16Array(46 * 450),
    textures: {},
  } as Assets)
  const camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.075, 24500)
  camera.position.set(-1425.11, 1.64, 960.657)
  camera.rotation.set(-0.055, -2.506494, 0, 'YXZ')
  const { sun } = sky
  const { shadow } = sun
  function allocate(size: number) {
    shadow.mapSize.setScalar(size)
    const map = new THREE.WebGLRenderTarget(size, size)
    map.depthTexture = new THREE.DepthTexture(size, size)
    map.depthTexture.compareFunction = THREE.LessEqualCompare
    shadow.map = map
    return map
  }
  function draw(view: THREE.Camera = camera) {
    view.updateMatrixWorld()
    scene.updateMatrixWorld()
    // Match WebGLShadowMap's runtime signature.
    Reflect.apply(shadow.updateMatrices, shadow, [sun, view])
  }
  return { scene, sky, camera, shadow, allocate, draw }
}

test('sun scissor contains biased, filtered receivers across camera and lighting changes', () => {
  const { sky, camera, shadow, allocate, draw } = fixture()
  const point = new THREE.Vector3()
  const samples = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1]
  for (const size of [1024, 1536, 2048, 3072]) {
    const map = allocate(size)
    for (const mode of ['day', 'evening', 'night'] as const) {
      for (const wet of [false, true]) {
        sky.setLight(mode, wet)
        for (let i = 0; i < 24; i++) {
          camera.rotation.set(0.28 * Math.sin(i), -2.506494 + (i * Math.PI) / 12, 0.04 * Math.cos(i), 'YXZ')
          camera.aspect = i % 2 ? 9 / 16 : 16 / 9
          camera.fov = [68, 55, 82, 15][i % 4]
          camera.updateProjectionMatrix()
          sky.update(camera, 0, 594, false)
          draw()
          const { x, y, z: w, w: h } = map.scissor
          assert.deepEqual(map.viewport.toArray(), [0, 0, size, size])
          if (mode === 'day' && !i) assert.ok(map.scissorTest && w * h < 0.55 * size * size)
          const margin = 1 + shadow.radius + (shadow.normalBias * size) / 86
          for (const depth of [camera.near, 0.5, 5, 12, 25, 35, 40, 47, 65, 80, 100, 180, camera.far]) {
            const half = depth * Math.tan((camera.fov * Math.PI) / 360)
            for (const u of samples) {
              for (const v of samples) {
                point
                  .set(u * half * camera.aspect, v * half, -depth)
                  .applyMatrix4(camera.matrixWorld)
                  .applyMatrix4(shadow.matrix)
                  .multiplyScalar(size)
                // A filter footprint entirely beyond either map axis cannot sample a texel.
                if (
                  point.x + margin < 0 ||
                  point.y + margin < 0 ||
                  point.x - margin > size ||
                  point.y - margin > size
                )
                  continue
                assert.ok(!x || point.x - margin >= x)
                assert.ok(!y || point.y - margin >= y)
                assert.ok(x + w === size || point.x + margin <= x + w)
                assert.ok(y + h === size || point.y + margin <= y + h)
              }
            }
          }
        }
      }
    }
  }
})

test('diagonal beach views exclude far corners that project beyond the shadow map', () => {
  const { sky, camera, allocate, draw } = fixture()
  const size = 2048
  const map = allocate(size)
  sky.setLight('day', false)
  camera.rotation.set(-0.055, -1.17, 0, 'YXZ')
  for (let i = 0; i <= 46; i += 2) {
    camera.position.set(-1469 + i * Math.sin(1.17), 1.7, 2127 - i * Math.cos(1.17))
    sky.update(camera, 0, 594, false)
    draw()
    assert.ok(map.scissorTest && map.scissor.z * map.scissor.w < 0.55 * size * size)
  }
})

test('sun culling covers every writable texel at every depth and resets for mirrors', () => {
  const { sky, camera, shadow, allocate, draw } = fixture()
  const sun = shadow.camera
  const projection = sun.projectionMatrix.clone()
  const point = new THREE.Vector3()
  const full = new THREE.Frustum()
  const batch = new THREE.Frustum()
  const world = new THREE.Matrix4()
  let trimmed = 0
  for (const size of [1024, 2048, 3072]) {
    const map = allocate(size)
    for (const mode of ['day', 'evening', 'night'] as const) {
      sky.setLight(mode, false)
      for (let i = 0; i < 12; i++) {
        camera.rotation.set(-0.055, -2.506494 + (i * Math.PI) / 6, 0, 'YXZ')
        sky.update(camera, 0, 594, false)
        draw()
        assert.deepEqual(sun.projectionMatrix, projection)
        assert.equal(batchProjection(camera), camera.projectionMatrix)
        const { x, y, z: w, w: h } = map.scissor
        const inverse = shadow.matrix.clone().invert()
        full.setFromProjectionMatrix(world.multiplyMatrices(projection, sun.matrixWorldInverse))
        batch.setFromProjectionMatrix(world.multiplyMatrices(batchProjection(sun), sun.matrixWorldInverse))
        const casters = shadow.getFrustum()
        // Sample the centres of the outermost writable texels, avoiding
        // round-off at the exact boundary of an uncropped map.
        for (const u of [x + 0.5, x + w - 0.5]) {
          for (const v of [y + 0.5, y + h - 0.5]) {
            for (const depth of [0.001, 0.5, 0.999]) {
              point.set(u / size, v / size, depth).applyMatrix4(inverse)
              assert.ok(casters.containsPoint(point) && batch.containsPoint(point))
            }
          }
        }
        for (const u of [0.01, 0.99]) {
          for (const v of [0.01, 0.99]) {
            point.set(u, v, 0.5).applyMatrix4(inverse)
            assert.ok(full.containsPoint(point))
            assert.equal(batch.containsPoint(point), casters.containsPoint(point))
            if (!casters.containsPoint(point)) trimmed++
          }
        }
        sky.update(camera, 0, 594, false, true)
        draw()
        assert.equal(batchProjection(sun), sun.projectionMatrix)
        assert.deepEqual(shadow.getFrustum(), full)
      }
    }
  }
  assert.ok(trimmed > 0)
})

test('sun PCF targets keep their depth comparison and shed unused colour channels', () => {
  const { allocate, draw } = fixture()
  for (const size of [1024, 1536, 2048, 3072]) {
    const map = allocate(size)
    const depth = map.depthTexture!
    draw()
    draw()
    assert.equal(map.texture.format, THREE.RedFormat)
    assert.equal(map.depthTexture, depth)
    assert.equal(depth.compareFunction, THREE.LessEqualCompare)
    assert.equal(depth.image.width, size)
    assert.equal(depth.image.height, size)
  }
  const raw = allocate(1024)
  raw.depthTexture!.compareFunction = null
  draw()
  assert.equal(raw.texture.format, THREE.RGBAFormat)
  const custom = allocate(1024)
  custom.texture.type = THREE.HalfFloatType
  draw()
  assert.equal(custom.texture.format, THREE.RGBAFormat)
  const explicit = allocate(1024)
  explicit.texture.internalFormat = 'RGBA8'
  draw()
  assert.equal(explicit.texture.format, THREE.RGBAFormat)
})

test('secondary views and unsupported projections get a full shadow target', () => {
  const { sky, camera, allocate, draw } = fixture()
  const map = allocate(2048)
  const probe = camera.clone()
  for (const other of [probe, new THREE.ArrayCamera(), new THREE.OrthographicCamera()]) {
    sky.update(camera, 0, 594, false)
    draw()
    assert.ok(map.scissorTest)
    if (other !== probe) sky.update(other, 0, 594, false)
    draw(other)
    assert.equal(map.scissorTest, false)
    assert.deepEqual(map.scissor.toArray(), [0, 0, 2048, 2048])
  }
})

test('mirrors wait for a full cockpit main pass after exterior or quality changes', () => {
  const { scene, sky, camera, shadow, allocate, draw } = fixture()
  const car = new THREE.Group(),
    guide = new THREE.Group(),
    cockpit = new THREE.Group()
  const probe = new THREE.MeshBasicMaterial()
  const glass = new THREE.Mesh(new THREE.BufferGeometry(), probe)
  const mirrors = createMirrors(cockpit, glass)
  let calls = 0
  const renderer = {
    shadowMap: { enabled: true, autoUpdate: true, needsUpdate: false },
    extensions: { has: () => false },
    getRenderTarget: () => null,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    setRenderTarget() {},
    render() {
      assert.equal(shadow.map?.scissorTest, false)
      calls++
    },
  } as unknown as THREE.WebGLRenderer
  const mirror = () => mirrors.render(renderer, scene, car, guide, 3, 1)
  const map = allocate(2048)
  sky.update(camera, 0, 594, false)
  draw()
  assert.ok(map.scissorTest)
  sky.update(camera, 0, 594, false, true)
  mirror()
  assert.equal(calls, 0)
  assert.ok(map.scissorTest)
  draw()
  mirror()
  assert.equal(calls, 1)
  assert.notEqual(glass.material, probe)
  shadow.map = null
  renderer.shadowMap.needsUpdate = true
  mirror()
  assert.equal(calls, 1)
  assert.equal(glass.material, probe)
  assert.ok(renderer.shadowMap.needsUpdate)
  allocate(1536)
  draw()
  mirror()
  assert.equal(calls, 2)
  mirrors.dispose()
})
