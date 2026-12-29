import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3, ShaderLib, Texture, type WebGLRenderer } from 'three'
import { paintMaterial } from '../src/roads/paint.ts'
import type { Assets } from '../src/world/assets.ts'
import { RoadLights } from '../src/view/road-lights.ts'

test('wet-road lamp footprints follow each car on a slope, including the hidden cockpit shell', () => {
  const { driver, rival, uniforms } = new RoadLights()
  const root = new Group()
  root.position.set(-1003, 12.6, 1385)
  root.rotation.set(0.09, 2.7, -0.06, 'YXZ')
  root.visible = false
  const point = new Vector3(0.68, 0.66, 2.13)
  const lamp = root.localToWorld(point.clone())
  driver.set(root, { gear: 3, braking: false }, true)
  assert.ok(lamp.applyMatrix4(uniforms.toDriver.value).distanceTo(point) < 1e-8)
  const before = driver.power.x
  assert.ok(before > 0)
  driver.set(root, { gear: 3, braking: true }, true)
  assert.ok(uniforms.driverLamp.value.x > before * 3)
  rival.set(root, { gear: -1, braking: false }, true)
  assert.equal(uniforms.rivalLamp.value.z, 1)
  assert.equal(uniforms.driverLamp.value.z, 0)
  rival.set(undefined, undefined, true)
  assert.equal(rival.power.lengthSq(), 0)
  assert.ok(driver.power.lengthSq() > 0)
  driver.set(root, undefined, true)
  assert.equal(driver.power.lengthSq(), 0)
})
test('in sunshine only reversing and braking cast local light', () => {
  const { driver } = new RoadLights(),
    root = new Group()
  driver.set(root, { gear: 3, braking: false }, false)
  assert.equal(driver.power.lengthSq(), 0)
  driver.set(root, { gear: 1, braking: true }, false)
  assert.ok(driver.power.x > 0)
  assert.equal(driver.power.y, 0)
  driver.set(root, { gear: -1, braking: false }, false)
  assert.equal(driver.power.z, 1)
})

test('road markings share the ground’s live headlights and wet reflection coverage', () => {
  const lights = new RoadLights()
  const rain = { value: 0 }
  const textures = { asphalt: new Texture(), worn: new Texture() } as Assets['textures']
  const paint = paintMaterial(new Texture(), { textures }, lights, rain)
  const shader = { ...ShaderLib.lambert, uniforms: {} } as Parameters<typeof paint.onBeforeCompile>[0]
  paint.onBeforeCompile(shader, {} as WebGLRenderer)
  const { uniforms, vertexShader, fragmentShader } = shader
  assert.equal(uniforms.rain, rain)
  assert.equal(uniforms.toDriver, lights.uniforms.toDriver)
  assert.equal(uniforms.rivalLamp, lights.uniforms.rivalLamp)
  assert.match(vertexShader, /paintPoint = position;/)
  assert.match(fragmentShader, /roadLight\(paintPoint,toDriver/)
  assert.match(fragmentShader, /roadLight\(paintPoint,toRival/)
  assert.ok(
    fragmentShader.indexOf('#include <alphatest_fragment>') < fragmentShader.indexOf('roadLight(paintPoint,'),
  )
  assert.match(fragmentShader, /gl_FragColor.a=1.\+water/)
})
