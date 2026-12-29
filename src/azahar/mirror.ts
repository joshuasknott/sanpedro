import * as THREE from 'three'
import { level, local } from './site.ts'

// The reflecting ponds are above the drive. The two swimming pools share a
// waterline below the boards. Each eye can see only one side of the house.
const courtyard = new THREE.Box3(new THREE.Vector3(-13, 0.068, -7), new THREE.Vector3(-4, 0.068, 2))
const garden = new THREE.Box3(new THREE.Vector3(-28, -0.092, 14), new THREE.Vector3(-1, -0.092, 28))

export function poolView(eye: THREE.PerspectiveCamera, mirror: THREE.PerspectiveCamera, height: number) {
  // Reflect the forward and up vectors separately so portrait shots and
  // banked cameras keep the same horizon. Projection below corrects handedness.
  mirror.position.copy(eye.position)
  mirror.position.y = 2 * height - eye.position.y
  mirror.up.set(0, 1, 0).applyQuaternion(eye.quaternion)
  mirror.up.y *= -1
  const aim = new THREE.Vector3(0, 0, -1).applyQuaternion(eye.quaternion)
  aim.y *= -1
  mirror.lookAt(aim.add(mirror.position))
  mirror.updateMatrixWorld()
  mirror.near = eye.near
  mirror.far = eye.far
  const matrix = mirror.projectionMatrix.copy(eye.projectionMatrix)
  // Replace the near plane with the waterline (oblique clipping). Without
  // this the underneath of the drive and the timber island block the eye.
  const clip = new THREE.Plane(new THREE.Vector3(0, 1, 0), -height - 0.005).applyMatrix4(mirror.matrixWorldInverse)
  const p = new THREE.Vector4(clip.normal.x, clip.normal.y, clip.normal.z, clip.constant)
  const q = new THREE.Vector4(Math.sign(p.x), Math.sign(p.y), 1, 1).applyMatrix4(eye.projectionMatrixInverse)
  const d = p.dot(q)
  if (d <= 1e-5) return false
  p.multiplyScalar(2 / d)
  const m = matrix.elements
  m[2] = p.x
  m[6] = p.y
  m[10] = p.z + 1
  m[14] = p.w
  mirror.projectionMatrixInverse.copy(matrix).invert()
  return true
}

export function poolUniforms() {
  return {
    gardenImage: new THREE.Uniform<THREE.Texture | null>(null),
    gardenProjection: new THREE.Uniform(new THREE.Matrix4()),
    gardenGain: new THREE.Uniform(0),
  }
}

export class TerraceMirror {
  private readonly root: THREE.Group
  private readonly water: THREE.Mesh<THREE.BufferGeometry, THREE.Material>
  readonly uniforms: ReturnType<typeof poolUniforms>
  private readonly camera = new THREE.PerspectiveCamera()
  private readonly subset = new THREE.Scene()
  private readonly clear = new THREE.Color()
  private readonly clip = new THREE.Frustum()
  private readonly view = new THREE.Matrix4()
  private readonly last = new THREE.Matrix4()
  private readonly site = new THREE.Matrix4()
  private target?: THREE.WebGLRenderTarget
  private lastLight = -1
  private lastSky = new THREE.Color()
  private pond = 0

  constructor(
    root: THREE.Group,
    water: THREE.Mesh<THREE.BufferGeometry, THREE.Material>,
    y: number,
    uniforms: ReturnType<typeof poolUniforms>,
  ) {
    this.root = root
    this.water = water
    this.uniforms = uniforms
    this.site.makeTranslation(0, y, 0)
    // Read-only references, never reparent any mesh from the live world.
    // The renderer traverses only the house and its planting in this pass.
    this.subset.matrixWorldAutoUpdate = false
  }

  release() {
    this.target?.dispose()
    this.target = undefined
    this.uniforms.gardenImage.value = null
    this.uniforms.gardenGain.value = 0
    this.subset.children.length = 0
    this.pond = 0
  }

