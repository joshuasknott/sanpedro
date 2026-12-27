import * as THREE from 'three'
import { mix, random } from '../math.ts'
import { colorMaterial } from '../world/batch.ts'

// One repeating strip per finish. The top half has four courses of
// pierced concrete. The lower strips carry rock, timber and shingle.
export function surface() {
  const data = new Uint8ClampedArray(256 * 512 * 4)
  const rand = random(19723)
  const noise = Float32Array.from({ length: 4096 }, () => rand() - 0.5)
  const sample = (x: number, y: number) => noise[(x & 63) + 64 * (y & 63)]
  const grain = (x: number, y: number) => {
    const i = Math.floor(x),
      j = Math.floor(y)
    const row = (b: number) => mix(sample(i, b), sample(i + 1, b), x - i)
    return mix(row(j), row(j + 1), y - j)
  }
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 256; x++) {
      const grit = rand() - 0.5
      let light,
        alpha = 255
      if (y < 128) {
        const vein = grain(x / 15, y / 13) + grain(x / 4, y / 4) * 0.36 + grit * 0.15
        light = 209 + 72 * vein + grit * 51 + (Math.abs(vein + 0.16) < 0.031 ? 31 : 0)
      } else if (y < 192) {
        const u = x + 1.4 * grain(x / 12, y / 22) + Math.sin(y * 0.059)
        light = 213 + grain(u / 3, y / 51) * 54 + grain(u, y / 14) * 72 + grit * 25
      } else if (y < 256) {
        // Break up the contact with the beach in patches of coarse gravel.
        const t = (y - 192) / 64
        const pebble = grain(x / 3, y / 3)
        const drift = grain(x / 16, y / 16)
        alpha = t + pebble * 0.71 + drift * 0.68 + grit * 0.37 < 0.58 ? 255 : 0
        light = 177 + 110 * pebble + 66 * grit + 48 * drift
      } else {
        // Crossed, bowed webs meet at the four corners. The bright edge
        // and dark inner reveal retain depth when the rear leaf is hidden.
        const a = Math.abs((x % 64) - 31.5),
          b = Math.abs((y % 64) - 31.5)
        const web = Math.min(Math.abs(a - b + 4 * Math.sin(a / 10)), 32 - a, 32 - b)
        alpha = web < 4.2 ? 255 : 0
        light = (web < 1.6 ? 242 : web < 2.6 ? 221 : 151) + grit * 32
      }
      const i = (y * 256 + x) * 4
      data[i] = data[i + 1] = data[i + 2] = light
      data[i + 3] = alpha
    }
  }
  const map = new THREE.DataTexture(new Uint8Array(data.buffer), 256, 512)
  map.name = 'Calle 6A · piedra, madera y celosía'
  map.wrapS = THREE.RepeatWrapping
  map.colorSpace = THREE.SRGBColorSpace
  map.generateMipmaps = true
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  const material = colorMaterial(map)
  material.alphaTest = 0.28
  return material
}
