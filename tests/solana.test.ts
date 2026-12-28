import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { Collision } from '../src/game/collision.ts'
import { coastalPaths } from '../src/game/paths/index.ts'
import { createSolana } from '../src/strand/solana.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const { root, solids, update } = createSolana({ streets })
const meshes = root.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh)

test('Solana fence follows both returns and closes the inland wicket, leaving the beach open', () => {
  const collision = new Collision(streets)
  collision.add(solids)
  const fence = [
    [-921.57, 1638.19],
    [-928.55, 1621.54],
    [-883.46, 1601.72],
    [-876.11, 1618.86],
  ]
  for (let i = 1; i < fence.length; i++) {
    const [x, z] = fence[i - 1],
      [a, b] = fence[i]
    for (let j = 0; j <= 500; j++) {
      const t = j / 500
      assert.ok(collision.test(x + t * (a - x), z + t * (b - z), 0.31, false))
    }
  }
  assert.ok(collision.test(-903, 1610.31, 0.31, false))
  // Either face of the closed gate and the worn gap between the stones.
  for (const [x, z] of [
    [-902.5, 1611.5],
    [-903.5, 1609.1],
    [-916.15, 1635.88],
  ]) {
    assert.equal(collision.test(x, z, 0.31, false), undefined)
  }
  assert.ok(solids.length < 220)
})

test('Solana stays on the surveyed ground and clears paths and roads', () => {
  // Use full segments here. The walking line has a long span with both
  // endpoints beyond the property, and one path runs parallel to the toe.
  const base = new THREE.Vector3(-902.4, 0, 1619.96)
  const paths = [...coastalPaths, ...streets.data.paths.map((p) => p.slice(1))]
  const nearby: THREE.Line3[] = []
  const foot = new THREE.Vector3()
  for (const line of paths) {
    for (let i = 2; i < line.length; i += 2) {
      const segment = new THREE.Line3(
        new THREE.Vector3(line[i - 2], 0, line[i - 1]),
        new THREE.Vector3(line[i], 0, line[i + 1]),
      )
      if (segment.closestPointToPoint(base, true, foot).distanceTo(base) < 40) nearby.push(segment)
    }
  }
  assert.ok(nearby.length)
  const point = new THREE.Vector3()
  const clear = (x: number, z: number) => {
    point.set(x, 0, z)
    assert.ok(point.distanceTo(base) < 28)
    for (const line of nearby) assert.ok(line.closestPointToPoint(point, true, foot).distanceTo(point) > 8)
  }
  for (const { x, z } of solids) clear(x, z)
  assert.ok(streets.nearest(base.x, base.z, true, true)!.edge > 40)
  for (const { geometry: g, material } of meshes) {
    for (const attr of Object.values(g.attributes)) assert.ok(attr.array.every(Number.isFinite))
    const p = g.attributes.position
    const net = material instanceof THREE.MeshLambertMaterial && material.alphaTest > 0
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i)
      clear(x, z)
      const h = p.getY(i) - streets.surface(x, z)
      assert.ok(h > -0.22 && h < 3.5)
      if (net) assert.ok(h > 0.04 && h < 1.55)
    }
  }
})

test('Solana wire and detail use short ranges and reject views facing away', () => {
  update(-903, 1610, 0, 265, false, 54)
  assert.ok(root.visible && meshes.every((m) => m.visible))
  assert.equal(meshes.length, 3)
  assert.ok(meshes.reduce((n, m) => n + m.geometry.index!.count / 3, 0) < 8000)
  const view = new THREE.PerspectiveCamera(55, 1, 0.1, 150)
  view.position.set(-894, 5, 1650)
  function visible(z: number) {
    view.lookAt(-894, 4, z)
    view.updateMatrixWorld()
    const f = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse),
    )
    return meshes.some((m) => m.intersectsFrustum(f))
  }
  assert.ok(visible(1600))
  assert.ok(!visible(1700))
  update(-903, 1710, 0, 265, false, 54)
  assert.ok(root.visible)
  assert.equal(meshes.filter((m) => m.visible).length, 1)
  update(-903, 1910, 0, 760, false, 176)
  assert.ok(!root.visible)
})