  // Decide before the sun pass whether the next frame will need shadows
  // outside the player's frustum. Keep the street's normal crop elsewhere.
  prepare(renderer: THREE.WebGLRenderer, eye: THREE.PerspectiveCamera, quality: number) {
    this.uniforms.gardenGain.value = 0
    if (quality < 3 || !this.root.visible) {
      if (this.target) this.release()
      return
    }
    if (renderer.xr?.isPresenting || this.water.material.userData.probeMix.value === 0) return
    const { x, y, z } = eye.position
    const h = y - level
    const p = local(x, z)
    if (h > 12 || h < 0.11 || p.x < -39 || p.x > 3 || p.z < -11 || p.z > 35) return
    const rear = p.z > 7
    const box = rear ? garden : courtyard
    if (!rear && (p.x < -23 || p.z > 1)) return
    eye.updateWorldMatrix(true, false)
    this.root.updateWorldMatrix(true, false)
    const view = this.view.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
    view.multiply(this.root.matrixWorld).multiply(this.site)
    if (!this.clip.setFromProjectionMatrix(view).intersectsBox(box)) return
    return box
  }

  render(
    renderer: THREE.WebGLRenderer,
    eye: THREE.PerspectiveCamera,
    sun: THREE.DirectionalLight,
    hemi: THREE.HemisphereLight,
    quality: number,
    box: THREE.Box3,
  ) {
    const shadows = renderer.shadowMap
    // After entering the terrace the previous map may still be cropped.
    if (shadows.enabled && sun.castShadow && (!sun.shadow.map || sun.shadow.map.scissorTest)) return
    const u = this.uniforms
    const h = eye.position.y - level
    // The live silhouette covers the house. Between the leaves the baked
    // panoramas supply the sky, clouds and the rest of the neighbourhood.
    const pond = box === garden ? 1 : -1
    const fade = (1 - THREE.MathUtils.smoothstep(h, 6, 12)) * THREE.MathUtils.smoothstep(h - box.min.y, 0.08, 0.23)
    if (fade === 0) return
    const size = quality >= 4 ? 896 : 512
    const light = sun.intensity + 0.23 * hemi.intensity
    if (
      this.target?.width === size &&
      this.pond === pond &&
      this.view.equals(this.last) &&
      this.lastLight === light &&
      this.lastSky.equals(hemi.color)
    ) {
      u.gardenGain.value = pond * fade
      return
    }
    const camera = this.camera
    if (!poolView(eye, camera, level + box.min.y)) return
    this.root.updateWorldMatrix(false, true)
    if (!this.target) {
      this.target = new THREE.WebGLRenderTarget(size, Math.round(size * 0.6), {
        type: renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType,
        generateMipmaps: false,
      })
      this.target.texture.name = 'Azahar · lámina de agua'
      u.gardenImage.value = this.target.texture
      this.subset.children.push(sun, hemi, this.root)
    } else if (this.target.width !== size) this.target.setSize(size, Math.round(size * 0.6))

    const previous = renderer.getRenderTarget(),
      face = renderer.getActiveCubeFace(),
      mip = renderer.getActiveMipmapLevel()
    const auto = shadows.autoUpdate,
      pending = shadows.needsUpdate
    const visible = this.water.visible,
      alpha = renderer.getClearAlpha()
    renderer.getClearColor(this.clear)
    this.pond = 0
    try {
      this.water.visible = false
      shadows.autoUpdate = shadows.needsUpdate = false
      renderer.setClearColor(0, 0)
      renderer.setRenderTarget(this.target)
      renderer.render(this.subset, camera)
      u.gardenProjection.value
        .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        .multiply(this.root.matrixWorld)
        .multiply(this.site)
      u.gardenGain.value = pond * fade
      this.pond = pond
      this.last.copy(this.view)
      this.lastLight = light
      this.lastSky.copy(hemi.color)
    } finally {
      renderer.setRenderTarget(previous, face, mip)
      renderer.setClearColor(this.clear, alpha)
      shadows.autoUpdate = auto
      shadows.needsUpdate = pending
      this.water.visible = visible
    }
  }
}
