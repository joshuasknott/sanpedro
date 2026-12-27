import * as THREE from 'three'
import { Batch, finish } from './geometry.ts'
import {
  arch,
  bronze,
  gate,
  gold,
  iron,
  lantern,
  lime,
  limestone,
  ochre,
  rim,
  roundel,
  windowBay,
} from './openings.ts'
import { churchSurface, roof } from './roof.ts'
import { churchFront, churchYaw, type Height } from './sites.ts'
import { tower } from './tower.ts'

const floor = 1.28,
  half = 9.64,
  depth = 34.5,
  spring = 5.44
const stone = 0xd6cfbf,
  marble = 0xe9e4d9

function plaque(m: Batch, x: number) {
  const blue = 0x405781
  m.box(blue, x, 3.44, 0.176, 0.46, 0.61, 0.035)
  m.box(0xefe5ca, x, 3.44, 0.197, 0.398, 0.545, 0.016)
  roundel(m, 0x8394ac, x, 3.493, 0.208, 0.138, true)
  roundel(m, 0xead196, x, 3.55, 0.212, 0.068, true)
  roundel(m, bronze, x, 3.535, 0.216, 0.047, true)
  m.quad(
    0x624836,
    [x - 0.091, 3.375, 0.219],
    [x + 0.091, 3.375, 0.219],
    [x + 0.042, 3.499, 0.219],
    [x - 0.036, 3.499, 0.219],
  )
  for (const y of [3.248, 3.291]) m.box(blue, x, y, 0.211, y === 3.248 ? 0.162 : 0.261, 0.014, 0.01)
  for (const s of [-1, 1]) {
    m.box(blue, x + s * 0.163, 3.44, 0.211, 0.014, 0.466, 0.012)
    m.box(blue, x, 3.44 + s * 0.224, 0.211, 0.315, 0.014, 0.012)
  }
}

function approach(m: Batch) {
  // Wide travertine stair with returned nosings and brick cheek walls.
  const count = 8,
    tread = 0.385
  const tones = [0xdcd8ce, 0xd8d3cb, 0xd9d6cf, 0xe5ded1]
  for (let i = 0; i < count; i++) {
    const top = ((i + 1) * floor) / count,
      z = 0.52 + (count - i) * tread
    const width = 16.52 + (count - i) * 0.041
    m.box(tones[i % 4], 0, (top - 0.94) / 2, z - tread / 2, width, top + 0.91, tread)
    m.box(marble, 0, top - 0.017, z - tread / 2 + 0.014, width + 0.045, 0.034, tread + 0.029)
    for (let k = -3; k <= 3; k++) {
      m.box(0x9a978f, 2.25 * k + (i % 2 ? 0.46 : -0.33), top + 0.002, z - tread / 2, 0.009, 0.004, tread - 0.018)
    }
  }
  m.box(stone, 0, (floor - 1.05) / 2, -1.59, 16.51, floor + 1.05, 4.22)
  for (const s of [-1, 1]) {
    const x = s * 8.56,
      l = x - 0.218,
      r = x + 0.218
    m.block(
      0x985d47,
      [l, -0.9, 3.52],
      [r, -0.9, 3.52],
      [r, 0.53, 3.52],
      [l, 0.53, 3.52],
      [l, -0.9, 0],
      [r, -0.9, 0],
      [r, 1.97, 0],
      [l, 1.97, 0],
    )
    for (let i = 1; i <= 21; i++) {
      const y = i * 0.09,
        run = Math.min(3.51, ((1.97 - y) * 3.52) / 1.44)
      const side = x + s * 0.221
      m.quad(0xc7997e, [side, y, 0], [side, y, run], [side, y + 0.008, run], [side, y + 0.008, 0])
      if (y < 0.53) m.box(0xc7997e, x, y, 3.523, 0.436, 0.009, 0.007)
    }
    m.block(
      stone,
      [l - 0.035, 0.53, 3.52],
      [r + 0.035, 0.53, 3.52],
      [r + 0.035, 0.615, 3.52],
      [l - 0.035, 0.615, 3.52],
      [l - 0.035, 1.97, 0],
      [r + 0.035, 1.97, 0],
      [r + 0.035, 2.055, 0],
      [l - 0.035, 2.055, 0],
    )
    m.tube(iron, [x, 1.05, 3.5], [x, 2.48, 0.04], 0.039, 7, 0.039, true)
    for (const z of [0.16, 1.74, 3.4]) {
      const y = 2.496 - z * 0.413
      m.tube(iron, [x, y - 0.48, z], [x, y, z], 0.026, 6)
    }
  }
}

