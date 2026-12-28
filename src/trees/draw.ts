import * as THREE from 'three'
import { batchProjection } from '../world/shadowScissor.ts'

const point = new THREE.Vector3()
const delta = new THREE.Vector3()
const box = new THREE.Box3()
const matrix = new THREE.Matrix4()
const identity = new THREE.Matrix4()
const view = new THREE.Frustum()

// The near and middle tiers use the same growth displacement in the colour
// and depth shaders. Both extrema enclose every intermediate crown shape.
export function trimCrowns(mesh: THREE.InstancedMesh) {
  const { position, treeShape } = mesh.geometry.attributes
  let radius = 0,
    bottom = Infinity,
    top = -Infinity
  function include(v: THREE.Vector3) {
    radius = Math.max(radius, v.x * v.x + v.z * v.z)
    bottom = Math.min(bottom, v.y)
    top = Math.max(top, v.y)
  }
  for (let i = 0; i < position.count; i++) {
    delta.fromBufferAttribute(treeShape, i)
    include(point.fromBufferAttribute(position, i).add(delta))
    include(point.fromBufferAttribute(position, i).sub(delta))
  }
  radius = Math.sqrt(radius)

  function intersects(frustum: THREE.Frustum, index: number) {
    const a = mesh.instanceMatrix.array
    const i = index * 16
    // Layer.write uses yaw, positive height and depth no larger than width.
    // Wind moves tips by < 0.035 m in world space, even on tiny shrubs.
    const r = radius * Math.sqrt(a[i] * a[i] + a[i + 2] * a[i + 2]) + 0.1
    const x = a[i + 12],
      y = a[i + 13],
      z = a[i + 14],
      h = a[i + 5]
    box.min.set(x - r, y + bottom * h - 0.1, z - r)
    box.max.set(x + r, y + top * h + 0.1, z + r)
    return frustum.intersectsBox(box)
  }

  // Three shares one upload between the main view and its shadow passes.
  // Drop only trailing instances, preserving every slot and its colour.
  let count = 0
  function select(camera: THREE.Camera) {
    count = mesh.count
    if (camera instanceof THREE.ArrayCamera || !mesh.matrixWorld.equals(identity)) return
    matrix.multiplyMatrices(batchProjection(camera), camera.matrixWorldInverse)
    view.setFromProjectionMatrix(matrix, camera.coordinateSystem, camera.reversedDepth)
    while (mesh.count && !intersects(view, mesh.count - 1)) mesh.count--
  }
  mesh.onBeforeRender = (_renderer, _scene, camera) => select(camera)
  mesh.onBeforeShadow = (_renderer, _scene, _camera, light) => select(light)
  mesh.onAfterRender = mesh.onAfterShadow = () => {
    mesh.count = count
  }

  // This is only an ordering hint. Keep the other instances in the buffer
  // for mirrors, independent light passes and changes of direction.
  return (frustum: THREE.Frustum, swap: (i: number, j: number) => void) => {
    let lo = 0,
      hi = mesh.count - 1
    while (lo < hi) {
      while (lo < hi && intersects(frustum, lo)) lo++
      while (lo < hi && !intersects(frustum, hi)) hi--
      if (lo < hi) swap(lo++, hi--)
    }
  }
}
