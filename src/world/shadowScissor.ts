import * as THREE from 'three'

// The GPU still uses the full light projection. CPU culling and the
// per-batch draw ranges can skip casters outside the writable rectangle.
const crops = new WeakMap<THREE.Camera, THREE.Matrix4>()

export function batchProjection(camera: THREE.Camera) {
  return crops.get(camera) ?? camera.projectionMatrix
}

// Bound one coordinate of the projected frustum after clipping the other to
// the map. The extrema of this convex slice are vertices or intersections
// with the twelve frustum edges. Clipping one axis at a time also handles
// a view that encloses the map without an edge entering the map itself.
function receiverSpan(corners: THREE.Vector3[], axis: 'x' | 'y', margin: number, span: THREE.Vector2) {
  const cross = axis === 'x' ? 'y' : 'x'
  const low = -margin,
    high = 1 + margin
  let min = Infinity,
    max = -Infinity
  for (let i = 1; i < 8; i++) {
    // Toggling one sign bit connects adjacent clip-space corners.
    for (let bit = 1; bit < 8; bit *= 2) {
      if (!(i & bit)) continue
      let a = corners[i],
        b = corners[i ^ bit]
      if (a[cross] > b[cross]) {
        const swap = a
        a = b
        b = swap
      }
      if (a[cross] > high || b[cross] < low) continue
      const extent = b[cross] - a[cross]
      const start = a[cross] < low ? THREE.MathUtils.lerp(a[axis], b[axis], (low - a[cross]) / extent) : a[axis]
      const end = b[cross] > high ? THREE.MathUtils.lerp(a[axis], b[axis], (high - a[cross]) / extent) : b[axis]
      min = Math.min(min, start, end)
      max = Math.max(max, start, end)
    }
  }
  span.set(min, max)
}

export class SunScissor {
  view?: THREE.Camera

  constructor(shadow: THREE.DirectionalLight['shadow']) {
    const clipToUV = new THREE.Matrix4()
    const crop = new THREE.Matrix4()
    const worldToCrop = new THREE.Matrix4()
    const corners = Array.from({ length: 8 }, () => new THREE.Vector3())
    const horizontal = new THREE.Vector2(),
      vertical = new THREE.Vector2()
    const update = shadow.updateMatrices.bind(shadow)
    // WebGLShadowMap in Three r188 passes the rendering camera here after
    // allocating/resizing the target, immediately before binding and clearing it.
    // If no camera is supplied (the narrower TS signature), draw the full map.
    shadow.updateMatrices = (light, camera?: THREE.Camera) => {
      update(light)
      crops.set(shadow.camera, shadow.camera.projectionMatrix)
      const map = shadow.map
      if (!map) return
      // Three r188 samples the PCF depth texture directly. Its unused
      // colour attachment still has to be renderable, but one channel
      // suffices. Leave VSM and targets with a custom format untouched.
      if (
        map.depthTexture?.compareFunction != null &&
        map.texture.format === THREE.RGBAFormat &&
        map.texture.type === THREE.UnsignedByteType &&
        map.texture.internalFormat === null
      )
        map.texture.format = THREE.RedFormat
      const { width, height } = map
      map.scissorTest = false
      map.scissor.set(0, 0, width, height)
      if (
        camera !== this.view ||
        !(camera instanceof THREE.PerspectiveCamera) ||
        camera instanceof THREE.ArrayCamera ||
        camera.reversedDepth ||
        camera.coordinateSystem !== THREE.WebGLCoordinateSystem ||
        map.depthTexture?.compareFunction == null
      )
        return

      // The directional projection is affine. The eight corners bound every
      // receiver in the view, including shadows from behind the camera.
      clipToUV
        .copy(camera.matrixWorldInverse)
        .invert()
        .multiply(camera.projectionMatrixInverse)
        .premultiply(shadow.matrix)
      for (let i = 0; i < 8; i++) {
        corners[i].set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1).applyMatrix4(clipToUV)
      }

      // Include normal bias, the entire PCF disk, bilinear taps and rounding.
      const c = shadow.camera
      const scale = Math.max(width / (c.right - c.left), height / (c.top - c.bottom)) * c.zoom
      const pad = Math.ceil(Math.abs(shadow.normalBias) * scale + shadow.radius) + 4
      receiverSpan(corners, 'x', pad / height, horizontal)
      receiverSpan(corners, 'y', pad / width, vertical)
      const { x: left, y: right } = horizontal
      const { x: bottom, y: top } = vertical
      const x = Math.max(0, Math.floor(left * width) - pad)
      const y = Math.max(0, Math.floor(bottom * height) - pad)
      const w = Math.min(width, Math.ceil(right * width) + pad) - x
      const h = Math.min(height, Math.ceil(top * height) + pad) - y
      // Keep the fast full clear for invalid bounds or negligible savings.
      if (w > 0 && h > 0 && w * h < 0.9 * width * height) {
        map.scissor.set(x, y, w, h)
        map.scissorTest = true

        // Transform the scissor to a culling frustum in light space. Allow
        // half a metre outside the edge for wind and conservative bounds.
        // Keep the full depth range, including casters behind the viewer.
        const guard = Math.ceil(scale * 0.5)
        const cw = w + 2 * guard,
          ch = h + 2 * guard
        crop.makeScale(width / cw, height / ch, 1)
        crop.setPosition((width - 2 * x - w) / cw, (height - 2 * y - h) / ch, 0)
        crop.multiply(c.projectionMatrix)
        crops.set(c, crop)
        worldToCrop.multiplyMatrices(crop, c.matrixWorldInverse)
        shadow.getFrustum().setFromProjectionMatrix(worldToCrop, c.coordinateSystem, c.reversedDepth)
      }
    }
  }
}