function portico(m: Batch) {
  m.box(lime, 0, 3.31, -19.1, half * 2, 10.68, 30.8)
  for (const s of [-1, 1]) {
    m.box(lime, s * 7.54, 3.31, -1.85, 4.2, 10.68, 3.7)
    m.box(limestone, s * 7.54, 0.38, 0.018, 4.21, 3.612, 0.075)
    m.box(marble, s * 7.54, 2.195, 0.047, 4.33, 0.095, 0.151)
    windowBay(m, s * 7.32, 0, 2.29, 5.79, 0.682, ochre)
    m.box(ochre, s * 9.18, 4.84, 0.077, 0.928, 5.22, 0.167)
    m.box(ochre, s * 5.59, 4.84, 0.077, 0.72, 5.22, 0.167)
    // Small blue-on-cream azulejo plaques on the piers.
    plaque(m, s * 5.59)
  }
  // Three open arches. The ironwork stands forward of the deeply recessed
  // doors, so the porch casts a real shadow and changes in parallax.
  for (const x of [-4.98, -1.66, 1.66, 4.98]) {
    m.box(lime, x, 4.19, -0.36, 0.92, 5.82, 0.72)
    m.box(limestone, x, 1.75, -0.33, 0.99, 0.94, 0.854)
    m.box(marble, x, 2.245, -0.33, 1.04, 0.093, 0.93)
    m.box(stone, x, spring - 0.12, -0.342, 1.015, 0.14, 0.844)
    m.box(marble, x, spring - 0.01, -0.34, 1.16, 0.096, 0.96)
    if (Math.abs(x) < 2) {
      m.box(limestone, x, 3.783, 0.011, 0.76, 2.953, 0.05)
      lantern(m, x, 4.5)
    }
  }
  m.box(lime, 0, 7.89, -1.85, 10.88, 1.58, 3.7)
  for (const x of [-3.32, 0, 3.32]) {
    arch(m, x, spring, 1.2, 7.1, 0.72)
    rim(m, ochre, x, spring, 0.112, 1.2, 0.208, 0.12)
    rim(m, gold, x, spring, 0.137, 1.403, 0.045, 0.138)
    gate(m, x, floor)
    m.box(0x452f26, x, 2.97, -3.652, 2.37, 3.38, 0.105)
    roundel(m, 0x2b2623, x, 4.66, -3.593, 1.183)
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const dx = x + s * 0.586,
          y = floor + 0.56 + i * 1.11
        m.box(0x70503c, dx, y, -3.581, 0.99, 0.966, 0.067)
        m.box(bronze, dx, y, -3.544, 0.838, 0.82, 0.05)
      }
    }
  }
}

function nave(m: Batch) {
  const band = (color: number, width: number, y: number, h: number, overhang: number) =>
    m.box(color, 0, y, -depth / 2, width, h, depth + overhang * 2)
  band(ochre, 19.51, 7.395, 0.21, 0.18)
  band(gold, 19.67, 7.55, 0.103, 0.252)
  band(marble, 19.78, 7.66, 0.129, 0.28)
  band(lime, 19.41, 8.037, 0.632, 0.087)
  band(ochre, 19.58, 8.42, 0.132, 0.162)
  band(lime, 19.75, 8.63, 0.31, 0.24)
  band(limestone, 19.91, 8.819, 0.071, 0.306)
  roof(m, 20.04, 35.26, -depth / 2, 9.015, 0.276)

  band(lime, 10.84, 11.212, 5.178, -0.02)
  for (const x of [-5.065, -1.67, 1.67, 5.065]) {
    m.box(ochre, x, 11.252, 0.052, 0.645, 4.468, 0.157)
    m.box(ochre, x, 9.38, 0.077, 0.747, 0.505, 0.194)
    m.box(gold, x, 9.656, 0.084, 0.797, 0.061, 0.215)
  }
  for (const x of [-3.37, 3.37]) windowBay(m, x, -0.02, 9.936, 11.99, 0.515, lime, true)
  roundel(m, 0x232e40, 0, 11.134, 0.006, 0.554, true)
  rim(m, limestone, 0, 11.134, 0.065, 0.55, 0.067, 0.111, true)
  m.box(bronze, 0, 11.134, 0.034, 0.066, 1.104, 0.046)
  m.box(bronze, 0, 11.134, 0.04, 1.104, 0.046, 0.047)
  band(ochre, 11.07, 13.44, 0.207, 0.135)
  band(gold, 11.16, 13.568, 0.078, 0.174)
  band(marble, 11.28, 13.655, 0.108, 0.241)
  band(lime, 11.1, 13.876, 0.348, 0.188)
  band(limestone, 11.32, 14.085, 0.097, 0.287)
  roof(m, 11.49, 35.208, -depth / 2, 14.288, 0.322)
}

