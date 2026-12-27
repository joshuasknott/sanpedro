import { finish, type Work } from './finishes.ts'
import type { Gate, Palette } from './layout.ts'
import type { V } from '../world/batch.ts'

// Anonymous palette keys from the frontage survey. Corner returns share
// their street elevation. The courtyard view only establishes the white finish.
export type Frontage = 'pyramids' | 'railings' | 'planter' | 'ochre' | 'fluted' | 'portico' | 'courtyard'
type Elevation = Pick<Palette, 'wall' | 'plinth' | 'cap' | 'height' | 'hedge' | 'leaf' | 'drive' | 'profile'> & {
  frontage: Frontage
  gate: number
}

const elevations = new Map<number, Elevation>([
  [
    15013,
    {
      frontage: 'pyramids',
      wall: 0xfff2d6,
      plinth: 0xc8ad91,
      cap: 0xfff5dd,
      height: 1.16,
      hedge: 0x47562d,
      leaf: 0x413b32,
      drive: 0xc3b8a6,
      profile: finish.iron,
      gate: 1.88,
    },
  ],
  [
    14597,
    {
      frontage: 'railings',
      wall: 0xdca76a,
      plinth: 0x514539,
      cap: 0xfaf6e6,
      height: 1.96,
      hedge: 0,
      leaf: 0x292c2b,
      drive: 0xc67955,
      profile: finish.iron,
      gate: 2.02,
    },
  ],
  [
    49696,
    {
      frontage: 'planter',
      wall: 0xda9163,
      plinth: 0xc3a474,
      cap: 0xfff9ec,
      height: 0.51,
      hedge: 0x475c2c,
      leaf: 0x593921,
      drive: 0xe2d8c6,
      profile: finish.timber,
      gate: 2.04,
    },
  ],
  [
    50415,
    {
      frontage: 'ochre',
      wall: 0xd7ac5d,
      plinth: 0xb49254,
      cap: 0xebc77f,
      height: 0.39,
      hedge: 0x334521,
      leaf: 0x24362c,
      drive: 0x797264,
      profile: finish.timber,
      gate: 2.08,
    },
  ],
  [
    60646,
    {
      frontage: 'fluted',
      wall: 0x99907c,
      plinth: 0xf5f2e9,
      cap: 0xfffcf6,
      height: 0.32,
      hedge: 0x394925,
      leaf: 0x25352e,
      drive: 0x8b8478,
      profile: finish.timber,
      gate: 1.96,
    },
  ],
  [
    35976,
    {
      frontage: 'portico',
      wall: 0xfff7e7,
      plinth: 0xa5654b,
      cap: 0x8a4e36,
      height: 1.48,
      hedge: 0x40532b,
      leaf: 0x543422,
      drive: 0xbb896b,
      profile: finish.timber,
      gate: 2.04,
    },
  ],
  [
    458,
    {
      frontage: 'courtyard',
      wall: 0xfffcf6,
      plinth: 0xe5dfd1,
      cap: 0xf3e9d5,
      height: 1.75,
      hedge: 0x515c37,
      leaf: 0xf1efe5,
      drive: 0x96928c,
      profile: finish.louvre,
      gate: 1.94,
    },
  ],
])

export function dressNeighbour(key: number, style: Palette, gate?: Gate) {
  const elevation = elevations.get(key)
  if (!elevation) return
  const { gate: height, ...paint } = elevation
  Object.assign(style, paint, {
    stone: paint.frontage === 'railings',
    base: 'flush',
    tiled: false,
    lamps: paint.frontage === 'portico',
  })
  if (gate) {
    gate.height = height
    gate.crown = paint.frontage === 'planter' ? 0.31 : 0
  }
}

type Local = (u: number, h: number, d: number) => V

