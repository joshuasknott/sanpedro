import { random, TAU } from '../math.ts'
import { bar, frame, tri } from './site.ts'
import type { P, Site } from './site.ts'
import type { V } from '../world/batch.ts'
import { fence, marker, remains } from './enclosures.ts'

function immersion(site: Site) {
  const x = -6.71,
    z = -5.29,
    floor = site.ground(x, z)
  const { main, fine, veil } = site
  // Approximate the four lobes of the fish/cross and the two opposed flights.
  // The shared ground cannot be cut, so the inner surfaces descend to grade.
  const edge = (i: number, y: number, extra = 0): V => {
    const t = (i * TAU) / 48,
      a = Math.cos(t),
      b = Math.sin(t)
    const r = 0.72 + 0.78 * a ** 10 + 0.48 * b ** 10 + extra
    return [x + r * a, floor + y, z + r * b]
  }
  for (let i = 0; i < 48; i++) {
    tri(main, [x, floor + 0.092, z], edge(i, 0.092), edge(i + 1, 0.092), 0x564a3a)
    main.quad(edge(i, 0.092), edge(i + 1, 0.092), edge(i + 1, 0.63), edge(i, 0.63), 0xac936e, 1, 1, 0, 0, 0.37, 1)
    main.quad(edge(i, 0.63), edge(i + 1, 0.63), edge(i + 1, 0.62, 0.32), edge(i, 0.62, 0.32), 0xe0ccab)
    site.stone.quad(
      edge(i, 0.62, 0.32),
      edge(i + 1, 0.62, 0.32),
      edge(i + 1, -0.18, 0.39),
      edge(i, -0.18, 0.39),
      0xc7ab85,
      0.054,
      0.28,
      i * 0.054,
      0.51,
    )
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const h = 0.12 * (i + 1)
      main.box(x + side * (0.72 + i * 0.211), floor + 0.095 + h / 2, z, 0.22, h, 0.67, 0xb7a180)
    }
  const cover: P[] = [
    [-1.88, -0.61],
    [-0.86, -1.47],
    [0.86, -1.47],
    [1.88, -0.61],
    [1.88, 0.61],
    [0.86, 1.47],
    [-0.86, 1.47],
    [-1.88, 0.61],
  ]
  for (let i = 0; i < 8; i++) {
    const corner = (k: number): V => [x + cover[k % 8][0], floor + 0.84, z + cover[k % 8][1]]
    const p = corner(i),
      q = corner(i + 1)
    tri(veil, [x, floor + 0.84, z], p, q, 0xa7c8cf)
    bar(fine, p, q, 0.035, 0x889696)
    fine.box(p[0], floor + 0.38, p[2], 0.025, 1.01, 0.025, 0x554c41)
  }
  site.solid(x, z, 1.52)
}

function necropolis(site: Site) {
  const { main, fine } = site
  const rand = random(2011)
  // Representative stepped rows of cists with different cover treatments.
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++)
      for (let j = 0; j < 6; j++) {
        if ((k === 0 && j === 2) || rand() < 0.13) continue
        const x = -7.9 + j * 2.72 + (k % 2) * 0.63,
          z = side * (8.06 + k * 1.26)
        const len = 0.68 + rand() * 0.41,
          width = 0.28 + rand() * 0.093
        const f = frame(x, z, (rand() - 0.5) * 0.21)
        const y = site.ground(x, z) + 0.085
        const corner = (sx: number, sz: number, h: number) => f(sx * len, y + h, sz * width * (1 + sx * 0.12))
        main.quad(corner(-1, -1, 0), corner(-1, 1, 0), corner(1, 1, 0), corner(1, -1, 0), 0x6e5845)
        for (const s of [-1, 1]) {
          bar(main, corner(-1, s, 0.06), corner(1, s, 0.06), 0.13, 0xb0977f)
          bar(main, corner(s, -1, 0.06), corner(s, 1, 0.06), 0.14, 0x958473)
        }
        const count = rand() < 0.28 ? 4 : Math.floor(rand() * 3)
        for (let a = 0; a < count; a++) {
          const u = a * 0.5 - 1
          fine.quad(
            corner(u, -1, 0.14),
            corner(u + 0.47, -1, 0.14),
            corner(u + 0.47, 1, 0.14),
            corner(u, 1, 0.14),
            a % 3 === 2 ? 0xb87858 : 0xb9a58d,
          )
        }
      }
  }
}

function deck(site: Site, from: P, to: P, low: number, high: number) {
  const { main, fine } = site
  const len = Math.hypot(to[0] - from[0], to[1] - from[1])
  const f = frame(...from, Math.atan2(to[1] - from[1], to[0] - from[0]))
  const y = (u: number) => low + ((high - low) * u) / len
  const n = Math.ceil(len / 0.188)
  for (let i = 0; i < n; i++) {
    const a = (i * len) / n,
      b = ((i + 1) * len) / n
    main.quad(
      f(a, y(a), -0.99),
      f(a, y(a), 0.99),
      f(b, y(b), 0.99),
      f(b, y(b), -0.99),
      [0x8d694d, 0x937156, 0x81614b, 0x87664c][i % 4],
    )
    fine.quad(
      f(a, y(a) + 0.008, -0.99),
      f(a, y(a) + 0.008, 0.99),
      f(a + 0.014, y(a) + 0.008, 0.99),
      f(a + 0.014, y(a) + 0.008, -0.99),
      0x4d4034,
    )
  }
  for (const s of [-1, 1]) {
    const d = s * 0.93
    bar(main, f(0, low - 0.081, d), f(len, high - 0.081, d), 0.18, 0x76533e)
    bar(main, f(0, low + 1.02, d), f(len, high + 1.02, d), 0.074, 0x71503d)
    for (let k = 1; k <= 3; k++) bar(fine, f(0, low + k * 0.254, d), f(len, high + k * 0.254, d), 0.022, 0x594e43)
    const count = Math.ceil(len / 1.79)
    for (let i = 0; i <= count; i++) {
      const u = (len * i) / count,
        [x, , z] = f(u, 0, d)
      const foot = site.ground(x, z) - 0.08
      bar(main, [x, foot, z], f(u, y(u) + 1.04, d), 0.088, 0x604534)
    }
  }
  site.barrier(from, to, 0.93)
}

