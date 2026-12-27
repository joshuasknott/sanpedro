import { TAU } from '../math.ts'
import { registerDeck } from '../walker/decks.ts'
import type { Model, Site } from './model.ts'
import type { V } from '../world/batch.ts'

const shell = 0xf2eee2,
  steel = 0xa2afad,
  shadow = 0x596966,
  coral = 0xd64329

function boards(m: Model, s: Site, w: number, start: number, end: number, stone = false) {
  registerDeck(s, w, start, end)
  const p = (u: number, v: number) => s.floor(u, 0.059, v)
  const n = Math.ceil((end - start) / (stone ? 1.43 : 2.1))
  const boundary = (i: number) => start + ((end - start) * i) / n
  for (let i = 0; i < n; i++) {
    const a = boundary(i)
    const b = boundary(i + 1)
    const tint = i % 2 ? 0xfffbf4 : 0xf7f1ed
    if (stone) {
      m.panel('marble', p(-w, b), p(w, b), p(w, a), p(-w, a), tint)
      for (const x of [-w, w]) m.quad(s.floor(x, -0.02, a), s.floor(x, -0.02, b), p(x, b), p(x, a), 0xc8bdae)
      continue
    }

    // Mirror the artwork only. Preserve the sampled corners and diagonal
    // of every walking surface even where the sand changes slope.
    const flip = i % 2
    const reverse = Math.floor(i / 3) % 2
    const along = 1 - 2 * reverse
    m.skin = 'planks'
    m.quad(p(-w, b), p(w, b), p(w, a), p(-w, a), tint, 1 - 2 * flip, along, flip, reverse)
    m.skin = 'plankEnds'
    for (const x of [-w, w]) {
      m.quad(s.floor(x, -0.02, b), p(x, b), p(x, a), s.floor(x, -0.02, a), tint, 1, along, 0, reverse)
    }
    m.skin = 'paint'
  }
  if (!stone) {
    // Use the centre line of the existing radial shadow as a continuous
    // falloff. Tuck the inside edge under the deck to meet the fascia.
    s.world.shade.add(s.x, s.z, (shade) => {
      for (const sign of [-1, 1]) {
        const foot = (offset: number, z: number) => s.floor(sign * (w + offset), 0.012, z)
        for (let i = 0; i < n; i++) {
          const a = boundary(i)
          const b = boundary(i + 1)
          shade.quad(foot(-0.012, b), foot(0.125, b), foot(0.125, a), foot(-0.012, a), 0xffffff, 0.5, 0, 0.5, 0.5)
        }
      }
    })
  }
  for (const z of [start, end]) {
    // A small bevel steps down from the timber to the sand.
    const tip = z === start ? z - 0.16 : z + 0.16
    const left = s.floor(-w, -0.01, tip)
    const right = s.floor(w, -0.01, tip)
    if (stone) m.quad(left, right, p(w, z), p(-w, z), 0xc8bdae)
    else m.panel('grain', left, right, p(w, z), p(-w, z), 0xb99e80, 0.58)
  }
}

// Marbella's 2024 mirador renewal retained pale marble landings. The
// spring 2026 sand walkways widened to 3 m at the principal accesses.
export function access(s: Site, length: number, ramp: boolean) {
  s.draw((m) => {
    if (ramp) boards(m, s, 1.75, -1.76, 5.6, true)
    boards(m, s, 1.5, ramp ? 5.6 : 0, length)
  })
  if (!ramp) return
  for (const x of [-1.62, 1.62]) {
    for (let i = 0; i <= 12; i++) s.hit(x, -1.56 + i * 0.576, 0.103)
    s.draw(
      (m) => {
        for (let i = 0; i <= 4; i++) {
          const z = -1.56 + 1.73 * i
          m.cylinder(...s.floor(x, 0.055, z), 0.038, 0.038, 0.973, 6, steel, false)
          if (i) {
            for (const h of [0.59, 1.032]) {
              m.rail(s.floor(x, h, z - 1.73), s.floor(x, h, z), h < 1 ? 0.029 : 0.064, h < 1 ? steel : 0x9b7652)
            }
          }
        }
      },
      (m) => {
        for (let i = 0; i <= 4; i++) {
          const z = -1.56 + 1.73 * i
          m.cylinder(...s.floor(x, 0.06, z), 0.092, 0.073, 0.06, 8, shadow)
          if (!i) continue
          m.rail(s.floor(x, 0.185, z - 1.73), s.floor(x, 0.185, z), 0.036, steel, 0.092)
          for (const v of [z - 1.73, z - 0.865]) {
            m.rail(s.floor(x, 0.17, v), s.floor(x, 0.578, v + 0.865), 0.018, steel)
            m.rail(s.floor(x, 0.578, v), s.floor(x, 0.17, v + 0.865), 0.018, steel)
          }
        }
      },
    )
  }
}