// Shared by the boundary and both jambs. Put the silhouettes in the main
// batch and reserve the raised panels and hanging lanterns for close range.
export function neighbourPier(
  m: Work,
  style: Palette,
  p: Local,
  w: number,
  h: number,
  fine: boolean,
  covered = false,
) {
  const kind = style.frontage
  const stone = kind === 'railings' || kind === 'planter'
  const colour = kind === 'railings' || kind === 'ochre' || kind === 'courtyard' ? style.wall : style.plinth
  const [x, y, z] = p(0, 0, 0),
    [a, , b] = p(1, 0, 0)
  const block = (base: number, top: number, size: number, tint: number) =>
    m.box(x, y + (top + base) / 2, z, size, top - base, size, tint, a - x, b - z)
  const d = w / 2
  if (!fine) {
    if (stone) {
      // Carry the ashlar around the corners of the gate posts.
      for (const sign of [-1, 1]) {
        const r = sign * d
        m.face(p(-r, -0.15, r), p(r, -0.15, r), p(r, h, r), p(-r, h, r), colour, finish.stone, w / 3.1, 0, 0.66)
        m.face(p(r, -0.15, r), p(r, -0.15, -r), p(r, h, -r), p(r, h, r), colour, finish.stone, w / 3.1, 0, 0.66)
      }
    } else block(-0.2, h, w, colour)
    if (covered) return // lintel seats directly on brick
    const pyramid = kind === 'pyramids' || kind === 'fluted'
    if (!pyramid) block(h, h + 0.06, w + 0.075, style.cap)
    if (!pyramid && kind !== 'railings') return
    const spring = pyramid ? h : h + 0.06
    const top = h + (kind === 'pyramids' ? 0.4 : 0.23)
    const corner = (i: number, r: number, level: number) => p(i === 0 || i === 3 ? -r : r, level, i < 2 ? r : -r)
    for (let i = 0; i < 4; i++) {
      const a = corner(i, d + 0.037, spring),
        b = corner((i + 1) % 4, d + 0.037, spring)
      if (pyramid) m.triangle(m.vertex(a, style.cap), m.vertex(b, style.cap), m.vertex(p(0, top, 0), style.cap))
      else m.quad(a, b, corner((i + 1) % 4, d * 0.64, top), corner(i, d * 0.64, top), style.cap)
    }
    if (!pyramid) {
      const c = (i: number) => corner(i, d * 0.64, top)
      m.quad(c(0), c(1), c(2), c(3), style.cap)
    }
  } else if (kind === 'fluted' && h > 1) {
    block(-0.12, 0.39, w + 0.065, style.plinth)
    block(0.39, 0.45, w + 0.094, style.cap)
    block(h - 0.17, h - 0.11, w + 0.04, style.cap)
    const r = d * 0.7
    m.quad(
      p(-r, 0.53, d + 0.005),
      p(r, 0.53, d + 0.005),
      p(r, h - 0.25, d + 0.005),
      p(-r, h - 0.25, d + 0.005),
      0xd3d1c5,
    )
    m.quad(
      p(-r + 0.03, 0.56, d + 0.01),
      p(r - 0.03, 0.56, d + 0.01),
      p(r - 0.03, h - 0.28, d + 0.01),
      p(-r + 0.03, h - 0.28, d + 0.01),
      style.cap,
    )
  } else if (kind === 'railings') {
    block(h - 0.053, h, w + 0.054, style.plinth)
    const [lx, ly, lz] = p(0, 1.71, d + 0.042)
    m.box(lx, ly, lz, 0.26, 0.36, 0.12, 0x383632, a - x, b - z, true)
    const pane = (u: number, v: number) => p(u, 1.71 + v, d + 0.108)
    m.glass(pane(-0.11, -0.146), pane(0.11, -0.146), pane(0.11, 0.146), pane(-0.11, 0.146))
    m.course(
      p(-0.11, 1.564, d + 0.113),
      p(0.11, 1.564, d + 0.113),
      p(0.11, 1.856, d + 0.113),
      p(-0.11, 1.856, d + 0.113),
      style.plinth,
      finish.mesh,
      0.17,
      0,
      20,
      55,
    )
  }
}

