import * as THREE from 'three'
import type { Batch, Vertex } from './geometry.ts'

const clay = [0xc9946b, 0xcb966e, 0xb88059, 0xc18a68, 0xd19971, 0xdba57c, 0xc8875e, 0xd19c74]

// The church and San Luis are built in the same synchronous WorldView setup.
// Leave ownership with their materials once construction finishes.
let sharedSurface: THREE.DataTexture | undefined

// The upper part of the atlas gives plaster and stone a slightly mottled
// finish. Below it are twelve rows of sun-bleached tiles. Baking the laps
// keeps the curved profile without individually modelling 12,000 tile ends.
export function churchSurface() {
  if (sharedSurface) return sharedSurface
  const data = new Uint8Array(256 * 512 * 4)
  let seed = 719
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
  const tiles = Array.from({ length: 128 }, () => 194 + 55 * rand())
  for (let x = 0; x < 256; x++) {
    const streak = rand() * 4
    for (let y = 0; y < 512; y++) {
      const i = (x + y * 256) * 4
      let light: number
      if (y < 128) {
        const t = x % 32
        const lip = t < 2 ? -75 : t < 6 ? -23 : t === 31 ? 14 : 0
        light = tiles[(y >> 3) * 8 + (x >> 5)] + lip + (rand() - 0.5) * 26
      } else {
        const base = THREE.MathUtils.smoothstep(y, 192, 214)
        light = 222 + 15 * base + streak + 19 * rand() - (rand() < 0.03 ? 32 : 0)
      }
      data[i] = data[i + 1] = data[i + 2] = Math.min(255, light)
      data[i + 3] = 255
    }
  }
  const map = new THREE.DataTexture(data, 256, 512)
  map.name = 'Parroquia • limewash and clay'
  map.wrapS = THREE.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.anisotropy = 1
  map.needsUpdate = true
  sharedSurface = map
  queueMicrotask(() => {
    sharedSurface = undefined
  })
  return map
}

// Four slopes with mitred hips and courses of rounded teja árabe. The eave
// ends are open, with a dark recess and a pale lime fillet under the clay.
export function roof(m: Batch, width: number, length: number, z: number, y: number, pitch: number) {
  const a = width / 2,
    b = length / 2
  m.box(0xf3e8d2, 0, y - 0.084, z, width, 0.16, length)
  m.box(0xb49b81, 0, y - 0.02, z, width + 0.025, 0.046, length + 0.025)

  function slope(half: number) {
    // Local +Z is always the eave, the ridge is at -a.
    const apex = (x: number) => Math.min(a, half - Math.abs(x))
    const p = (x: number, run: number, h = 0): Vertex => [x, y + run * pitch + h, -run]
    const start = p(-half, 0),
      end = p(half, 0)
    if (a === half) m.tri(0x945e43, start, end, p(0, a))
    else m.quad(0x976044, start, end, p(half - a, a), p(a - half, a))
    const count = Math.round((2 * half) / 0.236),
      step = (2 * half) / count
    for (let i = 0; i < count; i++) {
      const x = -half + step * (i + 0.5),
        r = step * 0.37
      const shade = clay[(i * 7 + Math.floor((i * i) / 13)) % clay.length]
      const run = apex(x)
      const l = p(x - r, -0.06),
        c = p(x, -0.06, 0.069),
        h = p(x + r, -0.06)
      const tip = p(x, run, 0.069)
      const v = (12 + 8 * (i % 12)) / 512
      m.quad(shade, l, c, tip, p(x - r, apex(x - r)), [
        [0, v - 0.004],
        [0, v],
        [run / 3.2, v],
        [apex(x - r) / 3.2, v - 0.004],
      ])
      m.quad(shade, c, h, p(x + r, apex(x + r)), tip, [
        [0, v],
        [0, v + 0.004],
        [apex(x + r) / 3.2, v + 0.004],
        [run / 3.2, v],
      ])
      m.tri(0x704636, l, h, c)
    }
  }
  for (const dir of [-1, 1]) {
    m.elevation(0, z + b * dir, dir > 0 ? 0 : Math.PI, () => slope(a))
    m.elevation(a * dir, z, (dir * Math.PI) / 2, () => slope(b))
    for (const side of [-1, 1]) {
      m.tube(
        0xb87955,
        [a * side, y + 0.055, z + dir * b],
        [0, y + a * pitch + 0.055, z + dir * (b - a)],
        0.118,
        7,
        0.118,
        true,
      )
    }
  }
  if (b > a)
    m.tube(
      0xc1875b,
      [0, y + a * pitch + 0.075, z + a - b],
      [0, y + a * pitch + 0.075, z + b - a],
      0.13,
      8,
      0.13,
      true,
    )
}
