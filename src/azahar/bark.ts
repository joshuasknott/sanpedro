import * as THREE from 'three'
import { clamp, random, TAU } from '../math.ts'
import type { Site } from '../heritage/site.ts'
import type { Batch } from '../world/batch.ts'
import { island, pockets } from './basins.ts'

// One linear modulation map. The left strip wraps around the bole and
// repeats up the tree. The two right squares cover gravel and leaf mould.
const size = 512
function weathering() {
  const pixels = new Uint8ClampedArray(size * size * 4)
  const rand = random(52711)
  const put = (x: number, y: number, r: number, g: number, b: number) => {
    const k = (y * size + x) * 4
    pixels[k] = r
    pixels[k + 1] = g
    pixels[k + 2] = b
    pixels[k + 3] = 255
  }

  // Stagger the shed leaf bases. A dark compressed seam gives way to a
  // bleached lip and darker old fibres, interrupted by vertical checking.
  const scars = Array.from({ length: 21 }, (_, i) => ({
    y: ((i + rand() * 0.46) * size) / 21,
    tilt: rand() * TAU,
    strength: 0.48 + rand() * 0.64,
    stain: rand() * 31 - 15,
  }))
  const fibres = Float32Array.from({ length: 240 }, () => rand() - 0.5)
  for (let x = 0; x < 256; x++) {
    const u = (x + 232) % 240,
      a = (TAU * u) / 240
    const bark = fibres[u] * 35 + 13 * Math.cos(7 * a) + 8 * Math.sin(11 * a)
    const ridge = scars.map(
      ({ y, tilt }) => y + 3.8 * Math.sin(a + tilt) + 1.95 * Math.cos(3 * a - tilt) + 1.1 * Math.sin(7 * a + tilt),
    )
    let grain = 0
    for (let i = 0; i < scars.length; i++) {
      const { strength, stain } = scars[i]
      const start = Math.round(ridge[i]),
        end = Math.round(ridge[i + 1] ?? ridge[0] + size)
      const fade = Math.sin(3 * a + i * 2.41)
      const depth = strength * (0.81 + 0.43 * fade + 0.21 * Math.cos(a * 5 + i * 13))
      const split = rand() < 0.055 ? rand() * 86 : 0
      for (let j = start; j < end; j++) {
        const d = j - start + fibres[u] * 1.7 + rand() * 0.82
        const line = d < 3.3 ? -116 : d < 6.5 ? 76 : d < 8.5 ? 31 : d < 13 ? -28 : 0
        grain = 0.86 * grain + (rand() - 0.5) * 33
        const v =
          165 + bark + stain + grain + fade * 20 + (rand() - 0.5) * 61 + depth * line - split * clamp(1 - d / 22)
        put(x, j & 511, v + stain * 0.5, v, v - stain * 0.68 - 7)
      }
    }
  }

  // Fissures run along the fibres and cut through several old scars.
  for (let i = 0; i < 53; i++) {
    let x = rand() * 240
    const y = Math.floor(rand() * size),
      length = Math.floor(9 + 63 * rand())
    for (let j = 0; j < length; j++) {
      x += 0.72 * (rand() - 0.46)
      const u = 8 + ((Math.floor(x) + 240) % 240)
      const amount = Math.sin((j * Math.PI) / length)
      const k = ((y + j) & 511) * size * 4 + 4 * u
      for (let c = 0; c < 3; c++) {
        pixels[k + c] *= 1 - 0.71 * amount
        pixels[k + c + 4] += 34 * amount
      }
    }
  }

  function bed(soil: boolean) {
    const bottom = soil ? 256 : 0
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 256; x++) {
        const value = (soil ? 105 : 116) + rand() * 83
        put(256 + x, bottom + y, value, value, value)
      }
    // Broken flat chips in the soil, rounded river stones in the pale beds.
    // Light one flank and leave a small contact shadow along the other.
    for (let i = 0; i < (soil ? 3200 : 1900); i++) {
      const x = Math.floor(rand() * 256),
        y = Math.floor(rand() * 256),
        angle = rand() * TAU
      const c = Math.cos(angle),
        s = Math.sin(angle)
      const w = 1 + rand() * (soil ? 6 : 3.6),
        h = w * (soil ? 0.18 + rand() * 0.28 : 0.55 + rand() * 0.43)
      const radius = Math.ceil(w + 1),
        tone = (soil ? 94 : 135) + rand() * 96
      for (let j = -radius; j <= radius; j++)
        for (let k = -radius; k <= radius; k++) {
          const u = (j * c + k * s) / w,
            v = (k * c - j * s) / h
          const r = u * u + v * v
          if (r > 1.44) continue
          const shade = r > 1 ? 72 : tone - 48 * r + 36 * v + rand() * 38
          put(
            256 + ((x + j) & 255),
            bottom + ((y + k) & 255),
            shade,
            shade - (soil ? 8 : 0),
            shade - (soil ? 15 : 4),
          )
        }
    }
  }
  bed(false)
  bed(true)
  // Recessed shade beneath the citrus root collar, banana sheaths and
  // the two larger sword plants. Offsets here are metres from the pocket.
  const scale = (0.23 * size) / pockets[1].r
  for (const [x, z, r] of [
    [-0.62, -0.06, 0.39],
    [0.14, -0.24, 0.55],
    [0.63, 0.21, 0.38],
    [-0.21, 0.59, 0.41],
    [0.34, 0.72, 0.26],
  ]) {
    const radius = r * scale
    for (let j = -Math.ceil(radius); j <= radius; j++)
      for (let i = -Math.ceil(radius); i <= radius; i++) {
        const d = (i * i + j * j) / (radius * radius)
        if (d >= 1) continue
        const k = 4 * ((384 + Math.round(z * scale) + j) * size + 384 + Math.round(x * scale) + i)
        for (let c = 0; c < 3; c++) pixels[k + c] *= 1 - 0.7 * (1 - d) ** 2
      }
  }
  const map = new THREE.DataTexture(new Uint8Array(pixels.buffer), size, size)
  map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

