import * as THREE from 'three'

const matrix = new THREE.Matrix4()
const view = new THREE.Frustum()
const stride = 64 * 3

// From inside the garden even a completely off-screen wing can share a
// batch with a visible detail. Bound consecutive triangles in villa space,
// keeping the order of overlapping faces and the original GPU buffers.
export function trimVilla(mesh: THREE.Mesh | undefined) {
  if (!mesh) return
  const { geometry, material } = mesh
  // Fill depth with nearby solid walls first. Much of the terrain, tree
  // canopy and neighbouring houses sits behind them at walking height.
  if (material instanceof THREE.MeshLambertMaterial && !material.transparent && !material.alphaTest)
    mesh.renderOrder = -6
  const index = geometry.index!
  const positions = geometry.attributes.position.array
  const boxes: THREE.Box3[] = []
  const vertex = new THREE.Vector3()
  for (let start = 0; start < index.count; start += stride) {
    const box = new THREE.Box3()
    const end = Math.min(start + stride, index.count)
    for (let i = start; i < end; i++) {
      box.expandByPoint(vertex.fromArray(positions, 3 * index.array[i]))
    }
    boxes.push(box.expandByScalar(0.05))
  }

  // A facade behind the player can still shadow the foreground. Derive
  // a fresh local frustum for the sun, headlamps, mirrors and each eye.
  const select = (camera: THREE.Camera) => {
    if (!mesh.frustumCulled || camera instanceof THREE.ArrayCamera) {
      geometry.setDrawRange(0, Infinity)
      return
    }
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld)
    view.setFromProjectionMatrix(matrix, camera.coordinateSystem, camera.reversedDepth)
    let first = 0,
      end = boxes.length
    while (first < end && !view.intersectsBox(boxes[first])) first++
    while (end > first && !view.intersectsBox(boxes[end - 1])) end--
    const start = Math.min(first * stride, index.count)
    geometry.setDrawRange(start, Math.min(end * stride, index.count) - start)
  }
  mesh.onBeforeRender = (_renderer, _scene, camera) => select(camera)
  mesh.onBeforeShadow = (_renderer, _scene, _camera, shadowCamera) => select(shadowCamera)
  mesh.onAfterRender = mesh.onAfterShadow = () => geometry.setDrawRange(0, Infinity)
}
