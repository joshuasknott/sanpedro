import * as THREE from 'three'
import type { P, Site } from '../heritage/site.ts'
import { mix, random, TAU } from '../math.ts'
import { Batch, colorMaterial } from '../world/batch.ts'

// Reconstruct the poured-rubber pattern in metres. The 14 Jan 2021 photos
// show a flower under the swings, islands at the slide exits and a branching
// yellow shape at the entrance. Keep everything on one continuous surface.
function inlay() {
  const scale = 36,
    width = scale * 14,
    height = scale * 10
  const red = 0xc85b49,
    gold = 0xeab837,
    green = 0x399565,
    blue = 0x347cb4
  const pixels = new Uint32Array(width * height).fill(red)
  function oval(x: number, z: number, w: number, h: number, tint: number) {
    const cx = (x + 7) * scale,
      cy = (z + 5) * scale
    const lo = Math.max(0, Math.ceil(cy - h * scale)),
      hi = Math.min(height - 1, cy + h * scale)
    for (let i = lo; i <= hi; i++) {
      const r = w * scale * Math.sqrt(Math.max(0, 1 - ((i - cy) / (h * scale)) ** 2))
      const a = Math.max(0, Math.ceil(cx - r)),
        b = Math.min(width, Math.floor(cx + r) + 1)
      if (a < b) pixels.fill(tint, i * width + a, i * width + b)
    }
  }
  oval(-6.7, -0.1, 4.3, 7.2, blue)
  oval(-4.95, -1.25, 0.95, 0.81, green)
  oval(-4.95, -1.25, 0.57, 0.48, gold)
  oval(0.5, -4.5, 3.15, 2.9, green)
  oval(0.5, -4.5, 2.66, 2.32, gold)
  oval(6, 4.4, 3.8, 2.9, gold)
  oval(3.57, 1.5, 2.16, 2.05, green)
  for (let i = 0; i < 8; i++) {
    const t = (i * TAU) / 8
    oval(3.57 + 1.05 * Math.cos(t), 1.5 + Math.sin(t), 0.83, 0.8, red)
  }
  oval(3.57, 1.5, 0.78, 0.74, gold)
  oval(-0.68, 2.12, 0.92, 0.77, green)
  oval(-0.68, 2.12, 0.52, 0.45, gold)
  oval(-3.14, 4, 3.15, 1.1, gold)
  for (let i = 0; i < 6; i++) {
    const x = -5.47 + i * 0.94
    oval(x, 3.24, 0.36, 1.28 + 0.6 * Math.sin(i), gold)
    oval(x, 3.38, 0.22, 0.33, green)
  }
  oval(-3.22, 4.66, 1.82, 0.83, green)
  oval(5.5, 4.81, 1.62, 0.92, 0x396750)

  const rand = random(142)
  const data = new Uint8ClampedArray(pixels.length * 4)
  for (let i = 0; i < pixels.length; i++) {
    const c = pixels[i],
      grain = (rand() - 0.5) * 31
    data[4 * i] = (c >> 16) + grain
    data[4 * i + 1] = ((c >> 8) & 255) + grain
    data[4 * i + 2] = (c & 255) + grain
    data[4 * i + 3] = 255
  }
  const map = new THREE.DataTexture(new Uint8Array(data.buffer), width, height)
  map.colorSpace = THREE.SRGBColorSpace
  map.generateMipmaps = true
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.anisotropy = 2
  map.needsUpdate = true
  return map
}

export function floor(site: Site, x: number, z: number) {
  return site.ground(x, z) + 0.046
}

export function rubber(site: Site) {
  const mat = new Batch()
  // Interpolate between the four surveyed corners. Follow the terrain
  // across its half-metre fall while leaving the deck and swing beam level.
  const cols = 20,
    rows = 15
  const point = (u: number, v: number): P => [
    mix(mix(-5.55, -6.7, v), mix(6.84, 5.8, v), u),
    mix(mix(-4.33, 4.65, v), mix(-4.85, 4.44, v), u),
  ]
  function skirt([x, z]: P, [xx, zz]: P) {
    const y = floor(site, x, z),
      yy = floor(site, xx, zz)
    site.main.quad([x, y - 0.08, z], [xx, yy - 0.08, zz], [xx, yy, zz], [x, y, z], 0x524744)
  }
  for (let j = 0; j <= rows; j++) {
    const v = j / rows
    for (let i = 0; i <= cols; i++) {
      const u = i / cols
      const [x, z] = point(u, v)
      const y = floor(site, x, z)
      const shade = 0.35 * Math.exp(-0.58 * ((x + 1.58) ** 2 + (z + 1.1) ** 2))
      const edge = i === 0 || j === 0 || i === cols || j === rows
      const k = mat.vertex([x, y, z], 0xffffff, (x + 7) / 14, (z + 5) / 10, (edge ? 0.73 : 1) - shade)
      if (i && j) {
        mat.triangle(k - cols - 2, k - 1, k)
        mat.triangle(k - cols - 2, k, k - cols - 1)
      }
      if (i && (j === 0 || j === rows)) skirt(point((i - 1) / cols, v), [x, z])
      if (j && (i === 0 || i === cols)) skirt(point(u, (j - 1) / rows), [x, z])
    }
  }
  mat.addTo(site.root, colorMaterial(inlay()))
}
