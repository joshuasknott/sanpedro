import * as THREE from 'three'

/** Restrict depth writes, never the light projection or the set of casters. */
export class SunScissor {
  view?: THREE.Camera

  constructor(shadow: THREE.DirectionalLight['shadow']) {
    const clipToUV = new THREE.Matrix4()
    const corner = new THREE.Vector3()
    const update = shadow.updateMatrices.bind(shadow)
    // WebGLShadowMap in Three r188 passes the rendering camera here after
    // allocating/resizing the target, immediately before binding and clearing it.
    // If no camera is supplied (the narrower TS signature), draw the full map.
    shadow.updateMatrices = (light, camera?: THREE.Camera) => {
      update(light)
      const map = shadow.map
      if (!map) return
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
      let left = Infinity,
        right = -Infinity,
        bottom = Infinity,
        top = -Infinity
      for (let i = 0; i < 8; i++) {
        corner.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1).applyMatrix4(clipToUV)
        left = Math.min(left, corner.x)
        right = Math.max(right, corner.x)
        bottom = Math.min(bottom, corner.y)
        top = Math.max(top, corner.y)
      }

      // Include normal bias, the entire PCF disk, bilinear taps and rounding.
      const c = shadow.camera
      const scale = Math.max(width / (c.right - c.left), height / (c.top - c.bottom)) * c.zoom
      const pad = Math.ceil(Math.abs(shadow.normalBias) * scale + shadow.radius) + 4
      const x = Math.max(0, Math.floor(left * width) - pad)
      const y = Math.max(0, Math.floor(bottom * height) - pad)
      const w = Math.min(width, Math.ceil(right * width) + pad) - x
      const h = Math.min(height, Math.ceil(top * height) + pad) - y
      // Keep the fast full clear for invalid bounds or negligible savings.
      if (w > 0 && h > 0 && w * h < 0.9 * width * height) {
        map.scissor.set(x, y, w, h)
        map.scissorTest = true
      }
    }
  }
}
