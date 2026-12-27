import * as THREE from 'three'

// WebGL can defer reflection on a linked program until its first real draw.
// That synchronizes the CPU and GPU in the middle of a moving frame. Compile
// the road users and the small set of materials encountered just after
// setting off while the loading screen still owns the canvas.
export function prepareRoad(
  renderer: THREE.WebGLRenderer,
  camera: THREE.Camera,
  scene: THREE.Scene,
  target: THREE.WebGLRenderTarget | null,
  roots: readonly THREE.Object3D[],
  shadowMap: THREE.RenderTarget | null,
  textures: Set<THREE.Texture>,
) {
  const batch = new THREE.Group()
  // compile() traverses descendants even when no instances are visible.
  // Reference the existing branches without changing parents or matrices.
  batch.children.push(...roots)
  let walker: THREE.InstancedMesh | undefined
  let car: THREE.Mesh | undefined
  batch.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (m.map?.image) textures.add(m.map)
      if (m.alphaMap?.image) textures.add(m.alphaMap)
    }
    if (!(o instanceof THREE.Mesh) || !o.castShadow) return
    if (o instanceof THREE.InstancedMesh) {
      if (o.customDepthMaterial) walker ??= o
    } else if (o.material.side === THREE.FrontSide && !o.customDepthMaterial) car ??= o
  })

  const previous = renderer.getRenderTarget()
  const fog = scene.fog
  try {
    renderer.setRenderTarget(target)
    renderer.compile(batch, camera, scene)
    // Shadow programs always use linear output. On the direct-to-screen
    // path the first frame already allocated the sun map, so reuse it.
    const depthTarget = target ?? (shadowMap instanceof THREE.WebGLRenderTarget ? shadowMap : null)
    if (renderer.shadowMap.enabled && depthTarget) {
      // ShadowMap renders with an empty (fog-free) scene and the main
      // light counts. The animated pose texture also drives the depth pass.
      const depth = new THREE.Group()
      if (walker) depth.add(new THREE.InstancedMesh(walker.geometry, walker.customDepthMaterial, 1))
      if (car) depth.add(new THREE.Mesh(car.geometry, new THREE.MeshDepthMaterial({ side: THREE.BackSide })))
      if (depth.children.length) {
        if (target !== depthTarget) renderer.setRenderTarget(depthTarget)
        scene.fog = null
        renderer.compile(depth, camera, scene)
      }
    }
  } finally {
    scene.fog = fog
    renderer.setRenderTarget(previous)
  }
  for (const texture of textures) renderer.initTexture(texture)
  // Three r188 reflects both uniforms and attributes on the first lookup.
  for (const program of renderer.info.programs ?? []) program.getUniforms()
}
