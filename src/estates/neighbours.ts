import { random } from '../math.ts'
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
      drive: 0xab9d83,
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
  // The aerial view shows a pair of warm paved aprons on the south
  // neighbour. Retain its generated ironwork and both gate shapes.
  // The light stone skirting is an inferred finish, as on the nearby villas.
  if (key === 30188 && gate) {
    style.base = 'ashlar'
    style.plinth = 0xdecbb0
    style.drive = 0xcba88e
    style.cap = 0xbe865f
    return
  }
  const elevation = elevations.get(key)
  if (!elevation) return
  const { gate: height, ...paint } = elevation
  Object.assign(style, paint, {
    stone: paint.frontage === 'railings',
    base: paint.frontage === 'courtyard' && gate ? 'render' : 'flush',
    tiled: false,
    lamps: paint.frontage === 'portico',
  })
  if (gate) {
    gate.height = height
    gate.crown = paint.frontage === 'planter' ? 0.31 : 0
  }
}

type Local = (u: number, h: number, d: number) => V

// Match the axis of the straight street segment in the survey. These
// corner plots have long returns on other roads with different planting.
function facingLane(kind: Frontage | undefined, dx: number, dz: number) {
  const along = 0.594 * dx + 0.805 * dz
  return kind === 'pyramids' ? along < -0.98 : along > 0.98
}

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
  // At the shared jamb the low wall cap must die inside the post.
  // Keep its pointed finial clear of the neighbouring stucco pier.
  const shared = kind === 'pyramids' && w === 0.386 && facingLane(kind, a - x, b - z)
  const lip = shared ? 0.015 : 0.037
  if (shared) w = 0.402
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
      const a = corner(i, d + lip, spring),
        b = corner((i + 1) % 4, d + lip, spring)
      if (pyramid) m.triangle(m.vertex(a, style.cap), m.vertex(b, style.cap), m.vertex(p(0, top, 0), style.cap))
      else m.quad(a, b, corner((i + 1) % 4, d * 0.64, top), corner(i, d * 0.64, top), style.cap)
    }
    if (!pyramid) {
      const c = (i: number) => corner(i, d * 0.64, top)
      m.quad(c(0), c(1), c(2), c(3), style.cap)
    }
  } else if (kind === 'pyramids' && facingLane(kind, a - x, b - z)) {
    // The painted posts pick up soil staining at the paving and a
    // short line of shadow under the overhanging ceramic points.
    const r = d + 0.004
    m.course(
      p(-d, -0.11, r),
      p(d, -0.11, r),
      p(d, 0.25, r),
      p(-d, 0.25, r),
      style.plinth,
      finish.lime,
      w / 2,
      0.24,
      4,
      44,
      0.4,
    )
    m.quad(p(-r, h - 0.048, r), p(r, h - 0.048, r), p(r, h, d + lip - 0.001), p(-r, h, d + lip - 0.001), 0xa79079)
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

// Recess the fields behind proud rails and bevelled stiles. Keep the
// hinge straps, lock and existing centre meeting strip clear.
function framedLeaves(m: Work, style: Palette, p: Local, half: number, h: number) {
  const white = style.frontage === 'courtyard'
  const paint = white ? 0xf9f7ee : style.frontage === 'portico' ? 0x633e28 : 0x344338
  const edge = white ? 0xb3aea0 : 0x211d16
  for (const side of [-1, 1]) {
    const x = side * (half - 0.23)
    const inner = 0.09 * side
    const stile = (u: number, d: number, y: number) => p(x + u * side, y, d)
    const low = 0.14,
      high = h - 0.066
    const strip = (a: number, d: number, b: number, e: number, colour: number) =>
      m.quad(stile(a, d, low), stile(b, e, low), stile(b, e, high), stile(a, d, high), colour)
    strip(-0.063, 0.029, -0.042, 0.067, edge)
    strip(-0.042, 0.067, 0.042, 0.067, paint)
    strip(0.042, 0.067, 0.063, 0.029, edge)
    // On the white shuttered gate a midrail splits the louvres. Leave
    // the long boards and the black strap hinges visible on the timber.
    for (const y of white ? [0.17, 0.82, h - 0.18] : [0.17, h - 0.18]) {
      const end = x - side * 0.04
      m.quad(p(inner, y, 0.029), p(end, y, 0.029), p(end, y + 0.018, 0.059), p(inner, y + 0.018, 0.059), edge)
      m.quad(
        p(inner, y + 0.018, 0.059),
        p(end, y + 0.018, 0.059),
        p(end, y + 0.085, 0.059),
        p(inner, y + 0.085, 0.059),
        paint,
      )
      m.quad(
        p(inner, y + 0.085, 0.059),
        p(end, y + 0.085, 0.059),
        p(end, y + 0.099, 0.029),
        p(inner, y + 0.099, 0.029),
        paint,
      )
    }
  }
}

export function gateTrim(m: Work, style: Palette, p: Local, w: number, h: number, fine: boolean) {
  if (fine && (style.frontage === 'ochre' || style.frontage === 'courtyard' || style.frontage === 'portico')) {
    framedLeaves(m, style, p, w, h)
  } else if (style.frontage === 'railings') {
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

// Relief for the long limewashed boundary. Work in metres across each
// mitred bay, interpolating the foot and coping separately on slopes.
function limeBay(m: Work, style: Palette, p: Local, width: number) {
  const h = style.height
  const run = (low: number, d: number, high: number, e: number, tint: number) =>
    m.quad(p(0, low, d), p(width, low, d), p(width, high, e), p(0, high, e), tint)
  // Narrow recessed shadow below the wash and a returned drip edge.
  run(h - 0.145, 0.15, h - 0.12, 0.15, 0xc7beac)
  run(h - 0.12, 0.15, h - 0.092, 0.181, style.plinth)
  run(h - 0.092, 0.181, h - 0.01, 0.181, style.cap)
  if (width < 3.8) return
  // Ragged blades growing against the render on the narrow verge.
  const [x, , z] = p(0, 0, 0)
  const seed = random(Math.round(x * 613) ^ Math.round(z * 6979))
  for (let i = 0; i < 3; i++) {
    const u = ((i + 0.28 + seed() * 0.47) * width) / 3
    const rise = 0.13 + 0.12 * seed()
    m.spray(
      p(u - 0.24, -0.035, 0.174),
      p(u + 0.29, -0.035, 0.174),
      p(u + 0.26, rise, 0.19),
      p(u - 0.19, rise * 0.72, 0.183),
      0x797439,
      i % 2,
    )
  }
  const centre = width / 2
  const side = (u: number, d: number) => p(centre + u, h - 0.095, d)
  // Low, broad pilasters with a scuffed foot and a sunlit arris. Set
  // them inside the existing projection of the coping and end piers.
  const l = centre - 0.174,
    r = centre + 0.174
  m.face(
    p(l, -0.12, 0.19),
    p(r, -0.12, 0.19),
    side(0.174, 0.19),
    side(-0.174, 0.19),
    style.wall,
    finish.lime,
    0.095,
    0.38,
    0.44,
  )
  for (const s of [-1, 1]) {
    const u = s * 0.174,
      v = s * 0.209
    m.quad(p(centre + u, -0.12, 0.19), p(centre + v, -0.12, 0.143), side(v, 0.143), side(u, 0.19), style.plinth)
  }
  m.quad(side(-0.174, 0.19), side(0.174, 0.19), p(r, h - 0.069, 0.18), p(l, h - 0.069, 0.18), style.cap)
}

// Thin leaders arc in opposite directions along the crest. Their roots
// overlap inside the solid bed and only the leafy tips break the outline.
function tuft(m: Work, p: Local, u: number, r: number, h: number, rise: number, colour: number) {
  const [x, , z] = p(u, h, 0)
  const rand = random(Math.round(x * 943) ^ Math.round(z * 1931))
  for (let i = 0; i < 5; i++) {
    const side = (i - 2) * 0.29
    const along = u + side * r
    const half = r * (0.21 + 0.16 * rand())
    const d = -0.5 + rand() * 0.16
    const lean = rand() * 0.12 - 0.06
    const depth = i % 2 ? -0.54 : -0.16
    const tint = i === 2 ? colour : i % 2 ? 0x6b8342 : 0x8b9b51
    const top = h + rise * (0.74 + rand() * 0.58 - Math.abs(side) * 0.32)
    m.spray(
      p(along - half * 0.68, h - 0.25, d),
      p(along + half * 0.68, h - 0.22, d - 0.024),
      p(along + half, top + lean, depth + 0.074),
      p(along - half, top - lean, depth - 0.061),
      tint,
      i % 2,
    )
  }
}

function hedgeGrowth(m: Work, style: Palette, p: Local, width: number) {
  const tall = style.frontage === 'ochre'
  const [x, , z] = p(0, 0, 0)
  const rnd = random(Math.round(x * 311) ^ Math.round(z * 1753))
  const crown = tall ? 2.9 : Math.max(style.height + 0.48, 2.05)
  // Each fan starts inside the hedge. A tilted fan leaning out over the
  // face and one rising through the shoulder keep their volume along the street.
  const n = Math.floor(width / (tall ? 1.28 : 1.62))
  for (let i = 0; i < n; i++) {
    const u = 0.74 + ((i + 0.18 + rnd() * 0.64) / n) * (width - 1.48)
    const r = Math.min(0.46 + 0.4 * rnd(), u - 0.35, width - u - 0.35),
      rise = 0.18 + rnd() * (tall ? 0.37 : 0.32)
    const d = -0.08 - rnd() * 0.2
    if ((tall && i % 2 === 1) || (style.frontage === 'courtyard' && i === 1)) {
      tuft(m, p, u, Math.min(r * 1.47, u - 0.38, width - u - 0.38), crown, rise * 0.53, style.hedge)
    }
    const root = crown - 0.33
    m.spray(
      p(u - r * 0.71, root, -0.45),
      p(u + r * 0.71, root, -0.4),
      p(u + r, crown + rise, d - 0.31),
      p(u - r, crown + rise * 0.8, d + 0.15),
      tall ? (i % 2 ? 0x7d8e46 : 0x617d32) : style.hedge,
      i % 2,
    )
    if (!tall && rnd() < 0.5) continue
    const y = crown - (tall ? 0.6 + rnd() * 1.42 : 0.24)
    const reach = tall ? 0.57 : 0.34
    m.spray(
      p(u - r * 0.74, y, -0.29),
      p(u + r * 0.74, y, -0.31),
      p(u + r * 0.83, y + reach, -0.035),
      p(u - r, y + reach * 1.24, -0.16),
      tall ? (i % 2 ? 0x677f3b : 0x758b3e) : 0x586638,
      1 - (i % 2),
    )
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
  const point = (t: number, y: number, d: number): V => {
    const l = a(y, d),
      r = b(y, d)
    return [l[0] + (r[0] - l[0]) * t, l[1] + (r[1] - l[1]) * t, l[2] + (r[2] - l[2]) * t]
  }
  const [x, , z] = a(0, 0),
    [xx, , zz] = b(0, 0)
  const at: Local = (u, y, d) => point(u / width, y, d)
  const lane = facingLane(style.frontage, (xx - x) / width, (zz - z) / width)
  if (lane && style.frontage === 'courtyard') limeBay(m, style, at, width)
  if (width < 2.6) return
  // The roundabout returns face away from Calle 16. Bring a few shoots
  // through the clipped face here too, keeping them behind the coping.
  if (style.frontage === 'ochre' && !lane && z < 911) {
    const phase = Math.sin(x * 0.9 + z)
    const u = width * (0.46 + phase * 0.16)
    const y = 2.27 + phase * 0.22
    m.spray(
      at(u - 0.65, y, -0.33),
      at(u + 0.53, y, -0.32),
      at(u + 0.84, y + 0.92, -0.09),
      at(u - 0.44, y + 0.87, -0.04),
      0x889d51,
      1,
    )
  }
  if (
    lane &&
    (style.frontage === 'ochre' ||
      style.frontage === 'pyramids' ||
      style.frontage === 'courtyard' ||
      style.frontage === 'portico')
  ) {
    hedgeGrowth(m, style, at, width)
  }
  const phase = Math.sin(x * 0.63 + z * 0.96)
  if (style.frontage === 'planter') {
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
  } else if (style.frontage === 'ochre' && lane && phase > 0.55 && width > 3.2) {
    // Small bracts emerge from the same branching growth. Avoid a row
    // of detached red clumps on every section of the tall green screen.
    const centre = width * (0.31 + 0.28 * phase)
    for (let i = -2; i <= 2; i++) {
      const u = centre + i * 0.24,
        y = 2.44 + phase * 0.15 - i * i * 0.064
      m.spray(
        at(u - 0.36, y, -0.32),
        at(u + 0.31, y, -0.27),
        at(u + 0.54, y + 0.57, -0.03),
        at(u - 0.45, y + 0.67, -0.13),
        0x6f8137,
        i & 1,
      )
      m.spray(
        at(u - 0.082, y + 0.24, -0.246),
        at(u + 0.042, y + 0.23, -0.24),
        at(u + 0.17, y + 0.37 + 0.07 * Math.sin(11 * u), -0.028),
        at(u - 0.06, y + 0.45 + 0.062 * Math.sin(6 * u), -0.093),
        i % 2 ? 0xdc626a : 0xca4546,
        i & 1,
      )
    }
  }
}
