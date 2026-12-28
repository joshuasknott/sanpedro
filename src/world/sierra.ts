import * as THREE from 'three'

// The original index walks each ring before stepping out to the next.
// Test groups of adjacent arcs together but retain that order, including
// across the seam, for triangles sharing a depth value at long range.
export function trimSierra(mesh: THREE.Mesh, spokes: number) {
  // Each tile covers 18 angular steps on five adjacent strips.
  const sectors = 25,
    rows = 5
  const g = mesh.geometry
  const source = g.index!
  const positions = g.attributes.position.array
  const stride = (spokes * 6) / sectors
  const boxes: THREE.Box3[] = []
  const arcs: { tile: number; arc: typeof source.array }[] = []
  const point = new THREE.Vector3()
  for (let start = 0; start < source.count; start += stride) {
    const sector = (start / stride) % sectors
    const band = Math.floor(start / (spokes * 6 * rows))
    const tile = band * sectors + sector
    const box = (boxes[tile] ??= new THREE.Box3())
    const arc = source.array.subarray(start, start + stride)
    for (let j = 0; j < arc.length; j++) box.expandByPoint(point.fromArray(positions, 3 * arc[j]))
    arcs.push({ tile, arc })
  }
  for (const box of boxes) box.expandByScalar(0.1)

  // Scale the spare margin with radius so it covers a similar turn at every distance.
  const padded = boxes.map((box) => box.clone().expandByScalar(0.03 * box.getCenter(point).length()))

  function slot() {
    const index = source.clone().setUsage(THREE.DynamicDrawUsage)
    index.onUpload(() => index.clearUpdateRanges())
    return { index, visible: new Uint8Array(boxes.length), range: { start: 0, count: 0 }, camera: -1, required: 0 }
  }
  let active = slot()
  let spare: typeof active | undefined
  const matrix = new THREE.Matrix4()
  const view = new THREE.Frustum()
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    if (!mesh.frustumCulled || camera instanceof THREE.ArrayCamera) return
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld)
    view.setFromProjectionMatrix(matrix, camera.coordinateSystem, camera.reversedDepth)
    // Only test side planes. Far-depth precision varies at the outer rings.
    view.planes[4].constant = view.planes[5].constant = Infinity

    // Keep the mirror from invalidating the main view on every refresh.
    if (active.camera !== camera.id) {
      if (active.camera !== -1) {
        const previous = active
        active = spare ?? slot()
        spare = previous
      }
      active.camera = camera.id
    }
    const { index, visible, range } = active
    // Include a little spare coverage on each repack. Small camera
    // movements can reuse that index until another tile enters the
    // picture or a significant part of the view has disappeared.
    let missing = false
    let required = 0
    for (let i = 0; i < boxes.length; i++) {
      if (!view.intersectsBox(boxes[i])) continue
      required++
      if (!visible[i]) missing = true
    }
    if (missing || required < active.required - boxes.length / 16) {
      active.required = required
      for (let i = 0; i < boxes.length; i++) visible[i] = +view.intersectsBox(padded[i])
      range.count = 0
      for (let i = 0; i < arcs.length; i++) {
        const { tile, arc } = arcs[i]
        if (!visible[tile]) continue
        index.array.set(arc, range.count)
        range.count += arc.length
      }
      if (range.count) {
        index.updateRanges[0] = range
        index.needsUpdate = true
      }
    }
    g.setIndex(index)
    g.setDrawRange(0, range.count)
  }
  mesh.onAfterRender = () => {
    g.setIndex(source)
    g.setDrawRange(0, Infinity)
  }
}
