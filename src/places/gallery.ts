import { TAU } from '../math.ts'
import { Place, frame, point, shape, type Sculpt } from './model.ts'
import { lineSolids } from './fountains.ts'

const chalk = 0xf1ede0,
  ivory = 0xd7d4c8,
  shade = 0xbebbad

// Both works by Vicente de Espona are on the central island. Their settings
// here use the southern lawn clear of the water, ramp, road and tree crowns.
export function gallery(s: Place) {
  const { stone, near } = s
  function mount(x: number, z: number, angle: number, w: number, d: number) {
    const p = frame(x, z, angle),
      y = s.floor(x, z) + 0.79
    const a: Sculpt = (u, h, v) => point(p(u, v), h + y)
    const block = (u: number, h: number, v: number, width: number, dy: number, depth: number, c: number) =>
      stone.box(...a(u, h, v), width, dy, depth, c, Math.cos(angle), Math.sin(angle))
    block(0, -0.6, 0, w, 1.08, d, 0xa3967e)
    block(0, -0.055, 0, w + 0.143, 0.11, d + 0.13, 0xcbc2ae)
    block(0, -0.39, d * 0.5, 0.502, 0.237, 0.053, 0x5a4934)
    for (const f of [-1, 1]) {
      for (const h of [-0.484, -0.295])
        near.oval(a(f * 0.215, h, d * 0.5 + 0.028), 0.012, 0.012, 0.012, 0xcba560, 5, 3)
    }
    lineSolids(s, p(-(w - d) / 2, 0), p((w - d) / 2, 0), d / 2 + 0.07)
    return a
  }

  // Regreso del Olivar. Across its five-metre frieze a mounted farm worker
  // follows the walkers. In side elevation the two hands meet above the child.
  const a = mount(-83.32, -185.69, -0.286, 5.42, 1.05)
  function walking(u: number, h: number, v: number, child = false) {
    const at: Sculpt = (x, y, z) => a(u + h * x, h * y, v + h * z)
    for (const side of [-1, 1]) {
      stone.rod(at(0.132 * side, 0.006, 0.041 * side), at(0, 0.45, 0.032 * side), 0.027 * h, ivory, 7, 0.063 * h)
      stone.oval(at(0.127 * side - 0.026, 0.022, 0.041 * side), 0.067 * h, 0.025 * h, 0.039 * h, chalk, 7, 4)
    }
    shape(
      stone,
      at,
      [
        [child ? 0.37 : 0.168, child ? 0.098 : 0.156, 0.086, 0, 0.047],
        [0.435, 0.119, 0.084, 0, 0.024],
        [0.566, 0.081, 0.064],
        [0.77, 0.087, 0.106, 0, -0.051],
        [0.804, 0.038, 0.059, 0, -0.051],
      ],
      chalk,
    )
    stone.rod(at(-0.049, 0.768, 0), at(-0.079, 0.906, 0), 0.038 * h, ivory)
    stone.oval(at(-0.086, 0.916, 0), 0.066 * h, 0.089 * h, 0.061 * h, chalk)
    if (!child) stone.oval(at(-0.026, 0.951, 0), 0.053 * h, 0.054 * h, 0.049 * h, ivory, 7, 4)
    return at
  }
  const link = (p: ReturnType<Sculpt>, q: ReturnType<Sculpt>, r: number) => stone.rod(p, q, r, ivory, 7, r * 0.81)
  const first = walking(-1.945, 1.822, 0.115)
  const second = walking(-1.158, 1.673, -0.103)
  const child = walking(-0.542, 1.042, 0.039, true)
  for (const person of [first, second]) {
    link(person(-0.054, 0.763, 0.081), person(-0.164, 0.608, 0.099), 0.062)
    link(person(-0.164, 0.608, 0.099), person(-0.207, 0.437, 0.094), 0.049)
  }
  link(first(-0.03, 0.75, -0.062), first(0.157, 0.473, -0.065), 0.053)
  const hand = a(-0.813, 0.955, -0.048)
  link(second(-0.031, 0.73, -0.087), hand, 0.057)
  link(child(-0.035, 0.763, -0.058), hand, 0.043)
  link(child(-0.033, 0.754, 0.092), child(0.126, 0.44, 0.109), 0.038)
  stone.oval(first(-0.116, 0.993, 0), 0.326, 0.123, 0.195, shade)
  stone.oval(first(-0.118, 1.056, 0), 0.34, 0.038, 0.217, chalk, 10, 4)

  // Tapered neck and muzzle, ears, staggered legs, rider and reins.
  const horse: Sculpt = (u, h, v) => a(1.28 + u, h, v)
  shape(
    stone,
    horse,
    [
      [0.854, 0.484, 0.121],
      [0.923, 0.752, 0.209],
      [1.117, 0.805, 0.236],
      [1.276, 0.734, 0.171],
      [1.324, 0.567, 0.104],
    ],
    ivory,
  )
  for (const f of [-1, 1]) {
    for (const side of [-1, 1]) {
      const knee = horse(0.546 * f + side * 0.149, 0.48, side * 0.148)
      stone.rod(horse(0.565 * f, 1.104, side * 0.123), knee, 0.134, ivory, 8, 0.069)
      stone.rod(knee, horse(0.491 * f + side * 0.251, -0.005, side * 0.167), 0.069, chalk, 7, 0.045)
    }
    stone.rod(horse(-0.875, 1.57, 0.065 * f), horse(-0.901, 1.827, 0.103 * f), 0.051, ivory, 6, 0.007)
    near.rod(horse(-1.038, 1.44, 0.094 * f), horse(-0.411, 1.622, 0.128 * f), 0.012, shade, 5)
  }
  stone.rod(horse(-0.48, 1.075, 0), horse(-0.875, 1.591, 0), 0.248, chalk, 9, 0.121)
  stone.rod(horse(-0.879, 1.562, 0), horse(-1.218, 1.339, 0), 0.159, chalk, 9, 0.094)
  stone.oval(horse(-1.213, 1.34, 0), 0.096, 0.095, 0.094, ivory, 7, 4)
  stone.rod(horse(0.69, 1.17, 0), horse(1.164, 0.491, 0), 0.091, shade, 7, 0.039)
  shape(
    stone,
    horse,
    [
      [1.173, 0.267, 0.194],
      [1.553, 0.14, 0.147],
      [1.951, 0.145, 0.186, 0, -0.126],
      [2.069, 0.069, 0.063, 0, -0.153],
    ],
    chalk,
  )
  stone.oval(horse(-0.175, 2.199, 0), 0.121, 0.198, 0.113, ivory)
  for (const f of [-1, 1]) {
    link(horse(-0.167, 1.905, 0.129 * f), horse(-0.411, 1.622, 0.128 * f), 0.076)
    link(horse(0.081, 1.406, 0.086 * f), horse(-0.266, 1.135, 0.226 * f), 0.107)
    link(horse(-0.266, 1.135, 0.226 * f), horse(-0.223, 0.699, 0.229 * f), 0.085)
  }

  // Mater-Huevo. A swept, hollow form curled over the smaller oval.
  const p = mount(-69.7, -193.46, -0.718, 2.16, 1.45)
  const section = (i: number) => {
    const t = (TAU * i) / 32
    const u = Math.sin(t) * (0.718 - 0.137 * Math.cos(t)) - 0.151 * Math.cos(t)
    const y = 1.103 + 0.935 * Math.cos(t)
    const thickness = 0.206 - 0.082 * Math.cos(t) - 0.044 * Math.sin(t)
    const ids = []
    for (let j = 0; j < 10; j++) {
      const k = (TAU * j) / 10,
        offset = thickness * Math.cos(k)
      ids.push(
        stone.vertex(
          p(
            u + offset * Math.sin(t),
            y + offset * Math.cos(t),
            0.13 * Math.sin(t) + Math.sin(k) * (thickness + 0.17),
          ),
          chalk,
        ),
      )
    }
    return ids
  }
  const bands = Array.from({ length: 32 }, (_, i) => section(i))
  for (let i = 0; i < 32; i++) {
    const u = bands[i],
      v = bands[(i + 1) % 32]
    for (let j = 0; j < 10; j++) {
      const k = (j + 1) % 10
      stone.triangle(u[j], v[j], v[k])
      stone.triangle(u[j], v[k], u[k])
    }
  }
  stone.oval(p(-0.089, 2.178, -0.023), 0.204, 0.335, 0.189, ivory, 12, 8)
  stone.oval(p(0.022, 0.846, 0.069), 0.353, 0.498, 0.361, ivory, 12, 9)
  stone.oval(p(0.154, 1.369, 0.049), 0.164, 0.183, 0.147, chalk)
}

