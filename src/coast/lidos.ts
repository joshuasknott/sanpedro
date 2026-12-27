import { random, TAU } from '../math.ts'
import { registerDeck } from '../walker/decks.ts'
import type { V } from '../world/batch.ts'
import type { Model, Site } from './model.ts'

const teak = 0x98734e,
  bone = 0xebe3d5
const shades = [0xfff6e0, 0xedd4ae, 0xf4e4c9, 0xf0dcc9, 0xffefd9]
const beachTowels = [0x419697, 0xb4503b, 0xd59a43, 0x416579, 0x769698]

function lounger(s: Site, cloth: number, back: number, towel: number) {
  const joint = -0.27
  const y = (z: number) => 0.34 + Math.max(0, joint - z) * back
  const p = (x: number, z: number, h = 0): V => s.at(x, y(z) + h, z)
  for (const z of [-0.56, 0.06, 0.68]) s.hit(0, z, 0.34)
  s.shadow(0, 0, 1.36, 2.75)
  s.draw(
    (m) => {
      for (const [a, b] of [
        [0.99, joint],
        [joint, -0.91],
      ]) {
        m.panel('canvas', p(-0.32, a), p(0.32, a), p(0.32, b), p(-0.32, b), cloth, 1, 0.87)
        for (const x of [-0.34, 0.34]) m.rail(p(x, a, -0.025), p(x, b, -0.025), 0.045, teak, 0.067)
      }
      for (const z of [0.78, -0.24]) {
        // One shaded leg with a slight rake at each corner.
        for (const x of [-0.29, 0.29]) m.rail(s.floor(x, -0.03, z + 0.05), p(x, z, -0.032), 0.048, teak)
      }
    },
    (m) => {
      for (const x of [-0.33, 0.33]) {
        m.rail(p(x, -0.72, -0.03), s.at(x, 0.26, -0.69), 0.029, 0x926b43)
        m.rail(s.at(x, 0.26, -0.69), p(x, joint, -0.035), 0.044, teak)
      }
      for (const z of [-0.91, joint, 0.99]) m.rail(p(-0.36, z, -0.023), p(0.36, z, -0.023), 0.044, teak)
      m.rail(p(-0.26, -0.79, 0.04), p(0.26, -0.79, 0.04), 0.129, bone, 0.083, true)
      if (towel) {
        const fabric = (z: number, end: number, color: number, lift: number) => {
          m.panel('canvas', p(-0.28, z, lift), p(0.29, z, lift), p(0.29, end, lift), p(-0.28, end, lift), color)
        }
        fabric(1.01, 0.27, towel, 0.009)
        for (const z of [0.36, 0.42, 0.91]) fabric(z, z - 0.024, 0xfaf4d7, 0.013)
        m.quad(
          s.at(-0.28, 0.19, 1.027),
          s.at(0.29, 0.157, 1.016),
          p(0.29, 1.01, 0.009),
          p(-0.28, 1.01, 0.009),
          towel,
        )
      }
    },
  )
}

function thatch(s: Site, rng: () => number) {
  const h = 2.68 + 0.13 * rng(),
    radius = 1.26 + 0.09 * rng()
  const tint = shades[Math.floor(rng() * shades.length)],
    phase = rng() * TAU
  const layer = rng() * 0.041
  const ribs = 16
  const ring = (i: number, r: number, drop: number): V => {
    const t = phase + (i * TAU) / ribs
    const width = r * radius * (1 + 0.014 * Math.sin(t * 5))
    return s.at(width * Math.sin(t), h - drop - r * Math.cos(t * 7) * 0.024, width * Math.cos(t))
  }
  s.hit(0, 0, 0.09)
  s.shadow(0, 0, 3.6, 3.6)
  s.draw(
    (m) => {
      m.cylinder(...s.at(0, -0.055, 0), 0.058, 0.048, h + 0.127, 7, 0x95734b)
      m.cylinder(...s.at(0, h - 0.023, 0), 0.17, 0.083, 0.115, 7, 0x8b693f)
      // The thatch bends down at the last batten and breaks into an uneven
      // fringe. The grain runs down the pitch on both sides of the skirt.
      const profile = [
        [1.02, 0.85, 0],
        [0.965, 0.57, 0.266],
        [0.63, 0.273, 0.63],
        [0.079, 0, 1],
      ]
      m.skin = 'straw'
      for (let j = 1; j < profile.length; j++) {
        const [r0, d0, v0] = profile[j - 1],
          [r1, d1, v1] = profile[j]
        for (let i = 0; i < ribs; i++) {
          m.quad(
            ring(i, r0, d0),
            ring(i + 1, r0, d0),
            ring(i + 1, r1, d1),
            ring(i, r1, d1),
            tint,
            1 / ribs,
            v1 - v0,
            i / ribs,
            v0,
            0.78 + v0 * 0.25,
            0.78 + v1 * 0.25,
          )
        }
      }
      m.skin = 'paint'
    },
    (m) => {
      // Loose overlapping fibres hang clear of the lower skirt.
      m.skin = 'straw'
      for (let i = 0; i < ribs; i++) {
        const drop = (j: number) => 0.708 + 0.055 * Math.sin((j * TAU * 3) / ribs + phase) + layer
        m.quad(
          ring(i, 1.061, drop(i)),
          ring(i + 1, 1.061, drop(i + 1)),
          ring(i + 1, 0.942, 0.52),
          ring(i, 0.942, 0.52),
          tint,
          1 / 8,
          0.25,
          (i % 8) / 8,
          0,
          0.78,
        )
      }
      m.skin = 'paint'
      for (let i = 0; i < ribs; i += 2) m.rail(s.at(0, h - 0.18, 0), ring(i, 0.96, 0.613), 0.033, 0x745136)
      m.cylinder(...s.at(0, h - 0.265, 0), 0.073, 0.083, 0.14, 8, 0x705132)
      m.cylinder(...s.at(0, 0.6, 0), 0.215, 0.215, 0.03, 10, 0xc29b6a)
    },
  )
}

