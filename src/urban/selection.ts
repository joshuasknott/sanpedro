import * as THREE from 'three'

// The main render list and the sun share the same instance buffer. Three
// uploads it at the first accepted frustum test, before drawing shadows.
export function furnitureSelection(pools: THREE.InstancedMesh[]) {
  const eye = new THREE.Frustum()
  const light = new THREE.Frustum()
  const cameraClip = new THREE.Matrix4()
  const lightClip = new THREE.Matrix4()
  const clip = new THREE.Matrix4()
  const position = new THREE.Vector3()
  const target = new THREE.Vector3()
  const identity = new THREE.Matrix4()
  let shadow: THREE.Frustum | undefined
  let revision = 0

  function reset() {
    shadow = undefined
  }

  function select(camera?: THREE.Camera, sun?: THREE.DirectionalLight) {
    reset()
    if (
      !(camera instanceof THREE.PerspectiveCamera) ||
      camera instanceof THREE.ArrayCamera ||
      camera.reversedDepth ||
      camera.coordinateSystem !== THREE.WebGLCoordinateSystem ||
      !(sun instanceof THREE.DirectionalLight) ||
      !sun.castShadow
    )
      return
    const lens = sun.shadow.camera
    if (lens.parent || lens.reversedDepth || lens.coordinateSystem !== THREE.WebGLCoordinateSystem) return

    camera.updateWorldMatrix(true, false)
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (!cameraClip.equals(clip)) {
      cameraClip.copy(clip)
      eye.setFromProjectionMatrix(clip)
      revision++
    }
    // Use the entire snapped light camera, independent of the later scissor.
    // Do not advance the shadow camera or disturb the previous mirror map.
    sun.getWorldPosition(position)
    sun.target.getWorldPosition(target)
    clip
      .identity()
      .lookAt(position, target, lens.up)
      .setPosition(position)
      .invert()
      .premultiply(lens.projectionMatrix)
    if (!lightClip.equals(clip)) {
      lightClip.copy(clip)
      light.setFromProjectionMatrix(clip)
      for (const plane of light.planes) plane.constant += 1
      revision++
    }
    shadow = sun.shadow.getFrustum()
  }

  function mainView(frustum: THREE.Frustum | THREE.FrustumArray) {
    if (!shadow || !('planes' in frustum)) return false
    for (let i = 0; i < 6; i++) if (!eye.planes[i].equals(frustum.planes[i])) return false
    return true
  }

  for (const mesh of pools) {
    const buffer = mesh.instanceMatrix
    const rows: { matrix: THREE.Matrix4; bounds: THREE.Sphere }[] = []
    const slots: number[] = []
    let version = -1,
      applied = 0,
      total = 0
    mesh.intersectsFrustum = (frustum) => {
      // A mirror, another panorama face or a caller without select() gets
      // the original stream. Only reuse a selection for its own sun pass.
      if (frustum === shadow) return mesh.count > 0
      const next = mainView(frustum) && mesh.matrixWorld.equals(identity) ? revision : 0
      if (version !== buffer.version) {
        if (!next) return true
        // The streamer has replaced the neighbourhood. Capture its Float32
        // matrices and Three's original sort centre before trimming any row.
        if (!mesh.boundingSphere) mesh.computeBoundingSphere()
        total = mesh.count
        for (let i = 0; i < total; i++) {
          const row = (rows[i] ??= { matrix: new THREE.Matrix4(), bounds: new THREE.Sphere() })
          mesh.getMatrixAt(i, row.matrix)
          row.bounds.copy(mesh.geometry.boundingSphere!).applyMatrix4(row.matrix)
          row.bounds.radius += 0.1
          slots[i] = i
        }
        version = buffer.version
        applied = 0
      }
      if (next === applied) return mesh.count > 0
      let count = 0,
        changed = false
      for (let i = 0; i < total; i++) {
        const { matrix, bounds } = rows[i]
        if (next && !eye.intersectsSphere(bounds) && !(mesh.castShadow && light.intersectsSphere(bounds))) continue
        if (slots[count] !== i) {
          slots[count] = i
          mesh.setMatrixAt(count, matrix)
          changed = true
        }
        count++
      }
      // Only this prefix is guaranteed to reach the GPU on a stream refresh.
      slots.length = mesh.count = count
      if (changed) {
        buffer.clearUpdateRanges()
        buffer.addUpdateRange(0, count * 16)
        buffer.needsUpdate = true
        version = buffer.version
      }
      applied = next
      return count > 0
    }
  }
  return { reset, select }
}