// OSM way 483591763 is tagged as a sculpture as well as a building. Keep
// its slim, folded plan and twin tapering ends. Elevation and finish are
// inferred, and there is no evidence here for another town name sign.
export function boulevardRelief(s: Place) {
  const p = frame(-320.8, -6.8, -0.66)
  const belt = [
    [-12.93, -0.1, -0.1, 0.19],
    [-9.87, -1.34, -0.067, 1.08],
    [-7.2, -1.23, -0.045, 1.27],
    [-4.22, -2.24, -0.928, 2.22],
    [-4.1, -1.05, -0.075, 1.92],
    [-1.21, -1.13, -0.137, 1.86],
    [-1.18, -2.086, -0.143, 2.46],
    [1.67, -2.18, -0.199, 2.45],
    [1.74, -1.145, -0.202, 1.86],
    [4.56, -1.16, -0.266, 1.91],
    [4.72, -1.94, -0.862, 2.22],
    [7.58, -0.961, -0.027, 1.27],
    [10, -0.98, -0.01, 1.08],
    [13, 0, 0, 0.19],
  ]
  const { stone, near } = s
  for (let i = 0; i < belt.length - 1; i++) {
    const [u, r, f, h] = belt[i],
      [v, rr, ff, hh] = belt[i + 1]
    const a = (z: number, y: number) => s.surface(p(u, z), y)
    const b = (z: number, y: number) => s.surface(p(v, z), y)
    const tint = i % 2 === 0 ? 0x7d5341 : 0xa46745
    for (const [z, zz] of [
      [r, rr],
      [f, ff],
    ]) {
      stone.quad(a(z, -0.19), b(zz, -0.19), b(zz, 0.175), a(z, 0.175), 0x827668)
      stone.quad(a(z, 0.175), b(zz, 0.175), b(zz, hh), a(z, h), tint)
      near.rod(a(z, h), b(zz, hh), 0.026, 0xcd865c, 5)
    }
    if (f === r) stone.tri(a(r, h), b(rr, hh), b(ff, hh), 0xb27653)
    else if (ff === rr) stone.tri(a(r, h), b(rr, hh), a(f, h), 0xb27653)
    else stone.quad(a(r, h), b(rr, hh), b(ff, hh), a(f, h), 0xb27653)
    lineSolids(s, p(u, (r + f) / 2), p(v, (rr + ff) / 2), i === 6 ? 0.93 : 0.47)
  }
}