// Retain the underlying solid silhouette, shadows and warm garden uplight.
// The same vertices receive the markings only when the near group is drawn.
export function barkLayer(site: Site, y: number, batch: Batch) {
  function bed(x: number, z: number, r: number, n: number, soil: boolean) {
    const at = (a: number, d: number, light: number) => {
      const dx = Math.cos(a) * d,
        dz = Math.sin(a) * d
      return batch.vertex(
        [x + r * dx, y - 0.035, z + r * dz],
        0xffffff,
        0.75 + 0.23 * dx,
        (soil ? 0.75 : 0.25) + 0.23 * dz,
        light,
      )
    }
    const center = at(0, 0, 0.52)
    const edge = [],
      mid = []
    for (let j = 0; j < n; j++) {
      const a = (TAU * j) / n
      mid.push(at(a, 0.73, 0.94 + 0.055 * Math.sin(7 * a)))
      edge.push(at(a, 1, 0.54))
    }
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n
      batch.triangle(center, mid[k], mid[j])
      batch.triangle(mid[j], mid[k], edge[k])
      batch.triangle(mid[j], edge[k], edge[j])
    }
  }
  bed(island.x, island.z, 0.76, 40, false)
  for (const [i, p] of pockets.entries()) bed(p.x, p.z, p.r, 28, i === 1)
  const material = new THREE.MeshBasicMaterial({
    map: weathering(),
    blending: THREE.MultiplyBlending,
    premultipliedAlpha: true,
    transparent: true,
    vertexColors: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetUnits: -1,
    toneMapped: false,
    fog: false,
  })
  const detail = batch.addTo(site.near, material, false, false)!
  detail.name = 'Azahar · cicatrices y mantillo'
  detail.renderOrder = -1
}