export function marker(s: Site, kind: 'guadalmina' | 'playa') {
  const a = kind === 'guadalmina' ? 0.82 : 1.03
  const height = kind === 'guadalmina' ? 0.47 : 0.41
  for (const x of [-a + 0.14, a - 0.14]) s.hit(x, 0, 0.088)
  s.draw((m) => {
    for (const x of [-a + 0.14, a - 0.14]) m.rail(s.floor(x, -0.06, 0), s.at(x, 1.63, 0), 0.086, 0x826344)
    s.box(m, 0, 1.625, 0, 2 * a + 0.06, height + 0.058, 0.125, 0x997a55, true)
    for (const k of [-1, 1]) {
      const u = a * k,
        z = k * 0.071,
        h = height * 0.5
      m.panel(kind, s.at(-u, 1.625 - h, z), s.at(u, 1.625 - h, z), s.at(u, 1.625 + h, z), s.at(-u, 1.625 + h, z))
    }
    if (kind === 'guadalmina') {
      s.box(m, 0, 0.947, 0, 1.513, 0.726, 0.108, 0x977450, true)
      m.panel(
        'guide',
        s.at(0.725, 0.628, -0.063),
        s.at(-0.725, 0.628, -0.063),
        s.at(-0.725, 1.266, -0.063),
        s.at(0.725, 1.266, -0.063),
      )
    }
  })
}

export function shower(s: Site) {
  s.hit(0, 0, 0.185)
  s.shadow(0, 0, 1.35, 1.35)
  s.draw((m) => {
    boards(m, s, 1.19, -0.88, 0.88)
    m.cylinder(...s.at(0, 0.055, 0), 0.154, 0.115, 0.13, 10, shadow)
    m.cylinder(...s.at(0, 0.18, 0), 0.087, 0.076, 2.09, 10, steel)
    for (const k of [-1, 1]) {
      m.rail(s.at(0, 2.174, 0), s.at(k * 0.455, 2.065, 0), 0.061, steel)
      m.cylinder(...s.at(0.456 * k, 2.005, 0), 0.085, 0.042, 0.073, 8, shadow)
      m.rail(s.at(0, 0.416, 0), s.at(k * 0.17, 0.382, 0), 0.045, steel, 0.048, true)
      m.rail(s.at(0, 1.11, 0), s.at(k * 0.105, 1.11, 0), 0.048, 0x207c9b, 0.048, true)
    }
  })
}

function lifebuoy(s: Site, m: Model) {
  const point = (a: number) => s.at(-0.62 + Math.sin(a) * 0.3, 1.22 + Math.cos(a) * 0.3, 1.225)
  for (let i = 0; i < 20; i++) {
    m.rail(point((i * TAU) / 20), point(((i + 1) * TAU) / 20), 0.102, i % 5 === 0 ? shell : 0xed5626, 0.093)
  }
}

function pennant(s: Site, m: Model) {
  m.cylinder(...s.at(1, -0.12, -0.91), 0.044, 0.026, 6.55, 7, steel)
  const fold = (i: number, h: number): V =>
    s.at(
      1 + i * 0.159,
      6.34 + h - 0.016 * i + 0.07 * Math.sin(i * 0.78),
      -0.91 + i * 0.075 + 0.12 * Math.sin(i * 1.56),
    )
  for (let i = 0; i < 8; i++) {
    m.panel('canvas', fold(i, -0.809), fold(i + 1, -0.809), fold(i + 1, 0), fold(i, 0), 0x198759, 0.77)
  }
}

