import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { SIZE, tiles } from '../src/trees/atlas.ts'
import { geometry } from '../src/trees/geometry.ts'

const [left, top, width, height] = tiles.bark

test('the four main limbs carry continuous bark through both bends', () => {
  for (const kind of ['pine', 'gum', 'carob', 'orange'] as const) {
    const g = geometry(kind, 0)
    assert.ok(g.getIndex()!.count / 3 <= 268)
    const { position, normal, treeShape, uv } = g.attributes
    let bends = 0
    for (let i = 0; i < position.count; i++) {
      if (uv.getX(i) * SIZE !== left || treeShape.getY(i) === 0) continue
      const y = (1 - uv.getY(i)) * SIZE
      if (y > top && y < top + height) bends++
      let j = i + 1
      while (j < position.count && uv.getX(j) * SIZE !== left + width) j++
      assert.ok(j < position.count, kind)
      for (const attr of [position, normal, treeShape]) {
        const a = new Vector3().fromBufferAttribute(attr, i)
        const b = new Vector3().fromBufferAttribute(attr, j)
        assert.ok(a.distanceTo(b) < 1e-6, kind)
      }
    }
    assert.equal(bends, 8, kind)
    g.dispose()
  }
})

test('upper pine sprays stay close to a branch tip in the Calle 7 walking view', () => {
  // Recorded 1440 × 810 camera and planting at the bend in Calle 7.
  const camera = new PerspectiveCamera(68, 16 / 9, 0.01, 500)
  camera.position.set(-1087.4, 23.601, 880.18)
  camera.rotation.set(-0.055, -1.98, 0, 'YXZ')
  camera.updateMatrixWorld()
  const base = new Vector3(-1072, 21.596, 885)
  const scale = new Vector3(0.823, 0.778, 0.823)
  const up = new Vector3(0, 1, 0)
  const growth = 2 * ((base.x * 0.317 + base.z * 0.741) % 1) - 1
  const g = geometry('pine', 0)
  const { position, treeShape, uv } = g.attributes
  const point = (i: number) =>
    new Vector3()
      .fromBufferAttribute(position, i)
      .addScaledVector(new Vector3().fromBufferAttribute(treeShape, i), growth)
  const project = (p: Vector3) => p.multiply(scale).applyAxisAngle(up, 2.64964).add(base).project(camera)
  const tips: Vector3[] = [],
    upper: Vector3[] = []
  for (let i = 0; i < position.count; i++) {
    if (!treeShape.getW(i)) {
      if (uv.getX(i) * SIZE === left + width / 2 && (1 - uv.getY(i)) * SIZE === top) tips.push(project(point(i)))
      continue
    }
    const center = project(
      point(i)
        .add(point(i + 1))
        .add(point(i + 2))
        .add(point(i + 3))
        .multiplyScalar(0.25),
    )
    if ((1 - center.y) * 405 < 150) upper.push(center)
    i += 3
  }
  assert.ok(upper.length >= 3)
  for (const p of upper) {
    assert.ok(tips.some((q) => Math.hypot(720 * (p.x - q.x), 405 * (p.y - q.y)) < 40))
  }
  g.dispose()
})