export function beds(s: Site, across: number, rows: number, cloth: number, seed: number) {
  const rng = random(seed)
  for (let row = 0; row < rows; row++)
    for (let i = 0; i < across; i++) {
      const u = 3.83 * (i - (across - 1) / 2) + rng() * 0.18 + row * 0.24
      const v = 4.25 * (row - (rows - 1) / 2) + rng() * 0.24
      const place = s.offset(u, v, rng() * 0.08 - 0.04)
      thatch(place, rng)
      for (const side of [-1, 1]) {
        const towel = rng() < 0.27 ? beachTowels[Math.floor(rng() * beachTowels.length)] : 0
        lounger(
          place.offset(side * (0.66 + rng() * 0.12), 0.29 + rng() * 0.42, (rng() - 0.5) * 0.26),
          cloth,
          0.36 + rng() * 0.57,
          towel,
        )
      }
    }
}

type Bar = 'sol' | 'guayaba' | 'pesquera' | 'abrevadero' | 'hawaii'

export function terrace(s: Site, label: Bar, accent: number) {
  const a = 4.4,
    d = 2.25
  registerDeck(s, a, -d, d)
  const floor = Math.max(...[-a, a].flatMap((x) => [-d, d].map((z) => s.floor(x, 0, z)[1]))) + 0.055 - s.y
  const p = (x: number, y: number, z: number) => s.at(x, y + floor, z)
  const tables = [-3.22, -1.12, 1.16, 3.17]
  const post = label === 'guayaba' || label === 'hawaii' ? 0x855b3b : 0xe7dcc8
  for (const x of tables) s.hit(x, 0, 0.93)
  for (const x of [-a, 0, a]) for (const z of [-d, d]) s.hit(x, z, 0.105)
  s.shadow(0, 0, 11, 7.6)
  s.draw(
    (m) => {
      for (const side of [-1, 1]) {
        const z = side * d,
          x = side * a
        m.panel('grain', s.floor(-a, -0.06, z), s.floor(a, -0.06, z), p(a, 0, z), p(-a, 0, z), teak)
        m.panel('grain', s.floor(x, -0.06, -d), s.floor(x, -0.06, d), p(x, 0, d), p(x, 0, -d), teak)
        m.rail(p(-a - 0.13, 2.68, z), p(a + 0.13, 2.68, z), 0.14, post, 0.2, true)
        for (const u of [-a, 0, a]) m.rail(p(u, -0.025, z), p(u, 2.64, z), 0.145, post)
        const sign = side * (d + 0.282)
        const w = (label === 'sol' ? 1.16 : 1.65) * side
        s.box(m, 0, floor + 2.54, sign, Math.abs(w) * 2 + 0.1, 0.69, 0.105, 0x654831, true)
        const f = sign + side * 0.055
        m.panel(label, p(-w, 2.24, f), p(w, 2.24, f), p(w, 2.84, f), p(-w, 2.84, f))
      }
      for (let i = 0; i < 3; i++) {
        const x = -a + i * ((2 * a) / 3),
          r = x + (2 * a) / 3
        for (const z of [0, d]) m.panel('planks', p(x, 0, z), p(r, 0, z), p(r, 0, z - d), p(x, 0, z - d), 0xdbc5ac)
      }
      // Alternating fabric widths hang across a timber frame. The little
      // canvas scallops and sagging spans also shape the cast shadow.
      for (let i = 0; i < 18; i++) {
        const x = (i - 9) * 0.505,
          r = x + 0.505
        const color = i % 3 === 0 ? accent : 0xfff5dc
        for (const side of [-1, 1]) {
          const e = 2.48 * side,
            lip = 2.59 - 0.06 * (i % 2)
          const b = (x: number, z: number) => p(x, 2.88 + 0.22 * (1 - Math.abs(z) / 2.48) ** 2, z)
          m.panel('canvas', b(x, e), b(r, e), b(r, e / 2), b(x, e / 2), color)
          m.panel('canvas', b(x, e / 2), b(r, e / 2), b(r, 0), b(x, 0), color)
          m.panel('canvas', p(x, lip, e), p(r, lip, e), b(r, e), b(x, e), color, 0.85)
        }
      }
      for (const x of tables) {
        m.cylinder(...p(x, 0, 0), 0.091, 0.061, 0.73, 6, 0x584432)
        m.cylinder(...p(x, 0.71, 0), 0.485, 0.49, 0.063, 12, 0xe9cda5)
        for (const z of [-0.71, 0.71]) {
          s.box(m, x, floor + 0.45, z, 0.46, 0.052, 0.44, 0xb5986a)
          const end = z * 1.32
          m.panel(
            'canvas',
            p(x - 0.23, 0.56, end),
            p(x + 0.23, 0.56, end),
            p(x + 0.23, 0.85, end * 1.05),
            p(x - 0.23, 0.85, end * 1.05),
            accent,
          )
        }
      }
    },
    (m) => {
      if (label === 'guayaba' || label === 'hawaii') {
        // A weathered slatted windbreak on the short western face.
        for (const y of [0.21, 1.13]) m.rail(p(-a, y, -d), p(-a, y, d), 0.068, teak)
        for (let i = 0; i < 23; i++) {
          const z = -2.045 + i * 0.186
          m.skin = 'grain'
          m.rail(p(-a + 0.058, 0.04, z), p(-a + 0.058, 1.192, z), 0.131, i % 2 ? 0xba9269 : 0xb88b66, 0.052, true)
          m.skin = 'paint'
        }
      } else {
        // Linen tied at the front corners. Each fold has its own normal.
        for (const k of [-1, 1]) {
          const drape = (i: number, h: number, w: number) =>
            p(k * (a - (w * i) / 8), h, d + 0.095 + Math.sin(i * 2.3) * 0.067)
          for (let j = 0; j < 8; j++) {
            m.panel(
              'canvas',
              drape(j, 1.29, 0.154),
              drape(j + 1, 1.29, 0.154),
              drape(j + 1, 2.689, 0.742),
              drape(j, 2.689, 0.742),
              0xfff3de,
            )
            m.panel(
              'canvas',
              drape(j, 0.158, 0.383),
              drape(j + 1, 0.158, 0.383),
              drape(j + 1, 1.29, 0.154),
              drape(j, 1.29, 0.154),
              0xfff3de,
            )
          }
          s.box(m, k * (a - 0.061), floor + 1.296, d + 0.069, 0.263, 0.104, 0.21, accent)
        }
      }
      m.rail(p(-4.56, 3.02, 0), p(4.56, 3.02, 0), 0.12, post, 0.14, true)
      for (const x of [-a, -2.2, 0, 2.2, a])
        for (const side of [-1, 1]) {
          m.rail(p(x, 2.77, side * 2.43), p(x, 2.985, 0), 0.095, post, 0.115, true)
          if (Math.abs(x) === a) m.rail(p(x, 2, side * d), p(x, 2.81, side * 1.49), 0.095, post)
        }
      for (const x of tables) {
        m.cylinder(...p(x, 0.77, 0), 0.06, 0.05, 0.144, 7, accent)
        for (const side of [-1, 1]) {
          m.cylinder(...p(x, 0.773, 0.317 * side), 0.089, 0.11, 0.019, 9, 0xf6f4e9)
          for (const u of [x - 0.2, x + 0.2]) {
            m.rail(p(u, 0, 0.93 * side), p(u, 0.87, 0.99 * side), 0.037, teak)
            m.rail(p(u, 0, 0.5 * side), p(u, 0.45, 0.53 * side), 0.037, teak)
          }
        }
      }
    },
  )
}