export function rescue(s: Site) {
  for (const x of [-0.99, 0.99]) for (const z of [-1.02, 1.02]) s.hit(x, z, 0.17)
  for (const x of [-0.448, 0.448]) s.hit(x, -1.834, 0.12)
  s.shadow(0, 0, 4.45, 4.36)
  s.draw(
    (m) => {
      for (const k of [-1, 1]) {
        for (const z of [-1, 1]) {
          m.rail(s.floor(k * 1.048, -0.09, z * 1.092), s.at(0.87 * k, 2.29, 0.91 * z), 0.145, shell)
          m.rail(s.at(0.87 * k, 2.29, 0.91 * z), s.at(0.87 * k, 4.402, 0.91 * z), 0.098, shell)
        }
        const x = k * 0.879
        m.rail(s.at(k, 0.31, -1), s.at(k * 0.881, 2.207, 0.94), 0.093, shell)
        m.rail(s.at(k, 0.31, 1), s.at(k * 0.881, 2.207, -0.94), 0.093, shell)
        s.box(m, x, 2.708, 0, 0.093, 0.81, 1.8, shell)
        const side = k * 0.93
        m.panel(
          'sos',
          s.at(side, 2.496, k * 0.55),
          s.at(side, 2.496, -k * 0.55),
          s.at(side, 3.055, -k * 0.55),
          s.at(side, 3.055, k * 0.55),
        )
        s.box(m, x, 3.153, 0, 0.132, 0.082, 1.91, 0x987451)
        m.rail(s.floor(k * 0.41, -0.099, -1.91), s.at(k * 0.41, 2.31, -1.04), 0.085, shell)
      }
      s.box(m, 0, 2.235, 0, 2.064, 0.17, 2.115, shell, true)
      s.box(m, 0, 2.716, 0.921, 1.827, 0.815, 0.095, shell, true)
      s.box(m, 0, 3.153, 0.921, 1.92, 0.082, 0.132, 0x987451)
      m.panel(
        'sos',
        s.at(-0.64, 2.398, 0.973),
        s.at(0.64, 2.398, 0.973),
        s.at(0.64, 3.073, 0.973),
        s.at(-0.64, 3.073, 0.973),
      )
      s.box(m, 0, 4.273, 0, 2.444, 0.107, 2.469, shell, true)
      s.box(m, 0, 4.37, 0, 2.499, 0.117, 2.553, coral, true)
      s.box(m, 0, 4.03, -1.129, 2.387, 0.385, 0.084, shell, true)
      m.panel(
        'rescue',
        s.at(1.172, 3.854, -1.174),
        s.at(-1.172, 3.854, -1.174),
        s.at(-1.172, 4.2, -1.174),
        s.at(1.172, 4.2, -1.174),
      )
      for (let i = 1; i <= 9; i++) {
        const t = i / 10
        s.box(m, 0, 0.126 + t * 2.16, -1.91 + t * 0.87, 0.848, 0.07, 0.145, 0xc1a588, true)
      }
      pennant(s, m)
    },
    (m) => {
      s.box(m, 0, 2.829, -0.14, 1.602, 0.121, 0.394, 0xb6a186, true)
      for (const x of [-0.623, 0.623]) s.box(m, x, 2.551, -0.14, 0.123, 0.48, 0.32, shell)
      for (const k of [-1, 1]) {
        m.rail(s.at(0.85 * k, 3.7, 0.9), s.at(0.292 * k, 4.238, 0.9), 0.075, shell)
        m.rail(s.at(0.83 * k, 3.7, -0.91), s.at(0.83 * k, 4.238, -0.335), 0.068, shell)
      }
      m.rail(s.at(-0.964, 1.24, 1.022), s.at(0.955, 1.24, 1.022), 0.085, shell)
      m.rail(s.at(-0.628, 1.514, 1.045), s.at(-0.628, 1.514, 1.24), 0.044, shadow)
      m.rail(s.at(-0.628, 1.514, 1.045), s.at(-0.628, 1.22, 1.045), 0.044, shadow)
      lifebuoy(s, m)
    },
  )
}