function elevations(m: Batch) {
  for (const side of [-1, 1]) {
    m.elevation(side * half, -depth / 2, (side * Math.PI) / 2, () => {
      m.box(stone, 0, -0.19, 0.04, depth - 0.02, 3.02, 0.097)
      m.box(marble, 0, 1.357, 0.068, depth + 0.03, 0.108, 0.167)
      for (let i = 0; i <= 6; i++) {
        const x = (i - 3) * 5.595
        m.box(ochre, x, 4.393, 0.052, 0.64, 5.966, 0.137)
        m.box(limestone, x, 1.516, 0.081, 0.785, 0.25, 0.188)
        m.box(gold, x, 7.116, 0.093, 0.805, 0.153, 0.208)
        if (i < 6) windowBay(m, x + 2.797, 0, 3.14, 5.68, 0.704, ochre)
      }
    })
    m.elevation(side * 5.42, -depth / 2, (side * Math.PI) / 2, () => {
      for (let i = -3; i <= 3; i++) {
        const bottom = Math.abs(i) === 3 ? 9.12 : 10.12
        m.box(ochre, i * 5.595, (13.414 + bottom) / 2, 0.053, 0.583, 13.414 - bottom, 0.113)
      }
      for (const x of [-11.19, -5.595, 0, 5.595, 11.19]) {
        const u = x + 2.797
        roundel(m, 0x36424d, u, 11.789, 0.015, 0.507, true)
        rim(m, limestone, u, 11.789, 0.095, 0.5, 0.092, 0.103, true)
        m.box(bronze, u, 11.789, 0.041, 0.061, 1.016, 0.05)
        m.box(bronze, u, 11.789, 0.052, 1.016, 0.053, 0.05)
      }
    })
  }
  m.elevation(0, -depth, Math.PI, () => {
    m.box(stone, 0, -0.172, 0.043, 19.296, 3.03, 0.116)
    m.box(marble, 0, 1.383, 0.073, 19.406, 0.097, 0.16)
    for (const x of [-9.18, -5.04, 5.04, 9.18]) m.box(ochre, x, 4.397, 0.067, 0.724, 5.971, 0.155)
    for (const x of [-7.21, 7.21]) windowBay(m, x, 0, 3.17, 5.605, 0.665, ochre)
    for (const x of [-5.038, 5.038]) m.box(ochre, x, 11.242, 0.039, 0.642, 4.46, 0.144)
    roundel(m, 0x27313d, 0, 11.343, 0.014, 0.624, true)
    rim(m, limestone, 0, 11.343, 0.083, 0.62, 0.07, 0.115, true)
    m.box(ochre, 0, 4.535, 0.066, 0.141, 2.53, 0.158)
    m.box(ochre, 0, 4.939, 0.072, 1.53, 0.141, 0.167)
  })
}

export function church(height: Height) {
  const group = new THREE.Group()
  group.name = 'Iglesia de San Pedro de Alcántara'
  const [x, z] = churchFront
  const h = height(x + Math.sin(churchYaw) * 3.6, z + Math.cos(churchYaw) * 3.6)
  group.position.set(x, h + 0.142, z)
  group.rotation.y = churchYaw
  const m = new Batch((x, y, z) => [(x + z) / 7.4, 0.375 + y * 0.024])
  approach(m)
  portico(m)
  nave(m)
  elevations(m)
  tower(m)
  const material = finish(churchSurface(), 0.86)
  group.add(m.mesh('Parroquia • templo y torre-pórtico', material))
  return group
}
