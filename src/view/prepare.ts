import * as THREE from 'three'

// Limit the measured first-frame PCF variants to desktop High/Ultra.
// The headlight projector changes the light counts in every program key.
function warmInstances(renderer: THREE.WebGLRenderer, scene: THREE.Scene, shadowMap: THREE.RenderTarget | null) {
  if (
    renderer.shadowMap.type !== THREE.PCFShadowMap ||
    !shadowMap ||
    shadowMap.width < 2048 ||
    globalThis.matchMedia?.('(pointer:coarse)').matches
  )
    return false
  let headlamps = false
  scene.traverseVisible((o) => {
    if (o instanceof THREE.SpotLight) headlamps = true
  })
  return !headlamps
}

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
  resources: Set<THREE.Texture | THREE.MeshDepthMaterial>,
) {
  const batch = new THREE.Group()
  // compile() traverses descendants even when no instances are visible.
  // Reference the existing branches without changing parents or matrices.
  batch.children.push(...roots)
  let walker: THREE.InstancedMesh | undefined
  let car: THREE.Mesh | undefined
  let uvMap: THREE.Texture | undefined
  batch.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (m.map?.image) {
        resources.add(m.map)
        if (m.map.channel === 0) uvMap ??= m.map
      }
      if (m.alphaMap?.image) resources.add(m.alphaMap)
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
      if (car) {
        // r188 carries the source map through to the depth program even
        // for opaque walls. One UV0 map covers every tiled roof. A compile
        // reads the mesh flags only and does not draw the borrowed geometry.
        const instances = warmInstances(renderer, scene, shadowMap)
        for (const params of [
          { side: THREE.BackSide },
          { side: THREE.DoubleSide },
          ...(uvMap ? [{ side: THREE.DoubleSide, map: uvMap }] : []),
        ] as const) {
          const material = new THREE.MeshDepthMaterial(params)
          resources.add(material)
          depth.add(new THREE.Mesh(car.geometry, material))
          if (instances) {
            // Tyres, street fixtures and glass reuse the three stock depth
            // materials. Painted traffic also sets the instanceColor bit.
            depth.add(new THREE.InstancedMesh(car.geometry, material, 1))
            if (material.side === THREE.DoubleSide && !material.map) {
              const paint = new THREE.InstancedMesh(car.geometry, material, 1)
              paint.setColorAt(0, new THREE.Color())
              depth.add(paint)
            }
          }
        }
      }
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
  for (const resource of resources) if (resource instanceof THREE.Texture) renderer.initTexture(resource)
  // Three r188 reflects both uniforms and attributes on the first lookup.
  for (const program of renderer.info.programs ?? []) program.getUniforms()
}
