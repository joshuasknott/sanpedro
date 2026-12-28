import * as THREE from 'three'
import { clamp } from '../math.ts'

// The daylight paint and the light mask must agree even on the partly
// lowered persianas and the narrow sidelights.
export function opening(id: number) {
  const shop = id >= 24 && id < 36
  const door = id >= 16 && id < 24
  const french = id < 16 && id % 4 < 2
  const side = id < 16 && id % 4 === 2
  const w = shop ? 288 : door ? 132 : french ? 172 : side ? 110 : 148
  const h = shop ? 222 : door ? 231 : french ? 207 : 141
  const left = (320 - w) / 2
  const y = shop ? 97 : door ? 88 : 62
  const stop = id < 24 && id % 5 === 2 ? [75, 113, 41, 138][id % 4] : 0
  return { shop, door, french, side, w, h, left, y, stop }
}

// These eye-level panoramas are baked from static game geometry in
// scripts/map/reflections.mjs. Each occupies one octahedral quadrant.
export const windowProbes = [
  { x: -1417.35, z: 968.047 }, // Calle 16, across the entrance
  { x: -1493.89, z: 848.35 }, // Las Adelfas, between the wings
  { x: -1361, z: 854 }, // the cream terraces beside the chapel
  { x: -1576.262, z: 1351.376 }, // pine-lined approach to the beach
] as const
export const probeHeight = 1.94

// Reserved U on otherwise untextured trim. V carries the local strength
// of a warm fixture or its spill on the paving underneath.
export const lampUV = -4096

// One address per quad, including sliders and upper villa setbacks.
// Keep all four vertices identical so neither diagonal nor camera movement
// can change a room's occupancy. Batch.quad emits four unshared vertices.
export function addressRooms(geometry: THREE.BufferGeometry) {
  const p = geometry.getAttribute('position')
  const paint = geometry.getAttribute('color')
  const uv = geometry.getAttribute('uv')
  const size = (metres: number) => Math.min(255, Math.round(50 * metres))
  const addresses = new Uint16Array(p.count)
  const rise = new Uint16Array(p.count)
  for (let i = 0; i < p.count; i += 4) {
    const key = Math.round(p.getX(i) * 1031 + p.getZ(i) * 659 + p.getY(i) * 7919)
    // Reserve the two most significant bits for the nearest street
    // panorama. Select at the quad centre, never per vertex or per frame.
    const x = 0.5 * (p.getX(i) + p.getX(i + 2)),
      z = 0.5 * (p.getZ(i) + p.getZ(i + 2))
    let nearest = Infinity,
      station = 0
    for (let k = 0; k < windowProbes.length; k++) {
      const dx = x - windowProbes[k].x,
        dz = z - windowProbes[k].z
      const d2 = dx * dx + dz * dz
      if (d2 < nearest) {
        nearest = d2
        station = k
      }
    }
    addresses.fill((key & 0x3fff) | (station << 14), i, i + 4)
    // Sliders have no plaster. Reuse those two bytes for their width
    // and height in 2 cm steps, so a fanlight and a door show the same
    // room to scale. All quads in a batched run share a bay pitch.
    if (uv && uv.getY(i) >= 32 * 16) {
      const cols = Math.max(0.01, Math.abs(uv.getX(i + 1) - uv.getX(i)))
      const rows = Math.max(0.01, Math.abs(uv.getY(i + 2) - uv.getY(i)))
      const width = Math.hypot(p.getX(i + 1) - p.getX(i), p.getZ(i + 1) - p.getZ(i))
      const height = Math.abs(p.getY(i + 2) - p.getY(i))
      rise.fill(size(width / cols) + 256 * size(height / rows), i, i + 4)
      continue
    }
    // The first window row can be either at ground level or above a
    // separate entrance. Only ground runs have a darkened foot (.72-.83
    // versus .94 upstairs). Carry centimetres without changing atlas UVs.
    const ground = paint && paint.getX(i) < 0.9 * paint.getX(i + 2)
    const height = Math.round(100 * (p.getY(i + 2) - p.getY(i)))
    rise[i] = rise[i + 1] = ground ? 0 : 100
    rise[i + 2] = rise[i + 3] = rise[i] + height
  }
  geometry.setAttribute('roomAddress', new THREE.BufferAttribute(addresses, 1))
  geometry.setAttribute('wallRise', new THREE.BufferAttribute(rise, 1))
}

