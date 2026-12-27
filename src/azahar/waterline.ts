import * as THREE from 'three'
import { island, mainPool, smallPool } from './basins.ts'

// In metres relative to the villa. Both sides of the lip use the same
// distances, including the rounded palm island and each scalloped step.
const west = -30,
  north = 12,
  width = 32,
  height = 16,
  radius = 1.6,
  scale = 16

export const rimShader = `
  uniform sampler2D poolRim;
  float rimDistance(vec2 p) {
    vec2 uv = (p - vec2(${west}.,${north}.)) / vec2(${width}.,${height}.);
    return texture2D(poolRim,uv).r * ${radius};
  }
`

export function waterline() {
  const w = width * scale,
    h = height * scale
  const field = new Uint8Array(w * h).fill(255)
  // Rasterize a narrow band around each segment once. The remainder of
  // the deck and the deeper water all use the same saturated distance.
  function band(ax: number, az: number, bx: number, bz: number, round = 0) {
    const pad = radius + round
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - pad - west) * scale))
    const x1 = Math.min(w, Math.ceil((Math.max(ax, bx) + pad - west) * scale))
    const z0 = Math.max(0, Math.floor((Math.min(az, bz) - pad - north) * scale))
    const z1 = Math.min(h, Math.ceil((Math.max(az, bz) + pad - north) * scale))
    const dx = bx - ax,
      dz = bz - az,
      len = dx * dx + dz * dz
    const inverse = len ? 1 / len : 0
    for (let j = z0; j < z1; j++) {
      const q = north + (j + 0.5) / scale - az
      for (let i = x0; i < x1; i++) {
        const p = west + (i + 0.5) / scale - ax
        const t = Math.max(0, Math.min(1, (p * dx + q * dz) * inverse))
        const x = p - t * dx,
          z = q - t * dz
        const d = Math.abs(Math.sqrt(x * x + z * z) - round)
        const k = j * w + i
        if (d * 255 < field[k] * radius) field[k] = Math.round((d * 255) / radius)
      }
    }
  }
  for (const ring of [mainPool, smallPool]) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2)
      band(ring[j], ring[j + 1], ring[i], ring[i + 1])
  }
  band(island.x, island.z, island.x, island.z, island.r)
  const map = new THREE.DataTexture(field, w, h, THREE.RedFormat)
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}
