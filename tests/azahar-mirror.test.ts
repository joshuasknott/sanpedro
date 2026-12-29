import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { poolView, TerraceMirror, poolUniforms } from '../src/azahar/mirror.ts'
import { level, world, east, south, angle } from '../src/azahar/site.ts'

function at(u: number, h: number, v: number) {
  const { x, z } = world(u, v)
  return new THREE.Vector3(x, level + h, z)
}

test('the tilted pool eye projects the waterline exactly and clips submerged faces', () => {
  for (const aspect of [2.39, 9 / 16, 1]) {
    const eye = new THREE.PerspectiveCamera(62, aspect, 0.08, 24500)
    eye.position.copy(at(-17.32, 1.61, 25.4))
    eye.lookAt(at(-16, 0.4, 15))
    eye.rotateZ(0.07)
    eye.updateMatrixWorld()
    const mirror = new THREE.PerspectiveCamera()
    for (const height of [-0.092, 0.068]) {
      assert.ok(poolView(eye, mirror, level + height))
      for (const u of [-20, -17, -14]) {
        const p = at(u, height, 20)
        const real = p.clone().project(eye)
        const virtual = p.clone().project(mirror)
        assert.ok(Math.abs(virtual.x + real.x) < 1e-9 && Math.abs(virtual.y - real.y) < 1e-9)
        assert.ok(at(u, height - 0.05, 20).project(mirror).z < -1)
        const above = at(u, height + 0.05, 20).project(mirror).z
        assert.ok(above > -1 && above < 1)
      }
    }
  }
})

test('only the nearby ponds refresh, with the water excluded from its own texture', () => {
  const main = new THREE.Scene(),
    root = new THREE.Group()
  root.position.set(east, level, south)
  root.rotation.y = -angle
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshPhongMaterial())
  water.material.userData.probeMix = { value: 1 }
  root.add(water)
  const sky = new THREE.HemisphereLight(),
    sun = new THREE.DirectionalLight()
  main.add(sky, sun, root)
  const current = new THREE.WebGLRenderTarget(8, 8)
  let target = current,
    calls = 0,
    alpha = 0.95,
    fail = false
  const color = new THREE.Color(0x445566)
  const renderer = {
    shadowMap: { enabled: false, autoUpdate: true, needsUpdate: true },
    extensions: { has: () => false },
    getRenderTarget: () => target,
    setRenderTarget: (t: typeof current) => {
      target = t
    },
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    getClearAlpha: () => alpha,
    getClearColor: (c: THREE.Color) => c.copy(color),
    setClearColor: (value: THREE.ColorRepresentation, a: number) => {
      color.set(value)
      alpha = a
    },
    render: (subset: THREE.Scene) => {
      calls++
      assert.equal(water.visible, false)
      assert.equal(alpha, 0)
      assert.equal(renderer.shadowMap.autoUpdate, false)
      assert.notEqual(target, current)
      assert.equal(subset.children.length, 3)
      assert.equal(root.parent, main)
      if (fail) throw Error('interrupted')
    },
  } as unknown as THREE.WebGLRenderer
  const u = poolUniforms()
  const reflection = new TerraceMirror(root, water, 0, u)
  const eye = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 200)
  function draw(quality = 3) {
    const pond = reflection.prepare(renderer, eye, quality)
    if (pond) reflection.render(renderer, eye, sun, sky, quality, pond)
    return u.gardenGain.value
  }
  eye.position.copy(at(-21, 1.7, 26))
  eye.lookAt(at(-17, 1, 14))
  assert.equal(draw(2), 0)
  assert.equal(reflection.prepare(renderer, eye, 2), undefined)
  renderer.shadowMap.enabled = true
  sun.castShadow = true
  sun.shadow.map = new THREE.WebGLRenderTarget(64, 64)
  sun.shadow.map.scissorTest = true
  assert.ok(reflection.prepare(renderer, eye, 3), 'a visible pool requests a full map even after a cropped frame')
  assert.equal(draw(), 0)
  assert.equal(calls, 0)
  sun.shadow.map.scissorTest = false
  assert.equal(draw(), 1)
  assert.equal(draw(), 1)
  assert.equal(calls, 1)
  assert.equal(u.gardenImage.value?.image.width, 512)
  assert.equal(draw(4), 1)
  assert.equal(u.gardenImage.value?.image.width, 896)
  assert.equal(calls, 2)
  eye.position.copy(at(1.36, 1.7, -4.47))
  eye.lookAt(at(5, 1.7, -4.47))
  assert.equal(reflection.prepare(renderer, eye, 3), undefined, 'looking away keeps street shadow cropping')
  eye.lookAt(at(-9, 0, -3))
  assert.equal(draw(), -1)
  eye.rotation.x += 0.02
  fail = true
  assert.throws(() => draw(), /interrupted/)
  assert.equal(target, current)
  assert.equal(color.getHex(), 0x445566)
  assert.equal(alpha, 0.95)
  assert.equal(renderer.shadowMap.autoUpdate, true)
  assert.equal(renderer.shadowMap.needsUpdate, true)
  assert.equal(water.visible, true)
  assert.equal(root.parent, main)
  assert.equal(u.gardenGain.value, 0)
  eye.position.copy(at(7, 1.7, -11))
  assert.equal(reflection.prepare(renderer, eye, 3), undefined)
  assert.equal(draw(), 0)
  assert.equal(calls, 4)
  reflection.release()
  assert.equal(u.gardenImage.value, null)
})