// Linear R8. Mirrors the panel sheet at half resolution.
// Rasterize once without a canvas readback or touching the sRGB textures.
export function interiorMask() {
  const width = 960,
    height = width
  const pixels = new Uint8Array(width * height)
  for (let id = 0; id < 36; id++) {
    const cell = 160
    const x0 = (id % 6) * cell
    const y0 = Math.floor(id / 6) * cell
    const { shop, door, french, w, h, left, y, stop } = opening(id)
    const blind = stop ? Math.ceil((stop - 5) / 6) * 6 + 1 : 0
    const curtain = id % 3 && !door && !shop ? 1 / 3 : 0
    const lamp = [0.32, 0.69, 0.59, 0.41][id % 4]
    const pitch = w / (shop ? 3 : 2)
    const cafe = id === 25 || id === 28 || id === 29 || id === 31
    const counterTop = cafe ? 0.64 : 0.54 + 0.045 * (id % 4)

    for (let i = 0; i < cell; i++) {
      const u = (i + 0.5) / cell
      const x = u * 320 - left
      const a = x / w
      if (x < 3 || x >= w - 2 || (x + 2) % pitch < 5) continue
      const folds = 0.56 + 0.16 * Math.sin(x * 0.28) + 0.085 * Math.sin(x * 0.53)
      const rail = french && (x + 5) % 9 < 2
      const dx = a - lamp
      for (let j = 0; j < cell; j++) {
        const v = (j + 0.5) / cell
        const t = v * 320 - y
        const b = t / h
        if (t < Math.max(6, blind) || t >= h - 5) continue
        if ((door || shop) && t >= 44 && t < 48) continue
        if (door && id % 2 === 0 && (t < 12 || t >= 69 || x < 12 || x >= w - 12)) continue
        if (door && x >= w * 0.72 && x < w * 0.72 + 6 && t >= 125 && t < 151) continue
        if (french && t >= h - 59 && (rail || t < h - 54)) continue

        let light: number
        if (shop) {
          // Recessed fittings, stacked merchandise and a dark till counter.
          const d = ((x - 3) % 72) - 36
          light = 0.16 + 0.51 / (1 + (d * d) / 370 + (t - 20) ** 2 / 2300)
          if (Math.abs(d) < 13 && t >= 17 && t < 22) light = 1
          if (x < w * 0.38 && t > 50) {
            const shelf = (t - 51) % 21
            if (shelf >= 9 && shelf < 12) light = 0.025
            else if (shelf < 9 && x % 16 < 14)
              light *= 0.27 + 0.14 * ((Math.floor(x / 16) + Math.floor(t / 21)) % 4)
          }
          if (a > (cafe ? 0.42 : 0.69) && b > counterTop && b < 0.91) light *= 0.19
          if (cafe && a > 0.42) {
            // Pools cast by the low pendants above the bar.
            if (b < 0.32 && Math.abs(d) < 1.5) light *= 0.27
            if (b >= 0.32 && b < 0.39 && Math.abs(d) < 10 + (b - 0.32) * 90) light = 0.94
            if (b >= 0.39 && b < counterTop) light += 0.32 / (1 + (d * d) / 300 + 15 * (b - 0.39) ** 2)
          }
        } else {
          // A pool of light behind the drapes, with the back wall, a hanging
          // shade, framed art and the sofa silhouetted against it.
          light = 0.18 + 0.55 / (1 + 19 * dx * dx + 8 * (b - 0.34) ** 2)
          if (b > 0.75) light *= 0.35 + 0.38 * (1 - b)
          if (id % 3 !== 1 && b < 0.2 && Math.abs(dx) < 0.005) light *= 0.15
          if (id % 3 !== 1 && b >= 0.2 && b < 0.29 && Math.abs(dx) < 0.052 + (b - 0.2) * 0.34) light = 0.98
          if (a > 0.32 && a < 0.55 && b > 0.31 && b < 0.55)
            light *= a < 0.34 || a > 0.53 || b < 0.33 || b > 0.53 ? 0.16 : 0.57
          if (b > 0.59 && b < 0.78 && (id % 4 === 3 ? a > 0.57 : a > 0.08 && a < 0.67)) light *= 0.22
          if ((a < curtain || a > 1 - curtain) && b < 0.945) light = folds * (0.32 + 0.23 * Math.sin(b * 3.1))
        }
        const reveal = clamp(Math.min(a, 1 - a, b, 1 - b) * 13)
        pixels[(height - 1 - y0 - j) * width + x0 + i] = Math.round(light * reveal * 255)
      }
    }
  }
  const texture = new THREE.DataTexture(pixels, width, height, THREE.RedFormat)
  texture.name = 'Interiores de San Pedro'
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}
