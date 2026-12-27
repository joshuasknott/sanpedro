import * as THREE from 'three'

const matrix = new THREE.Matrix4()
const view = new THREE.Frustum()
const stride = 64 * 3

// From inside the garden even a completely off-screen wing can share a
// batch with a visible detail. Bound consecutive triangles in villa space,
// keeping the order of overlapping faces and the original GPU buffers.
export function trimVilla(mesh: THREE.Mesh | undefined) {
  if (!mesh) return
  const { geometry } = mesh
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

  // Derive the local frustum per view, including mirrors and reflection probes.
  // Only trim the ends of this draw. Shadow passes retain the full caster.
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    if (!mesh.frustumCulled || camera instanceof THREE.ArrayCamera) return
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld)
    view.setFromProjectionMatrix(matrix, camera.coordinateSystem, camera.reversedDepth)
    let first = 0,
      end = boxes.length
    while (first < end && !view.intersectsBox(boxes[first])) first++
    while (end > first && !view.intersectsBox(boxes[end - 1])) end--
    const start = Math.min(first * stride, index.count)
    geometry.setDrawRange(start, Math.min(end * stride, index.count) - start)
  }
  mesh.onAfterRender = () => geometry.setDrawRange(0, Infinity)
}
