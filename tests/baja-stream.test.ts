import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { centroid } from '../src/math.ts'
import type { Assets } from '../src/world/assets.ts'
import { Batch } from '../src/world/batch.ts'
import { Buildings } from '../src/world/buildings.ts'
import { loadStreets } from './fixture.ts'

test('a surveyed villa shares its cell with balconies without combining their largest trim runs', (t) => {
  const x = -759,
    z = 891
  const streets = loadStreets()
  streets.data.buildings = streets.data.buildings.filter(([, , ...p]) => {
    const center = centroid(p)
    return Math.abs(center.x - x) < 33 && Math.abs(center.z - z) < 33
  })
  // Rendering iterates the original seed slots. Restrict both lists
  // to the same cold cell so no unrelated trim is prefetched here.
  streets.buildingSlots.splice(0, streets.buildingSlots.length, ...streets.data.buildings)
  // Only the material atlases need a canvas. Exercise the real generators,
  // prediction window, mesh packing and activation without a renderer.
  const context: object = new Proxy({}, { get: () => () => context })
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => ({ getContext: () => context }) },
  })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'document', previous)
    else Reflect.deleteProperty(globalThis, 'document')
  })

  const assets = { streets, textures: {} } as Assets
  const cold = new Buildings(assets)
  cold.update(x - 149, z, 0, 103)
  const expected = cold.root.children[1].children[0].children as THREE.Mesh[]
  assert.equal(expected.length, 2)
  const stream = new Buildings(assets)
  const trim = stream.root.children[1]
  const build = Batch.prototype.build
  const runs: number[] = []
  t.mock.method(Batch.prototype, 'build', function (this: Batch) {
    runs.push(this.count)
    return build.call(this)
  })
  // Entry is at 103 + half a 66 m cell diagonal. All work stays detached
  // until that crossing, even after the last predicted run has completed.
  for (let d = 180; d >= 150; d--) {
    const before = runs.length
    stream.update(x - d, z, 0, 103)
    assert.ok(runs.length - before <= 1)
    assert.equal(trim.children.length, 0)
  }
  assert.ok(runs.length > 1 && Math.max(...runs) < 2500, runs.join(', '))
  assert.equal(
    runs.reduce((a, b) => a + b, 0),
    expected[0].geometry.index!.count / 3,
  )
  stream.update(x - 149, z, 0, 103)
  assert.equal(trim.children.length, 1)
  const meshes = trim.children[0].children as THREE.Mesh[]
  assert.equal(meshes.length, expected.length)
  for (const [i, { geometry }] of meshes.entries()) {
    const original = expected[i].geometry
    assert.deepEqual(geometry.boundingSphere, original.boundingSphere)
    assert.deepEqual(geometry.index!.array, original.index!.array)
    for (const [key, attr] of Object.entries(original.attributes)) {
      assert.deepEqual(geometry.attributes[key].array, attr.array)
    }
  }
})
