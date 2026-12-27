import {
  BufferAttribute,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RedFormat,
  type Mesh,
  type MeshLambertMaterial,
} from 'three'
import type { Solid } from '../heritage/site.ts'
import { clamp, mix, random } from '../math.ts'
import { models } from '../traffic/vehicles.ts'
import { residents } from './parking.ts'
import { calle5, calle7 } from './sites.ts'

// The lids are picked out as small dark marks in PNOA. Their ribbing,
// frames and the wear around them are inferred.
export const drains = [
  [-1312.97, 919.29],
  [-1310.55, 923.12],
  [-1320.4, 928.05],
  [-1289.22, 898.66],
  [-1289.18, 892.81],
]

// A single, local one-channel map on the existing paving mesh. Bake in
// metres, independent of the orientation and scale of the repeating setts.
export function weather(mesh: Mesh, material: MeshLambertMaterial, solids: Solid[]) {
  const resolution = 8,
    width = 864,
    height = 704
  const pixels = new Uint8Array(width * height).fill(255)
  const rand = random(52707)
  const east = (x: number) => (x + 1368) * resolution
  const south = (z: number) => (z - 868) * resolution
  function dab(x: number, z: number, dx: number, dz: number, a: number, b: number, amount: number, power = 2) {
    const cx = east(x),
      cz = south(z)
    const w = resolution * (a * Math.abs(dx) + b * Math.abs(dz))
    const h = resolution * (a * Math.abs(dz) + b * Math.abs(dx))
    for (let j = Math.max(0, Math.floor(cz - h)); j < Math.min(height, cz + h); j++) {
      for (let i = Math.max(0, Math.floor(cx - w)); i < Math.min(width, cx + w); i++) {
        const u = i + 0.5 - cx,
          v = j + 0.5 - cz
        const s = (u * dx + v * dz) / (resolution * a),
          t = (v * dx - u * dz) / (resolution * b)
        const fade = clamp(1 - s ** power - t ** power)
        const slot = j * width + i
        pixels[slot] = Math.round(pixels[slot] * (1 - amount * fade * fade))
      }
    }
  }
  // Uneven warm stone, a few replacement patches, and the two lines
  // swept by tyres as drivers bend away from each recessed entrance.
  for (const rows of [calle5, calle7]) {
    for (let i = 1; i < rows.length; i++) {
      const [x, z, a, b] = rows[i - 1],
        [u, v, c, d] = rows[i]
      const dx = (u + c - x - a) * 0.5,
        dz = (v + d - z - b) * 0.5
      const len = Math.hypot(dx, dz)
      const ex = dx / len,
        ez = dz / len
      for (let j = 0; j < len; j += 0.37) {
        const t = j / len
        const mx = mix(x + a, u + c, t) * 0.5,
          mz = mix(z + b, v + d, t) * 0.5
        for (const r of [-0.83, 0.83]) {
          dab(mx - ez * r, mz + ex * r, ex, ez, 1.18, 0.32 + 0.22 * rand(), 0.038)
        }
        const f = rand()
        const px = mix(mix(x, u, t), mix(a, c, t), f),
          pz = mix(mix(z, v, t), mix(b, d, t), f)
        dab(px, pz, 0.76, 0.65, 0.4 + rand() * 2.7, 0.35 + rand() * 1.2, 0.04 + 0.17 * rand())
        if (rand() < 0.14) dab(px, pz, 0.76, 0.65, 0.29 + rand() * 0.55, 0.4, 0.24, 6)
      }
    }
  }
  for (const [x, z] of drains) {
    dab(x, z, 0.76, 0.65, 0.71, 0.71, 0.45, 4)
    dab(x - 0.34, z + 0.42, 0.65, -0.76, 1.65, 0.31, 0.22)
  }
  for (const { x, z, r } of solids) {
    // Skip the padel enclosure. Its playing surface has its own material.
    if (x < -1325 && z > 931) continue
    dab(x, z, 1, 0, r + 0.59, r + 0.59, 0.32)
    dab(x, z, 1, 0, r + 0.18, r + 0.18, 0.46)
  }
  for (const {
    pose: { x, z, dx, dz },
    kind,
  } of residents) {
    const { l, w, axle } = models[kind]
    dab(x, z, dx, dz, l + 0.64, w + 0.59, 0.69, 4)
    for (const sign of [-1, 1]) {
      const side = sign * (w - 0.12)
      dab(x - side * dz, z + side * dx, dx, dz, l + 0.96, 0.27, 0.21)
      for (const end of [-axle, axle])
        dab(x + end * dx - side * dz, z + end * dz + side * dx, dx, dz, 0.49, 0.29, 0.78)
    }
  }
  const position = mesh.geometry.getAttribute('position')
  const uv = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) {
    uv[2 * i] = east(position.getX(i)) / width
    uv[2 * i + 1] = south(position.getZ(i)) / height
  }
  mesh.geometry.setAttribute('uv1', new BufferAttribute(uv, 2))
  const mask = new DataTexture(pixels, width, height, RedFormat)
  mask.channel = 1
  mask.generateMipmaps = true
  mask.minFilter = LinearMipmapLinearFilter
  mask.magFilter = LinearFilter
  mask.needsUpdate = true
  material.aoMap = mask
  // Dirt also reduces direct reflection, even with dynamic shadows off.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <aomap_fragment>',
      `
      #include <aomap_fragment>
      reflectedLight.directDiffuse *= mix(1.0, ambientOcclusion, 0.82);
    `,
    )
  }
}