export function gateTrim(m: Work, style: Palette, p: Local, w: number, h: number, fine: boolean) {
  if (style.frontage === 'railings') {
    if (!fine) {
      m.quad(p(-w, 0.062, -0.01), p(w, 0.062, -0.01), p(w, h, -0.01), p(-w, h, -0.01), 0x555046)
      return
    }
    // Three bands of pierced scrollwork over the backed iron leaf.
    for (const y of [0.17, h / 2, h - 0.22]) {
      m.course(
        p(-w, y, 0.066),
        p(w, y, 0.066),
        p(w, y + 0.14, 0.066),
        p(-w, y + 0.14, 0.066),
        0x232321,
        finish.screen,
        3,
        0,
        4,
        24,
      )
      for (const edge of [y, y + 0.14])
        m.quad(p(-w, edge, 0.07), p(w, edge, 0.07), p(w, edge + 0.022, 0.07), p(-w, edge + 0.022, 0.07), 0x373735)
    }
  } else if (style.frontage === 'planter' && fine) {
    for (const y of [0.46, 1.21]) {
      for (const side of [-1, 1]) {
        const end = side * (w - 0.08)
        m.quad(
          p(0.11 * side, y, 0.051),
          p(end, y, 0.051),
          p(end, y + 0.068, 0.051),
          p(0.11 * side, y + 0.068, 0.051),
          0x342820,
        )
        for (let i = 1; i < 5; i++) {
          const u = (end * i) / 5
          m.quad(
            p(u - 0.016, y + 0.02, 0.055),
            p(u + 0.016, y + 0.02, 0.055),
            p(u + 0.016, y + 0.05, 0.055),
            p(u - 0.016, y + 0.05, 0.055),
            0x957451,
          )
        }
      }
    }
  } else if (style.frontage === 'fluted' && !fine) {
    for (const side of [-1, 1]) {
      m.course(
        p(0, h - 0.025, 0),
        p(side * w, h - 0.025, 0),
        p(side * w, h + 0.12, 0),
        p(0, h + 0.39, 0),
        style.leaf,
        finish.iron,
        1,
        0,
        83,
        40,
      )
    }
  }
}

// Low rendered planters and the red brick frieze follow the grade between
// the very same mitres as the wall. Keep the shoots behind the coping.
export function gardenTrim(
  m: Work,
  style: Palette,
  a: (h: number, d: number) => V,
  b: (h: number, d: number) => V,
  width: number,
) {
  const h = style.height
  if (style.frontage === 'portico') {
    m.course(
      a(h - 0.39, 0.16),
      b(h - 0.39, 0.16),
      b(h, 0.16),
      a(h, 0.16),
      style.plinth,
      finish.pavers,
      width / 2.6,
      0,
      16,
      48,
    )
    m.quad(a(h - 0.41, 0.17), b(h - 0.41, 0.17), b(h - 0.36, 0.17), a(h - 0.36, 0.17), style.cap)
    m.quad(a(h, 0), b(h, 0), b(h + 0.39, 0), a(h + 0.39, 0), 0x293229)
  }
  if (width < 2.6) return
  const palm = style.frontage === 'planter'
  if (!palm && style.frontage !== 'ochre') return
  const point = (t: number, y: number, d: number): V => {
    const l = a(y, d),
      r = b(y, d)
    return [l[0] + (r[0] - l[0]) * t, l[1] + (r[1] - l[1]) * t, l[2] + (r[2] - l[2]) * t]
  }
  const [x, , z] = a(0, 0)
  const phase = Math.sin(x * 0.63 + z * 0.96)
  if (palm) {
    // Dwarf fan palms stand clear of the wall face inside the planting bed.
    for (let j = 0; j < 2; j++) {
      const t = j ? 0.72 : 0.31,
        y = (j ? 1.31 : 1.58) + phase * 0.16
      for (let i = -5; i <= 5; i++) {
        const angle = i * 0.32 + phase * 0.18
        const tip = (v: number) => point(t + (Math.sin(v) * 0.86) / width, y + Math.cos(v) * 0.87, -0.15)
        m.triangle(
          m.vertex(point(t, y - 0.36, -0.26), 0x354122),
          m.vertex(tip(angle - 0.127), 0x84904a),
          m.vertex(tip(angle + 0.13), i % 2 ? 0x4a652b : 0x536831),
        )
      }
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const t = 0.36 + phase * 0.19 + i * 0.069,
        y = 2.38 + Math.sin(i * 1.56 + phase) * 0.27
      m.spray(
        point(t - 0.094, y, -0.14),
        point(t + 0.094, y, -0.14),
        point(t + 0.092, y + 0.56, -0.13),
        point(t - 0.092, y + 0.56, -0.13),
        i % 2 ? 0xac3141 : 0x657327,
        i % 2,
      )
    }
  }
}
