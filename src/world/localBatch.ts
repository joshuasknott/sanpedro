import * as THREE from 'three'
import { batchProjection } from './shadowScissor.ts'

const matrix = new THREE.Matrix4()
const view = new THREE.Frustum()
const stride = 64 * 3

// On a large courtyard batch the first and last blocks can both be in view
// with most of the garden behind the eye. Keep a second index for colour
// passes so shadows always have the full original to select from.
function compactDraw(geometry: THREE.BufferGeometry, boxes: THREE.Box3[]) {
  const index = geometry.index!
  const blocks = boxes.map((_, i) => index.array.subarray(i * stride, (i + 1) * stride))
  const visible = new Uint8Array(boxes.length)
  const compact = index.clone().setUsage(THREE.DynamicDrawUsage)
  let count = 0
  return () => {
    let changed = false
    for (let i = 0; i < boxes.length; i++) {
      const keep = +view.intersectsBox(boxes[i])
      if (visible[i] === keep) continue
      visible[i] = keep
      changed = true
    }
    if (changed) {
      count = 0
      for (let i = 0; i < blocks.length; i++) {
        if (!visible[i]) continue
        compact.array.set(blocks[i], count)
        count += blocks[i].length
      }
      if (count) {
        compact.clearUpdateRanges()
        compact.addUpdateRange(0, count)
        compact.needsUpdate = true
      }
    }
    geometry.setIndex(compact)
    geometry.setDrawRange(0, count)
  }
}

// Static, indexed batches under a transformed parent can span several wings.
// Normally trim only the ends of the draw. The largest garden meshes also
// skip interior gaps without splitting the draw or reordering faces.
export function trimLocalBatch(mesh: THREE.Mesh, options?: { compact: boolean }) {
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

  const compact = options?.compact ? compactDraw(geometry, boxes) : undefined
  // A facade behind the player can still shadow the foreground. Derive
  // a fresh local frustum for the sun, headlamps, mirrors and each eye.
  const select = (camera: THREE.Camera, colour = false) => {
    if (!mesh.frustumCulled || camera instanceof THREE.ArrayCamera) {
      geometry.setDrawRange(0, Infinity)
      return
    }
    matrix.multiplyMatrices(batchProjection(camera), camera.matrixWorldInverse).multiply(mesh.matrixWorld)
    view.setFromProjectionMatrix(matrix, camera.coordinateSystem, camera.reversedDepth)
    if (colour && compact) return compact()
    let first = 0,
      end = boxes.length
    while (first < end && !view.intersectsBox(boxes[first])) first++
    while (end > first && !view.intersectsBox(boxes[end - 1])) end--
    const start = Math.min(first * stride, index.count)
    geometry.setDrawRange(start, Math.min(end * stride, index.count) - start)
  }
  mesh.onBeforeRender = (_renderer, _scene, camera) => select(camera, true)
  mesh.onBeforeShadow = (_renderer, _scene, _camera, shadowCamera) => select(shadowCamera)
  mesh.onAfterRender = mesh.onAfterShadow = () => {
    if (compact) geometry.setIndex(index)
    geometry.setDrawRange(0, Infinity)
  }
}
