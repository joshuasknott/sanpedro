import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, type InstancedBufferGeometry, type Mesh, type ShaderMaterial } from 'three'
import { createRain } from '../src/effects/rain.ts'
import { Streets } from '../src/world/town.ts'
import { town } from './fixture.ts'

type Layer = Mesh<InstancedBufferGeometry, ShaderMaterial>

test('rain scales in place and keeps its field when changing camera and lighting', () => {
  const camera = new PerspectiveCamera()
  const { root, update } = createRain(town([]))
  const [air, pavement] = root.children as Layer[]
  const seeds = air.geometry.attributes.seed
  const uniforms = air.material.uniforms
  let last = 0
  for (let quality = 0; quality <= 4; quality++) {
    update(camera, 4, 8, -11, false, quality, false)
    assert.ok(air.geometry.instanceCount > last && air.geometry.instanceCount <= seeds.count)
    last = air.geometry.instanceCount
    assert.equal(pavement.geometry.instanceCount, 0)
  }
  const drift = uniforms.drift.value.clone()
  const clearance = uniforms.clearance.value
  update(camera, 4, 0, 0, true, 0, true)
  assert.equal(air.geometry.attributes.seed, seeds)
  assert.deepEqual(uniforms.drift.value, drift)
  assert.ok(uniforms.clearance.value > clearance && uniforms.clearance.value >= 2)
  assert.equal(uniforms.night.value, true)
})

test('impacts follow sloped paving, freeze without resampling and replay after crossing the shore', () => {
  const fixture = town([])
  const streets = new Streets(fixture.data, fixture.terrain, new Int16Array())
  let samples = 0
  const height = (x: number, z: number) => 2 + 0.03 * x - 0.02 * (z - 2300)
  streets.index!.sample = (x, z, hit) => {
    samples++
    if (hit) hit.kind = x > 0 ? 1 : 9
    return height(x, z)
  }
  const camera = new PerspectiveCamera()
  camera.position.set(0, 4, 2300)
  const { root, update } = createRain(streets)
  const geo = (root.children[1] as Layer).geometry
  const { landing, slopeSize } = geo.attributes
  function frame(time: number) {
    update(camera, time, 0, 0, false, 4, false)
    return landing.array.slice(0, 4 * geo.instanceCount)
  }
  const initial = frame(3)
  assert.ok(geo.instanceCount > 0)
  for (let i = 0; i < geo.instanceCount; i++) {
    const x = landing.getX(i),
      z = landing.getZ(i)
    assert.ok(x > 0 && z < streets.shore(x))
    assert.ok(Math.abs(landing.getY(i) - height(x, z)) < 0.0001)
    assert.ok(Math.abs(slopeSize.getX(i) - 0.03) < 0.0001)
    assert.ok(Math.abs(slopeSize.getY(i) + 0.02) < 0.0001)
    assert.ok(landing.getW(i) >= 2.84 && landing.getW(i) <= 3.24)
  }
  const before = samples
  assert.deepEqual(frame(3), initial)
  assert.equal(samples, before)
  camera.position.z += 25
  assert.equal(frame(3).length, 0)
  camera.position.z -= 25
  assert.notDeepEqual(frame(4), initial)
  assert.deepEqual(frame(3), initial)
})
