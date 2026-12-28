import * as THREE from 'three'
import type { Site } from '../heritage/site.ts'
import type { V } from '../world/batch.ts'
import { island } from './basins.ts'
import { emitBulb, emitSpill } from './shade.ts'

type Light = [x: number, z: number, aimX: number, aimZ: number]

// Small hooded fittings among the plants. The last two numbers aim the
// light towards the nearest trunk or across the lower leaves. The exterior
// photographs establish the clusters, not exact positions or photometry.
export const lights: Light[] = [
  [-38.87, 0.58, -0.5, -0.06],
  [-37.81, 6.01, 0.29, 0.5],
  [-39.13, 14.02, -0.68, 0.32],
  [-38.09, 19.75, -0.72, -0.36],
  [-38.46, 26.11, -0.62, -0.2],
  [-33.05, 24.33, -0.12, 0.76],
  [-27.6, 28.02, -0.14, 0.57],
  [-18.54, 28.64, 0.43, 0.47],
  [-7.71, 26.75, 0.68, 0.03],
  [1.25, 25.64, 0.22, 0.78],
  [1.93, 18.64, 0.5, 0.19],
  [1.86, 11.78, 0.45, -0.53],
  [2.1, 4.93, 0.42, 0.35],
  [-2.13, -8.04, -0.32, -0.43],
  [-4.73, -8.63, 0.04, -0.72],
  [-10.16, -9.23, -0.88, -0.32],
  [-14.58, -9.57, -0.46, -0.3],
  [-23.43, -9.22, -0.4, -0.38],
  [-30.15, -9.69, -0.51, -0.43],
  [-18.24, -3.56, -0.11, 0.74],
  [-37.23, -9.61, -0.42, -0.23],
]

export function groundLights(site: Site) {
  for (const [x, z, dx, dz] of lights) {
    const h = site.ground(x, z)
    const u = Math.hypot(dx, dz)
    site.fine.box(x, h + 0.09, z, 0.034, 0.28, 0.034, 0x383332)
    site.fine.box(x, h + 0.217, z, 0.128, 0.074, 0.096, 0x403c32, dx / u, dz / u)
    site.fine.box(x, h + 0.257, z, 0.088, 0.008, 0.065, 0xf2dfbd, dx / u, dz / u)
    emitBulb(site, x, h + 0.273, z, 0.62)
    // The aperture sits directly over the turf. Sample all four corners
    // so the footprint follows the return towards either street.
    const r = z < 0 ? 0.76 : 1.04
    const p = (a: number, b: number): V => {
      const i = x + a * r,
        j = z + b * r
      return [i, site.ground(i, j) + 0.011, j]
    }
    emitSpill(site, p(-1, -1), p(-1, 1), p(1, 1), p(1, -1), 0xffbe65, 0.083)
  }
}

// Precompute a single normalized byte on the villa batches. No dynamic
// point lights, extra shadow passes or texture reads for the rest of town.
export function gardenBounce(mesh: THREE.Mesh, baseY: number) {
  const g = mesh.geometry
  const p = g.getAttribute('position')
  const amount = new Uint8Array(p.count)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      h = Math.max(0, p.getY(i) - baseY + 0.12)
    let glow = 0
    // The uplight beneath the three stems on the island is concealed by the timber rim.
    const dsq = (x - island.x) ** 2 + (z - island.z) ** 2
    if (dsq < 32) glow = 1.26 / (1 + 0.44 * h + (dsq * 1.92) / (1 + 0.11 * h * h))
    // The two sconces face the planting from the back of the entrance.
    // Fit a spill in the porch frame, so the light falls away across the
    // drive instead of reaching through the front windows.
    if (z < 0 && x > -15 && x < -3 && h < 4.6) {
      const u = Math.abs(0.6417 * (x + 10.29) + 0.76696 * (z + 1.47))
      const d = 0.76696 * (x + 10.29) - 0.6417 * (z + 1.47)
      if (d > 0.12 && d < 5.25) {
        const wall = (u - 1.66) ** 2 + (d - 0.69) ** 2 + (h - 2.12) ** 2 * 0.56
        const pond = (u - 2.47) ** 2 + (d - 1.66) ** 2
        const edge = Math.min(1, (d - 0.12) * 2.4, 5.25 - d, 4.6 - h)
        glow += edge * (1.16 / (1 + 0.58 * wall) + 0.54 / (1 + pond * 2.56 + h * 0.9))
      }
    }
    // Spill through the entry bay onto the little palms and border.
    // The window sits behind x = -2.61 .. -5.92, facing negative z.
    if (x > -8 && x < 1.7 && z < 0 && z > -2.6 && h < 4.3) {
      const gap = Math.max(0, Math.abs(x + 4.265) - 1.42)
      const fade = Math.min(1, 2.6 + z, 4.3 - h, x + 8, 1.7 - x)
      glow += (fade * 1.56) / (1 + gap * gap * 0.53 + ((h - 1.46) ** 2 + z * z) * 0.37)
    }
    if (h < 4.2) {
      const run = Math.min(1.32, h * 0.94)
      for (let j = 0; j < lights.length; j++) {
        const lamp = lights[j]
        const dx = x - lamp[0]
        if (Math.abs(dx) > 3.6) continue
        const dz = z - lamp[1]
        if (Math.abs(dz) > 3.6) continue
        const d = (dx - lamp[2] * run) ** 2 + (dz - lamp[3] * run) ** 2
        const cone = 1 + (d * 4.5) / (0.41 + h * h)
        // The two taller shrubs opposite the bridge have broader uplights.
        const border = lamp[0] > -16 && lamp[1] < -8 && lamp[1] > -10
        glow += ((1 - h / 4.2) * (border ? 3.2 : 1.68)) / (cone * cone + 0.4 * h * h)
      }
    }
    amount[i] = Math.round(255 * Math.min(1, glow * 0.66))
  }
  g.setAttribute('gardenLight', new THREE.BufferAttribute(amount, 1, true))
  return mesh
}

export function lightFoliage(material: THREE.MeshLambertMaterial, dusk: THREE.IUniform<number>) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.gardenDusk = dusk
    shader.vertexShader =
      'attribute float gardenLight; uniform float gardenDusk; varying float gardenGain;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n gardenGain = gardenLight * smoothstep(.025,.52,gardenDusk);',
      )
    shader.fragmentShader =
      'varying float gardenGain;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight += diffuseColor.rgb * vec3(1.84,1.36,.57) * gardenGain;\n#include <opaque_fragment>',
      )
  }
}
