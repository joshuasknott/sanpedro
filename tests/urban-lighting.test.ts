import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createUrban } from '../src/urban/index.ts'
import type { Site } from '../src/urban/layout.ts'
import { bakeStreetLights, PassingLights, streetUniforms } from '../src/urban/night.ts'
import type { District } from '../src/view/scene.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

test('moving highlights follow the lamp arms and fade when a fifth bulb exchanges places', () => {
  const streets = loadStreets()
  const sites = [0, 1, 2, 3, 4].map(
    (i) => ({ kind: i === 0 ? 'villa' : 'trunk', x: i * 4, y: 2, z: -0.25, ux: 0.6, uz: 0.8 }) as Site,
  )
  bakeStreetLights(streets, sites, () => [[2, 5, 1]])
  const lights = new PassingLights()
  lights.update(streets, 0, 1.95, 1)
  const [first, second] = lights.value
  assert.ok(first.w < 0 && second.w > 0)
  assert.ok(Math.abs(first.x - 0.4) < 1e-6 && Math.abs(first.z - 1.95) < 1e-6 && first.y === 7)
  const full = first.w
  lights.update(streets, 0, 1.95, 0.32)
  assert.ok(Math.abs(first.w - 0.32 * full) < 1e-8)
  for (const dx of [-0.001, 0, 0.001]) {
    lights.update(streets, 8.4 + dx, 1.95, 1)
    assert.ok(Math.abs(lights.value[3].w) < 0.0001)
    assert.ok(lights.value.slice(0, 3).every((p) => p.w > 0))
  }
  lights.update(streets, 52, 0, 1)
  assert.ok(lights.value.every((p) => p.w === 0))
  lights.update(streets, 0, 1.95, 1)
  assert.ok(lights.value[0].w < 0)
  lights.update(streets, 0, 1.95, 0)
  assert.ok(lights.value.every((p) => p.w === 0))
  streetUniforms(streets).tStreet.value?.dispose()
})

for (const startLit of [false, true]) {
  test(`streetlight texture survives stationary switches and context loss from a ${startLit ? 'lit' : 'day'} start`, (t) => {
    const context = new Proxy({}, { get: () => () => ({ addColorStop() {} }) })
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
    // Ground and facade shaders can capture the uniform before the urban bake.
    const { tStreet } = streetUniforms(streets)
    const district: District = createUrban({ streets } as Assets)
    const texture = tStreet.value!
    const pixels = texture.image.data
    const halos = district.root.children.find((o) => o instanceof THREE.Points)!
    const villa = district.root.getObjectByName('villa · cerca') as THREE.InstancedMesh
    const pole = district.root.getObjectByName('trunk · cerca') as THREE.InstancedMesh
    let disposed = 0
    texture.addEventListener('dispose', () => disposed++)
    function check(lit: boolean, wet: boolean, releases: number) {
      district.update(-1425, 960, 1, 594, lit, 135, wet)
      assert.ok(tStreet.value === (lit ? texture : null))
      assert.equal(disposed, releases)
      assert.equal(halos.visible, lit)
      assert.equal((villa.material as THREE.MeshLambertMaterial).emissiveIntensity, lit ? 2.85 : 0)
      assert.equal((pole.material as THREE.MeshLambertMaterial).emissiveIntensity, lit ? 2.35 : 0)
      assert.ok(texture.image.data === pixels)
    }

    check(startLit, false, 0)
    const version = villa.instanceMatrix.version
    check(true, false, 0)
    check(true, true, 0)
    check(false, true, 1)
    check(false, false, 1)
    // WorldView.releaseGraphics disposes the permanent halo geometry even by day.
    halos.geometry.dispose()
    check(true, true, 1)
    halos.geometry.dispose()
    assert.equal(disposed, 2)
    check(true, false, 2)
    check(false, false, 3)
    assert.equal(villa.instanceMatrix.version, version)
  })
}
