import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { species } from '../src/trees/crowns.ts'
import { trimCrowns } from '../src/trees/draw.ts'
import { addFlex, geometry } from '../src/trees/geometry.ts'

const renderer = {} as THREE.WebGLRenderer
const scene = new THREE.Scene()
const group = new THREE.Group()
const main = new THREE.PerspectiveCamera(68, 16 / 9, 0.075, 24500)

function draw(mesh: THREE.InstancedMesh, camera: THREE.Camera, shadow = false) {
  camera.updateMatrixWorld()
  const { geometry, material, count } = mesh
  assert.ok(material instanceof THREE.Material)
  if (shadow) mesh.onBeforeShadow(renderer, scene, main, camera, geometry, material, group)
  else mesh.onBeforeRender(renderer, scene, camera, geometry, material, group)
  const submitted = mesh.count
  if (shadow) mesh.onAfterShadow(renderer, scene, main, camera, geometry, material, group)
  else mesh.onAfterRender(renderer, scene, camera, geometry, material, group)
  assert.equal(mesh.count, count)
  return submitted
}

test('all omitted trees clear one plane even at the extremes of growth and wind', () => {
  const mirror = new THREE.PerspectiveCamera(40, 512 / 144, 0.18, 24500)
  mirror.rotation.y = Math.PI
  const sun = new THREE.OrthographicCamera(-43, 43, 43, -43, 1, 250)
  sun.position.set(-65, 90, 49)
  sun.lookAt(0, 0, 0)
  const beam = new THREE.PerspectiveCamera(74, 1, 0.48, 76)
  beam.position.set(0, 0.635, -2.16)
  beam.lookAt(0, -0.69, -15.2)
  const matrix = new THREE.Matrix4(),
    p = new THREE.Vector3(),
    delta = new THREE.Vector3()
  for (const kind of species) {
    for (const level of [0, 1] as const) {
      const g = geometry(kind, level)
      if (!level) addFlex(g, kind)
      const mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial(), 4)
      trimCrowns(mesh)
      for (const [i, z] of [-21, 24, 72, 157].entries()) {
        const width = 0.45 + 0.32 * i
        matrix
          .makeRotationY(0.68 * i)
          .scale(p.set(width, 1.8 - i * 0.4, width))
          .setPosition(0, -1, z)
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, new THREE.Color(0.3 * i, 1, 0))
      }
      const matrices = mesh.instanceMatrix.array.slice()
      const colors = mesh.instanceColor!.array.slice()
      for (const camera of [mirror, sun, beam, main]) {
        const submitted = draw(mesh, camera, camera === sun || camera === beam)
        if (camera === mirror) assert.equal(submitted, 4)
        else if (camera === sun) assert.ok(submitted >= 2 && submitted < 4)
        else assert.equal(submitted, 1)
        const view = new THREE.Frustum().setFromProjectionMatrix(
          new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
        )
        const { position, treeShape } = g.attributes
        for (let i = submitted; i < mesh.count; i++) {
          mesh.getMatrixAt(i, matrix)
          // Check every vertex directly, allowing 4 cm of movement in any direction.
          const outside = view.planes.some((plane) => {
            for (let j = 0; j < position.count; j++) {
              delta.fromBufferAttribute(treeShape, j)
              for (const sign of [-1, 1]) {
                p.fromBufferAttribute(position, j).addScaledVector(delta, sign).applyMatrix4(matrix)
                if (plane.distanceToPoint(p) >= -0.04) return false
              }
            }
            return true
          })
          assert.ok(outside, kind + ' ' + level)
        }
      }
      assert.deepEqual(mesh.instanceMatrix.array, matrices)
      assert.deepEqual(mesh.instanceColor!.array, colors)
      assert.equal(mesh.instanceMatrix.version, 0)
      assert.equal(mesh.instanceColor!.version, 0)
    }
  }
})

test('a gust at the edge of a shadow remains visible after slots move or disappear', () => {
  const g = geometry('pine', 0)
  addFlex(g, 'pine')
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial(), 2)
  trimCrowns(mesh)
  const light = new THREE.OrthographicCamera(-2, 2, 2, -2, 1, 50)
  const { position, treeShape } = g.attributes
  let top = -Infinity
  for (let i = 0; i < position.count; i++) top = Math.max(top, position.getY(i) + Math.abs(treeShape.getY(i)))
  const pose = new THREE.Matrix4().makeScale(0.5, 0.3, 0.5)
  mesh.setMatrixAt(0, pose.setPosition(0, -20, -10))
  mesh.setMatrixAt(1, pose.setPosition(0, -2 - 0.3 * top - 0.002, -10))
  assert.equal(draw(mesh, light, true), 2)
  mesh.count = 1
  assert.equal(draw(mesh, light, true), 0)
  mesh.setMatrixAt(0, pose.setPosition(0, 0, -10))
  assert.equal(draw(mesh, light, true), 1)
  mesh.setMatrixAt(0, pose.setPosition(-100, 0, -10))
  mesh.position.x = 100
  mesh.updateMatrixWorld()
  assert.equal(draw(mesh, light, true), 1)
})
