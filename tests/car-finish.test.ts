import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, MeshPhysicalMaterial, MeshStandardMaterial, ShaderLib, type WebGLRenderer } from 'three'
import { createCar } from '../src/car/index.ts'
import { fitRain, releaseBeads } from '../src/car/beads.ts'
import { fitLivery } from '../src/car/livery.ts'
import { paints } from '../src/game/events.ts'
import { PaintReflections } from '../src/view/paint.ts'
import type { Rig } from '../src/view/rig.ts'
import { town } from './fixture.ts'

function shaderFor(material: MeshStandardMaterial) {
  const source = material instanceof MeshPhysicalMaterial ? ShaderLib.physical : ShaderLib.standard
  const shader = { ...source, uniforms: {} } as Parameters<typeof material.onBeforeCompile>[0]
  material.onBeforeCompile(shader, {} as WebGLRenderer)
  return shader
}

test('the bonnet and body keep a single glossy street reflection above the tinted base on every paint', () => {
  const car = createCar()
  const hood = new MeshPhysicalMaterial()
  const stripes = fitLivery(hood, true)
  fitRain(hood)
  const reflections = new PaintReflections({ car, cockpit: { enamel: hood } } as Rig, town([]), [])
  const body = shaderFor(car.enamel)
  const bonnet = shaderFor(hood)
  assert.equal(body.fragmentShader, bonnet.fragmentShader)
  assert.notEqual(body.vertexShader, bonnet.vertexShader)
  assert.deepEqual(Object.keys(body.uniforms).sort(), [
    'localSky',
    'paintLimit',
    'passingLamps',
    'skyOrigin',
    'streetLight',
    'tBeads',
    'wetBody',
  ])
  const source = body.fragmentShader
  assert.match(source, /return streetReflection\(envMapColor\.rgb/)
  const cutoff = Number(/roughness > ([\d.]+)/.exec(source)?.[1])
  const base = source.slice(source.indexOf('#include <lights_fragment_end>'), source.indexOf('vec3 totalDiffuse'))
  assert.match(base, /bodyPoint\.y/)
  assert.match(base, /reflectedLight\.indirectSpecular \*=/)
  assert.doesNotMatch(base, /clearcoat|texture|gl_FragCoord/)
  for (const material of [car.enamel, hood]) {
    assert.ok(material.clearcoat > 0 && material.clearcoatRoughness < cutoff && material.roughness > cutoff)
    assert.equal(material.roughness, car.enamel.roughness)
    assert.equal(material.clearcoatRoughness, car.enamel.clearcoatRoughness)
  }
  const version = car.enamel.version
  for (const paint of paints) {
    car.setPaint(paint.color, paint.stripes)
    stripes(!!paint.stripes)
    assert.equal(car.enamel.color.getHex(), paint.color)
    assert.equal(car.enamel.version, version)
    assert.equal(body.uniforms.paintLimit.value, paint.stripes ? 1 : 0)
    assert.equal(bonnet.uniforms.paintLimit.value, body.uniforms.paintLimit.value)
  }
  reflections.update(0, 0, true)
  assert.ok(body.uniforms.skyOrigin.value.w > 0)
  reflections.update(0, 0, false)
  assert.equal(bonnet.uniforms.skyOrigin.value.w, 0)
  reflections.release()
})

test('late rivals share the reflection field while each car follows its own lamps', () => {
  const car = createCar()
  const hood = new MeshPhysicalMaterial()
  const streets = town([])
  const rig = { car, cockpit: { enamel: hood }, opponentCar: undefined as ReturnType<typeof createCar> | undefined }
  const paint = new PaintReflections(rig as Rig, streets, [])
  const driver = shaderFor(car.enamel)
  const rival = (rig.opponentCar = createCar(0x298aca, true))
  const version = rival.enamel.version
  paint.update(1, 3, true, 1, undefined, true)
  const first = rival.enamel.customProgramCacheKey()
  const other = shaderFor(rival.enamel)
  assert.equal(driver.fragmentShader, other.fragmentShader)
  assert.equal(other.uniforms.localSky, driver.uniforms.localSky)
  assert.equal(other.uniforms.passingLamps, shaderFor(rival.windows).uniforms.passingLamps)
  assert.notEqual(other.uniforms.passingLamps, driver.uniforms.passingLamps)
  assert.equal(other.uniforms.streetLight, driver.uniforms.streetLight)
  assert.deepEqual(other.uniforms.streetLight.value.toArray(), [0, 0, 1, 1])
  paint.update(1, 3, true, 0.32)
  assert.equal(other.uniforms.streetLight.value.w, 0.32)
  paint.update(1, 3, false, 1)
  assert.equal(driver.uniforms.streetLight.value.w, 0)
  assert.equal(other.uniforms.skyOrigin.value.w, 0)
  assert.equal(rival.enamel.version, version)
  assert.equal(rival.enamel.customProgramCacheKey(), first)
  assert.equal(shaderFor(rival.enamel).fragmentShader, other.fragmentShader)
  paint.release()
})

test('glazing and lamp covers use one transparent pass apiece with angle-dependent transmission', () => {
  const car = createCar()
  const covers = car.root.getObjectByName('Lamp covers')
  assert.ok(covers instanceof Mesh && covers.material instanceof MeshStandardMaterial)
  assert.ok(covers.material.opacity < car.windows.opacity)
  for (const glass of [car.windows, covers.material]) {
    assert.ok(glass.transparent && !glass.depthWrite && glass.forceSinglePass)
    assert.equal(glass.metalness, 0)
    const { fragmentShader, uniforms } = shaderFor(glass)
    const finish = fragmentShader.slice(
      fragmentShader.indexOf('vec3 outgoingLight'),
      fragmentShader.indexOf('#include <opaque_fragment>'),
    )
    assert.match(finish, /dot\(geometryNormal, geometryViewDir\)/)
    assert.match(finish, /diffuseColor\.a = mix/)
    assert.match(finish, /outgoingLight \+= totalSpecular/)
    assert.equal(uniforms.wetBody.value, false)
    assert.match(fragmentShader, /normal=waterNormal\(bodyPoint,normal/)
  }
})

test('a wet close-up beads the outer lacquer and glass without compiling a second program', () => {
  const car = createCar()
  const rival = createCar(0x298aca, true)
  const coat = shaderFor(car.enamel)
  const glass = shaderFor(car.windows)
  const other = shaderFor(rival.enamel)
  const version = car.enamel.version
  assert.match(coat.fragmentShader, /clearcoatNormal=waterNormal\(bodyPoint,clearcoatNormal/)
  assert.equal(coat.uniforms.tBeads.value, null)
  assert.equal(coat.uniforms.wetBody, glass.uniforms.wetBody)
  car.weather(true)
  const texture = coat.uniforms.tBeads.value
  assert.equal(texture, glass.uniforms.tBeads.value)
  assert.ok(texture.generateMipmaps)
  assert.equal(glass.uniforms.wetBody.value, true)
  assert.equal(other.uniforms.wetBody.value, false)
  rival.weather(true)
  assert.equal(other.uniforms.tBeads.value, texture)
  const data = texture.image.data
  let covered = 0
  for (let i = 2; i < data.length; i += 4) if (data[i]) covered++
  assert.ok(covered > (0.06 * data.length) / 4 && covered < (0.25 * data.length) / 4)
  car.weather(false)
  assert.equal(coat.uniforms.wetBody.value, false)
  assert.equal(other.uniforms.wetBody.value, true)
  assert.equal(car.enamel.version, version)
  let releases = 0
  texture.addEventListener('dispose', () => releases++)
  releaseBeads()
  assert.equal(releases, 1)
  car.weather(true)
  assert.equal(coat.uniforms.tBeads.value, texture)
  assert.equal(texture.image.data, data)
})
