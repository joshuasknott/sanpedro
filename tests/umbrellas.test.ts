import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Vector3, type InstancedMesh } from 'three'
import { blouse, figure, linen, rider, singlet, vest } from '../src/people/figures.ts'
import { createPeople } from '../src/people/index.ts'
import { arm, Cast, head, paint, umbrella } from '../src/people/mesh.ts'
import { animate } from '../src/people/pose.ts'
import type { Assets } from '../src/world/assets.ts'
import { town } from './fixture.ts'

test('rain batches only walkers, reuses their gear and restores the dry crowd', () => {
  const streets = town([])
  // A seaside walk, its jogging lane and a separate cycle path.
  streets.data.paths.push([2, -130, 2200, 130, 2200], [1, -130, 2209, 130, 2209])
  const { root, update } = createPeople({ streets } as Assets)
  const batches = root.children as InstancedMesh[]
  const snapshot = () =>
    batches.filter((m) => m.visible).map((m) => [m.name, m.instanceMatrix.array.slice(0, 16 * m.count)])
  const count = (meshes: InstancedMesh[]) => meshes.reduce((sum, m) => sum + m.count, 0)
  const frame = (wet?: boolean) => update(0, 2200, 3, 360, false, 95, wet)
  frame()
  const dry = snapshot()
  const initial = batches.length
  const population = count(batches)
  const athletes = batches.filter((m) => [singlet, vest, rider].some((s) => m.name.startsWith('Paseantes ' + s)))
  const active = count(athletes)
  assert.ok(active > 0)
  frame(true)
  const rain = batches.slice(initial)
  const carriers = rain.filter((m) => {
    const part = m.geometry.attributes.part
    for (let i = 0; i < part.count; i++) if (part.getX(i) === umbrella) return true
    return false
  })
  assert.ok(count(carriers) > 0 && count(carriers) < count(rain))
  assert.equal(count(batches), population)
  assert.equal(count(athletes), active)
  const wet = snapshot()
  frame(false)
  assert.deepEqual(snapshot(), dry)
  frame(true)
  assert.equal(batches.length, initial + rain.length)
  assert.deepEqual(snapshot(), wet)
})

test('a centred ribbed canopy stays gripped and clear of the face through a stride', () => {
  const cast = new Cast()
  const joints: Matrix4[] = []
  cast.joint = (id, matrix) => (joints[id] = matrix.clone())
  for (const style of [linen, blouse]) {
    for (const lod of [0, 1, 2]) {
      const { part, position } = figure(style, lod, 'umbrella').attributes
      const cloth: Vector3[] = []
      for (let i = 0; i < part.count; i++)
        if (part.getX(i) === umbrella && part.getY(i) === paint)
          cloth.push(new Vector3().fromBufferAttribute(position, i))
      const radius = Math.max(...cloth.map((p) => Math.hypot(p.x, p.z)))
      assert.ok(radius > 0.46 && radius < 0.56)
      assert.equal(cloth.filter((p) => Math.hypot(p.x, p.z) > radius - 0.001).length, 8)
      const crown = Math.max(...cloth.map((p) => p.y))
      for (let step = 0; step < 24; step++) {
        animate(cast, 'walk', style, 0.77, step * 0.06, step * 0.05, 0.12, 0.4, true)
        const shaft = joints[umbrella]
        const grip = new Vector3().setFromMatrixPosition(shaft)
        const palm = new Vector3(0, -0.319, -0.005).applyMatrix4(joints[arm + 3])
        assert.ok(grip.distanceTo(palm) < 0.001)
        const face = new Vector3(0, 0.07, 0).applyMatrix4(joints[head])
        const axis = new Vector3(0, 1, 0).transformDirection(shaft)
        assert.ok(face.clone().sub(grip).cross(axis).length() > 0.13)
        const top = new Vector3(0, crown, 0).applyMatrix4(shaft)
        assert.ok(top.y - face.y > 0.28 && Math.hypot(top.x - face.x, top.z - face.z) < 0.16)
      }
    }
  }
})
