import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { Batch, colorMaterial } from '../src/world/batch.ts'
import { Chunks } from '../src/world/chunks.ts'

function view(x: number) {
  const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 1, 80)
  camera.position.x = x
  camera.updateMatrixWorld()
  return new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  )
}

test('static blocks reject empty space independently for each camera and keep crossing faces', () => {
  const chunks = new Chunks(100, (group) => {
    const sides = new Batch()
    for (const x of [-30, 30]) sides.box(x, 0, -30, 2, 4, 2, 0xffffff)
    sides.addTo(group, colorMaterial(), true)
    const bridge = new Batch()
    bridge.quad([-30, -1, -30], [30, -1, -30], [30, 1, -30], [-30, 1, -30], 0xffffff)
    bridge.addTo(group, colorMaterial(), true)
    const moving = new Batch()
    moving.box(-30, 0, -30, 2, 4, 2, 0xffffff)
    moving.addTo(group, new THREE.MeshLambertMaterial({ displacementMap: new THREE.Texture() }))
  })
  chunks.add(0, 0, 1)
  chunks.update(0, 0, 100)
  const [sides, bridge, moving] = chunks.root.children[0].children
  const middle = view(0)
  assert.ok(middle.intersectsObject(sides))
  assert.ok(!sides.intersectsFrustum(middle))
  assert.ok(sides.intersectsFrustum(view(-30)))
  assert.ok(sides.intersectsFrustum(view(30)))
  assert.ok(bridge.intersectsFrustum(middle))
  assert.equal(moving.intersectsFrustum, THREE.Mesh.prototype.intersectsFrustum)
  chunks.root.position.x = 30
  chunks.root.updateMatrixWorld()
  assert.ok(sides.intersectsFrustum(middle))
})

test('chunk scans keep exact visibility on reversals, range changes, new cells and jumps', () => {
  const chunks = new Chunks<number>(10, (group, [x]) => {
    group.name = String(x)
  })
  const positions = Array.from({ length: 71 }, (_, i) => 355 - 10 * i)
  for (const x of positions) chunks.add(x, 5, x)
  function check(x: number, range: number) {
    chunks.update(x, 5, range)
    const actual = chunks.root.children.filter((g) => g.visible).map((g) => Number(g.name))
    const expected = positions.filter((center) => Math.abs(center - x) <= range + 7.071)
    assert.deepEqual(
      actual.sort((a, b) => b - a),
      expected,
    )
  }
  for (let x = -40; x <= 95; x++) check(x, 9)
  for (let x = 94; x >= -90; x--) check(x, 9)
  check(-90, 79)
  check(390, 79)
  positions.unshift(395)
  chunks.add(395, 5, 395)
  check(390, 79)
  for (let i = 0; i < 92; i++) check(390, 0)
  assert.equal(chunks.root.children.length, 1)
})
