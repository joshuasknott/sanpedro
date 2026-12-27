import { bar, frame, tri, type Site } from '../heritage/site.ts'
import { mix, random, TAU } from '../math.ts'
import type { V } from '../world/batch.ts'
import { floor } from './rubber.ts'
import { benches } from './sites.ts'

// Light aggregate up to the existing path. The join is below the rubber
// edge, with a slight overlap onto the rendered footway to avoid cracks.
function paving(site: Site) {
  const rand = random(711)
  const stone = [0xd6c7ac, 0xd1c0a4, 0xd7c8b0, 0xcfbfa8]
  const point = (x: number, z: number): V => [x, site.ground(x, z) + 0.018, z]
  function strip(cols: number, rows: number, at: (u: number, v: number) => V) {
    for (let i = 0; i < cols; i++) {
      const a = i / cols,
        b = (i + 1) / cols
      for (let j = 0; j < rows; j++) {
        const c = j / rows,
          d = (j + 1) / rows
        site.main.quad(at(a, c), at(a, d), at(b, d), at(b, c), stone[Math.floor(rand() * 4)])
      }
    }
  }
  strip(17, 2, (u, v) => {
    const x = mix(-6.7, 5.8, u)
    return point(x, mix(4.56 - 0.22 * u, 5.44 + 0.62 * u, v))
  })
  strip(5, 13, (u, v) => {
    const z = mix(-4.8 + 1.19 * u, 6.06 - 0.31 * u, v)
    return point(mix(Math.max(5.8, 6.78 - 0.111 * (z + 4.85)), 9.87, u), z)
  })
  for (const x of benches) {
    strip(4, 3, (u, v) => point(x - 1.34 + 2.68 * u, mix(6.91 + 0.072 * x, 9.33, v)))
  }
}

function seats(site: Site) {
  const { main, fine } = site
  for (const x of benches) {
    const z = 8.64,
      y = site.ground(x, z) + 0.019
    const iron = 0x374d48
    // Slatted seats and raked backs face across the path into the play area.
    for (let j = 0; j < 5; j++) {
      const tint = [0x98633f, 0xab7950, 0x995f39, 0xb27b4b, 0xa56943][j]
      main.box(x, y + 0.438, z - 0.208 + j * 0.104, 1.93, 0.045, 0.093, tint)
      if (j < 3) main.box(x, y + 0.584 + j * 0.119, z + 0.225 + j * 0.019, 1.93, 0.108, 0.04, tint)
    }
    for (const s of [-1, 1]) {
      const u = x + s * 0.731
      main.box(u, y + 0.39, z, 0.07, 0.069, 0.54, iron)
      for (const d of [-0.18, 0.18]) {
        main.box(u, y + 0.177, z + d, 0.067, 0.45, 0.075, iron)
        fine.box(u, site.ground(u, z + d) + 0.03, z + d, 0.123, 0.027, 0.13, iron)
      }
      bar(main, [u, y + 0.38, z + 0.23], [u, y + 0.87, z + 0.308], 0.054, iron)
      bar(fine, [u, y + 0.417, z - 0.181], [u, y + 0.656, z - 0.22], 0.044, iron)
      fine.box(u, y + 0.654, z + 0.02, 0.058, 0.037, 0.49, iron)
    }
    site.barrier([x - 0.74, z], [x + 0.74, z], 0.305)
  }
}

// The clipped evergreen screen follows Calle 4 behind the swing. A shaded
// core survives the detail cutoff, with individual sprays only at close range.
function hedge(site: Site) {
  const rand = random(1704)
  const z = (x: number) => -5.02 - 0.041 * x
  for (let i = 0; i <= 23; i++) {
    const x = -5.82 + i * 0.55
    const y = site.ground(x, z(x))
    const height = 1.12 + rand() * 0.23
    const tint = [0x476638, 0x415e37, 0x526e3c, 0x466339][i % 4]
    const ring = (j: number, r: number, up: number): V => {
      const a = (j * TAU) / 7
      return [x + r * Math.sin(a), y + up, z(x) + r * Math.cos(a)]
    }
    for (let j = 0; j < 7; j++) {
      const a = ring(j, 0.49, height - 0.18),
        b = ring(j + 1, 0.49, height - 0.18)
      site.main.quad(ring(j, 0.31, -0.04), ring(j + 1, 0.31, -0.04), b, a, tint, 1, 1, 0, 0, 0.36, 1)
      tri(site.main, a, b, [x, y + height, z(x)], tint)
      for (let k = 0; k < 3; k++) {
        const p = j + rand(),
          h = height * (0.22 + rand() * 0.72)
        const leaf = rand() > 0.6 ? 0x758d46 : 0x536e3b
        tri(site.fine, ring(p - 0.21, 0.41, h - 0.19), ring(p + 0.24, 0.43, h), ring(p, 0.59, h + 0.19), leaf)
      }
    }
  }
  site.barrier([-5.82, z(-5.82)], [6.83, z(6.83)], 0.34)
}

function light(site: Site) {
  const { main, fine } = site
  const x = -3.65,
    z = 4.08,
    y = floor(site, x, z)
  main.cylinder(x, y - 0.02, z, 0.073, 0.042, 3.96, 10, 0x9ca5a7)
  main.cylinder(x, y, z, 0.126, 0.085, 0.35, 9, 0x646f73)
  bar(main, [x, y + 3.9, z], [x, y + 4.05, z - 0.39], 0.076, 0x8f999d)
  main.cylinder(x, y + 3.956, z - 0.39, 0.273, 0.132, 0.14, 14, 0x637178)
  main.cylinder(x, y + 3.931, z - 0.39, 0.214, 0.221, 0.028, 12, 0xf5e6be)
  site.solid(x, z, 0.118)
  const sign = frame(x, z, 0.32)
  const board = (h: number, d: number, width: number, height: number, tint: number) =>
    fine.box(...sign(0, y + h, d), width, height, 0.012, tint, Math.cos(0.32), Math.sin(0.32))
  board(2.31, 0.086, 0.484, 0.735, 0x377554)
  board(2.39, 0.1, 0.431, 0.471, 0xf2efd7)
  for (let i = 0; i < 5; i++) board(2.24 + i * 0.074, 0.113, i === 4 ? 0.223 : 0.336, 0.016, 0x557b60)
  for (const u of [-0.14, 0, 0.14]) {
    fine.box(...sign(u, y + 2.052, 0.101), 0.096, 0.096, 0.014, 0xf2efd7, Math.cos(0.32), Math.sin(0.32))
  }
}

export function garden(site: Site) {
  paving(site)
  seats(site)
  hedge(site)
  light(site)
}
