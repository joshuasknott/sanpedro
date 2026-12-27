import * as THREE from 'three'
import { Batch } from '../car/geometry.ts'
import type { Surface } from '../car/geometry.ts'

// All panes share one rectilinear view. Keep the full sky sphere in the
// depth range, including when the driver is on a slope.
const aspect = 512 / 144
const halfWidth = 1.28
const halfHeight = halfWidth / aspect

/** Bake a separate field of view into each insert of the batched glass. */
export function addPane(glass: Batch, uv: number[], surface: Surface, side: number) {
  const [cx, cy, cz] = surface(0, 0)
  const [lx, , lz] = surface(0.5, 1),
    [rx, , rz] = surface(0, 1)
  // Work in the driver's image plane so angled housings don't shear the horizon.
  const scale = (side ? 0.42 : 0.64) / Math.max(Math.abs(lx / lz - cx / cz), Math.abs(rx / rz - cx / cz))
  const yaw = THREE.MathUtils.degToRad(25 * side)
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  // Batch evaluates tint exactly once per emitted vertex (including the centre fan).
  glass.grid(
    40,
    5,
    surface,
    [0, 0, 1],
    (u, v) => {
      const [x, y, z] = surface(u, v)
      const dx = (cx / cz - x / z) * scale
      const dy = (cy / cz - y / z) * scale - 0.04
      // Turn the door views outwards, then reproject into the common camera.
      // Its right vector is car-left. Reverse U once to restore car-left on screen.
      const depth = c - s * dx
      uv.push(0.5 - (s + c * dx) / (2 * halfWidth * depth), 0.5 + dy / (2 * halfHeight * depth))
      return 0x92a4a8
    },
    true,
  )
}

export function createMirrors(cockpit: THREE.Group, glass: THREE.Mesh<THREE.BufferGeometry, THREE.Material>) {
  const probe = glass.material
  const camera = new THREE.PerspectiveCamera(
    2 * THREE.MathUtils.radToDeg(Math.atan(halfHeight)),
    aspect,
    0.18,
    24500,
  )
  const reverse = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)
  let target: THREE.WebGLRenderTarget | undefined
  let live: THREE.MeshBasicMaterial | undefined
  let next = 0,
    rendering = false
  let environment: THREE.Scene['environment'] = null

  function dispose() {
    glass.material = probe
    live?.dispose()
    target?.dispose()
    target = live = undefined
    environment = null
    next = 0
  }

  /** Call before the main view, after world streaming and lighting updates. */
  function render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    car: THREE.Object3D,
    guide: THREE.Object3D,
    level: number,
    seconds: number,
    relocated = false,
  ) {
    if (rendering) return
    if (level < 2) {
      if (target) dispose()
      return
    }
    const eye = cockpit.parent
    // The nearest glass edge projects at x/depth ~0.48. Allow for seat motion.
    if (
      !cockpit.visible ||
      (eye instanceof THREE.PerspectiveCamera && eye.projectionMatrix.elements[0] * 0.4 > 1)
    ) {
      next = 0
      return
    }
    const ultra = level >= 4
    const width = ultra ? 768 : 512
    const interval = 1 / (ultra ? 28 : 14)
    const shadows = renderer.shadowMap
    // A quality switch can discard the map, and the last exterior frame
    // can leave it partial. Use the probe until a full main pass runs.
    if (
      shadows.enabled &&
      scene.children.some(
        (o) => o instanceof THREE.DirectionalLight && o.castShadow && (!o.shadow.map || o.shadow.map.scissorTest),
      )
    ) {
      glass.material = probe
      next = 0
      return
    }
    if (!relocated && environment === scene.environment && target?.width === width && seconds < next) return
    if (!target) {
      // Three renders linear light to a normal offscreen target. Tone mapping
      // and exposure happen once, in Lens or the direct-to-screen main pass.
      target = new THREE.WebGLRenderTarget(width, width / aspect, {
        type: renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType,
        depthBuffer: true,
        generateMipmaps: false,
      })
      target.texture.name = 'Riviera · rear view'
      live = new THREE.MeshBasicMaterial({ map: target.texture, color: 0xe7f0f4, fog: false })
    } else if (target.width !== width) {
      target.setSize(width, width / aspect)
    }

    // Follow road pitch and roll independently of head turns or camera shake.
    car.getWorldQuaternion(camera.quaternion)
    camera.position.set(0, 1.32, -0.32).applyMatrix4(car.matrixWorld)
    camera.quaternion.multiply(reverse)

    const previous = renderer.getRenderTarget()
    const face = renderer.getActiveCubeFace(),
      mip = renderer.getActiveMipmapLevel()
    const auto = shadows.autoUpdate,
      pending = shadows.needsUpdate
    const showCar = car.visible,
      showGuide = guide.visible
    rendering = true
    try {
      cockpit.visible = car.visible = guide.visible = false
      shadows.autoUpdate = shadows.needsUpdate = false
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      glass.material = live!
      environment = scene.environment
      // Carry fractional frames forward at 30/60/120 Hz without catch-up bursts.
      next = (seconds >= next && seconds - next < interval ? next : seconds) + interval
    } finally {
      cockpit.visible = true
      car.visible = showCar
      guide.visible = showGuide
      shadows.autoUpdate = auto
      shadows.needsUpdate = pending
      rendering = false
      renderer.setRenderTarget(previous, face, mip)
    }
  }

  return { render, dispose }
}