export function basilica(site: Site) {
  const { stone, main } = site
  const rand = random(285596012)
  // Two side atria. The northern and southern walls stop at their entrances.
  for (const s of [-1, 1]) {
    const v = s * 12.42
    remains(site, [-9.2, v], [-1.64, v], s > 0 ? 0.46 : 0.78)
    remains(site, [0.63, v], [9.2, v], 0.54)
    remains(site, [-9.2, 7.07 * s], [-1.52, 7.07 * s], 0.77)
    remains(site, [0.78, 7.07 * s], [9.2, 7.07 * s], 0.99)
    remains(site, [-9.2, 2.79 * s], [-5.08, 2.79 * s], 1.06)
    remains(site, [6.19, 2.79 * s], [9.2, 2.79 * s], 0.71)
    remains(site, [-4.02, 2.79 * s], [-4.02, 5.39 * s], 0.85)
    for (const x of [-9.2, 9.2]) remains(site, [x, 2.79 * s], [x, v], 0.56 + rand() * 0.49)
    // Interrupted lines of piers separate the nave from the two side aisles.
    for (const x of [-3.91, -1.18, 1.76, 4.32]) {
      const z = 2.73 * s
      const h = 0.43 + rand() * 0.79
      const y = site.ground(x, z)
      stone.box(x, y + (h - 0.18) / 2, z, 0.86, h + 0.18, 0.84, 0xc4ae93)
      main.box(x, y + h, z, 0.88, 0.127, 0.82, 0xb69d80)
      site.solid(x, z, 0.51)
    }
    // Paired apses set within the outer rectangle. The western one adjoins the font.
    for (let i = 0; i < 15; i++) {
      const p = (j: number): P => [
        s * (6.19 + 2.67 * Math.sin((j * Math.PI) / 15)),
        2.79 * Math.cos((j * Math.PI) / 15),
      ]
      remains(site, p(i), p(i + 1), (s === 1 ? 0.49 : 0.98) + rand() * 0.19, 0.59)
    }
    remains(site, [s * 6.19, -2.79], [s * 6.19, -1.17], 0.57)
    remains(site, [s * 6.19, 1.17], [s * 6.19, 2.79], 0.73)
  }
  // Short masonry courses and fragments outside the west end.
  remains(site, [-10.9, -8.62], [-10.9, 7.53], 0.39, 0.42)
  remains(site, [-10.9, 7.53], [-9.2, 7.53], 0.43, 0.42)
  remains(site, [-7.9, 4.21], [-5.6, 4.21], 0.41, 0.43)
  remains(site, [4.38, -7.17], [4.38, -5.62], 0.39, 0.38)
  for (let i = 0; i < 105; i++) {
    const x = (rand() - 0.5) * 19.8,
      z = (rand() - 0.5) * 23.2
    if (Math.abs(z) < 2.32 || (x < -4 && z < 0)) continue
    const r = 0.052 + rand() * 0.11
    site.fine.cylinder(x, site.ground(x, z) - 0.08, z, r * 1.5, r, r + 0.056, 6, i % 2 ? 0x9c856d : 0x876b54)
  }
  necropolis(site)
  immersion(site)
  // Access ramp and lookout on the eastern side, clear of surviving masonry.
  deck(site, [15.8, -14.2], [15.8, -5.1], site.ground(15.8, -14.2) + 0.11, 0.68)
  deck(site, [15.8, -5.1], [15.8, 5.31], 0.68, 0.68)
  marker(site, 12.65, -6.32, Math.PI / 2, 1)
  // Rotated OSM enclosure. The gap faces Calle de los Eucaliptos.
  const fenceLine: P[] = [
    [-22.4, -27.4],
    [-64.2, 11.4],
    [-59, 15.3],
    [-53.5, 20.6],
    [-48.6, 29.2],
    [-0.5, 31.2],
    [23.5, 8.9],
    [28.9, 3.5],
    [33.6, -2.1],
    [36.4, -7.3],
    [37.7, -14],
    [35.7, -19.7],
    [31.5, -24.2],
    [26.1, -26.4],
    [21.2, -26.3],
    [15.4, -25.4],
    [11.4, -24],
    [-4.9, -43.6],
    [-19.8, -29.9],
  ]
  for (let i = 1; i < fenceLine.length; i++) fence(site, fenceLine[i - 1], fenceLine[i], false)
  marker(site, -17.93, -30.41, Math.PI - 0.74, 1)
}
