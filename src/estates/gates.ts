import { mix, random } from '../math.ts'
import { apronCourses, apronFloor as floor, cornerLip } from './apron.ts'
import { finish, Work } from './finishes.ts'
import { crossingGate } from './crossing.ts'
import { courtGate } from './court-entries.ts'
import { galleryDrive } from './galerias-drive.ts'
import { galleryGate } from './galerias-site.ts'
import { galleryEntrance } from './galerias-gate.ts'
import { roundDrive } from './round-drive.ts'
import { gateTrim, neighbourPier } from './neighbours.ts'
import { at } from './layout.ts'
import type { Gate, Palette } from './layout.ts'
import type { Streets } from '../world/town.ts'
import type { V } from '../world/batch.ts'

const bronze = 0x464039,
  iron = 0x303534,
  brass = 0xc4a16c,
  limestone = 0xe6dbca

// At the Calles 4/5 roundabout the footway turns in front of the ochre
// gate. Follow the back of its two tile runs, including the short bevels
// at the corner. The 2 cm overlap hides the join without covering the path.
function cornerCourt(m: Work, streets: Streets, g: Gate, row: V[], tint: number) {
  const tile = (x: number, z: number): V => [x, floor(streets, x, z) + 0.007, z]
  const perimeter = [...cornerLip.map(([x, z]) => tile(x, z)), ...row.slice().reverse()]
  // Project one continuous bond across the fan, aligned to the gate.
  // Stay within the 6..122 texel inset of the paver strip in the atlas.
  const vertex = (p: V) => {
    const dx = p[0] - g.x,
      dz = p[2] - g.z
    const u = dx * g.ux + dz * g.uz
    const d = dz * g.ux - dx * g.uz
    return m.vertex(p, tint, 0.5 + u / (2 * (g.span - 0.27)), (finish.pavers + (122 - d * 37) / 128) / 11, 0.94)
  }
  const center = vertex(tile(-1419.35, 901.85))
  const rim = perimeter.map(vertex)
  for (let i = 0; i < rim.length; i++) m.triangle(center, rim[i], rim[(i + 1) % rim.length])
}

function drive(m: Work, streets: Streets, g: Gate, style: Palette) {
  const corner = style.frontage === 'ochre'
  const courses = apronCourses(streets, g, style)
  if (galleryGate(g.x, g.z)) {
    // Preserve the existing ramp and its exact inside sill.
    galleryDrive(m, streets, courses[1])
  }
  let last = courses[0]
  const outer = last.length - 1
  const stride = outer === 4 ? 2 : 1
  const repeat = 1 / (outer - 2)
  const end = (a: V): V => [a[0], a[1] - 0.126, a[2]]
  const edge = (a: V, b: V) => m.quad(end(a), end(b), b, a, 0xb5a693)
  if (corner) cornerCourt(m, streets, g, last, style.drive)
  else for (let i = 0; i < outer; i += stride) edge(last[i], last[i + stride])
  for (let j = 1; j < courses.length; j++) {
    const next = courses[j]
    edge(next[0], last[0])
    edge(last[outer], next[outer])
    m.quad(last[0], last[1], next[1], next[0], limestone)
    m.quad(last[outer - 1], last[outer], next[outer], next[outer - 1], limestone)
    for (let i = 1; i < outer - 1; i++) {
      // The two short rows across the turning head share one paver strip.
      const height = outer === 4 ? 116 : 58
      const start = outer === 4 ? 6 : 6 + (j - 1) * height
      m.course(
        last[i],
        last[i + 1],
        next[i + 1],
        next[i],
        style.drive,
        finish.pavers,
        repeat,
        (i - 1) * repeat,
        start,
        height,
        0.94,
      )
    }
    last = next
  }
  for (let i = outer; i > 0; i -= stride) edge(last[i], last[i - stride])
}

type Local = (u: number, h: number, d: number) => V

// The origin is the underside of a level lintel. The pedestrian version
// stays within the projecting jambs, even on a narrow footway.
export function canopy(m: Work, p: Local, half: number, style: Palette, fine: boolean) {
  const modern = style.profile === finish.louvre
  const small = half < 1
  const reach = small ? 0.319 : modern ? 0.53 : 0.48
  const edge = modern ? 0.196 : 0.138
  const ridge = edge + reach * 0.51
  const [x, y, z] = p(0, 0, 0)
  const [a, , b] = p(1, 0, 0)
  const block = (h: number, w: number, height: number, depth: number, tint: number) =>
    m.box(x, y + h, z, w, height, depth, tint, a - x, b - z, true)
  if (!fine) {
    block(edge / 2, half * 2, edge, reach * 2 - 0.06, style.stone ? limestone : style.wall)
    if (!modern) {
      for (const side of [-1, 1]) {
        const d = side * reach,
          u = side * half
        m.course(
          p(-half, edge, d),
          p(half, edge, d),
          p(half, ridge, 0),
          p(-half, ridge, 0),
          0xcd8053,
          0,
          half / 1.76,
          0,
          90,
          18,
        )
        m.triangle(
          m.vertex(p(u, edge, reach), style.plinth),
          m.vertex(p(u, edge, -reach), style.plinth),
          m.vertex(p(u, ridge, 0), style.plinth),
        )
      }
    }
    return
  }
  if (modern) {
    block(edge + 0.015, half * 2 + 0.054, 0.036, reach * 2, style.leaf)
    // Recessed soffit with a warm linear downlight towards the street.
    m.quad(
      p(-half, -0.005, reach - 0.033),
      p(half, -0.005, reach - 0.033),
      p(half, -0.005, 0.06),
      p(-half, -0.005, 0.06),
      bronze,
    )
    m.glass(
      p(-half * 0.67, -0.009, reach - 0.067),
      p(half * 0.67, -0.009, reach - 0.067),
      p(half * 0.67, -0.009, reach - 0.111),
      p(-half * 0.67, -0.009, reach - 0.111),
    )
  } else {
    block(ridge + 0.013, half * 2 + 0.04, 0.056, 0.116, 0xb96642)
    m.course(
      p(-half, edge - 0.062, reach),
      p(half, edge - 0.062, reach),
      p(half, edge, reach),
      p(-half, edge, reach),
      0xc16c43,
      0,
      half / 1.76,
      0,
      90,
      18,
      0.57,
    )
    if (style.tiled)
      m.tile(
        p(-half * 0.72, 0.01, reach - 0.024),
        p(half * 0.72, 0.01, reach - 0.024),
        p(half * 0.72, 0.105, reach - 0.024),
        p(-half * 0.72, 0.105, reach - 0.024),
        half * 1.8,
      )
  }
}

function light(m: Work, g: Gate, x: number, y: number, modern: boolean) {
  const length = modern ? 0.213 : 0.268
  const p = (u: number, h: number, v: number) => at(g, x + u, y + h, v - g.inset)
  const block = (h: number, w: number, d: number) => {
    const a = p(0, h, 0)
    m.box(a[0], a[1], a[2], w, d, w, iron, g.ux, g.uz)
  }
  block(0.033, 0.218, 0.066)
  // Local corners run clockwise as seen from above.
  const corner = (i: number, w: number, h: number) => p(i === 0 || i === 3 ? -w : w, h, i < 2 ? w : -w)
  const top = length + 0.065,
    radius = modern ? 0.095 : 0.126
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    const a = corner(i, 0.095, 0.063),
      b = corner(j, 0.095, 0.063)
    const c = corner(j, radius, top),
      d = corner(i, radius, top)
    m.glass(a, b, c, d)
    const frame = (from: V, to: V): V => [
      mix(from[0], to[0], 0.078) - g.uz * 0.001,
      from[1],
      mix(from[2], to[2], 0.078) + g.ux * 0.001,
    ]
    m.quad(
      corner(i, 0.098, 0.063),
      frame(corner(i, 0.098, 0.063), b),
      frame(corner(i, radius + 0.003, top), c),
      corner(i, radius + 0.003, top),
      iron,
    )
    if (!modern) {
      m.quad(
        corner(i, 0.168, top + 0.021),
        corner(j, 0.168, top + 0.021),
        corner(j, 0.035, top + 0.14),
        corner(i, 0.035, top + 0.14),
        iron,
      )
    }
  }
  block(top + 0.011, modern ? 0.232 : 0.32, 0.027)
  if (!modern) block(top + 0.16, 0.071, 0.06)
}

function fittings(m: Work, g: Gate, local: Local, style: Palette, covered: boolean, camera: boolean) {
  const modern = style.profile === finish.louvre
  const hardware = modern ? 0xa6a69e : brass
  const box = (u: number, y: number, d: number, w: number, h: number, depth: number, tint: number) => {
    const q = local(u, y, d)
    m.box(q[0], q[1], q[2], w, h, depth, tint, g.ux, g.uz, true)
  }
  const plate = (u: number, h: number, d: number, w: number, height: number, color: number) =>
    m.quad(
      local(u - w / 2, h - height / 2, d),
      local(u + w / 2, h - height / 2, d),
      local(u + w / 2, h + height / 2, d),
      local(u - w / 2, h + height / 2, d),
      color,
    )

  // Flush bronze letter flap and recessed slot. The opposite post has a small
  // speaker, a call button and a lens, with no real names or identifiers.
  const depth = g.post / 2
  const mail = -g.half + 0.032
  const drop = covered && !modern
  box(mail, drop ? 0.962 : 1.08, depth + 0.02, 0.35, drop ? 0.388 : 0.146, 0.05, modern ? iron : bronze)
  plate(mail, 1.08, depth + 0.049, 0.303, 0.054, 0x201f1c)
  box(mail, 1.129, depth + 0.055, 0.316, 0.028, 0.06, hardware)
  if (drop) {
    plate(mail, 0.909, depth + 0.049, 0.291, 0.225, 0x586256)
    plate(mail, 0.97, depth + 0.053, 0.024, 0.026, brass)
  }
  const bell = g.half - 0.072
  box(bell, 1.32, depth + 0.019, 0.144, 0.308, 0.049, modern ? iron : bronze)
  plate(bell, 1.32, depth + 0.048, 0.123, 0.282, 0xa19b8e)
  plate(bell, 1.398, depth + 0.052, 0.105, 0.095, 0x283335)
  plate(bell, 1.41, depth + 0.055, 0.039, 0.036, 0x617b7e)
  for (let i = 0; i < 4; i++) plate(bell, 1.328 - i * 0.014, depth + 0.052, 0.076, 0.006, iron)
  box(bell, 1.225, depth + 0.061, 0.055, 0.039, 0.029, hardware)
  if (camera) {
    const y = covered ? 1.91 : g.height - 0.066
    // Backplate, short arm, weather hood and dark optical window.
    box(bell, y, depth + 0.012, 0.09, 0.136, 0.04, iron)
    box(bell, y, depth + 0.079, 0.044, 0.036, 0.119, iron)
    box(bell, y + 0.061, depth + 0.18, 0.109, 0.094, 0.184, 0xe2dfd7)
    plate(bell, y + 0.061, depth + 0.276, 0.092, 0.081, 0x242a2b)
    plate(bell, y + 0.061, depth + 0.279, 0.042, 0.04, 0x4b6166)
    box(bell, y + 0.114, depth + 0.198, 0.125, 0.017, 0.228, 0xf2f1e9)
  }

  const jamb = g.half - g.post / 2
  if (style.profile === finish.iron) box(0, g.height * 0.25 + 0.14, 0.04, jamb * 2, 0.033, 0.036, iron)
  if (modern && g.span > 3.19) {
    // A single sliding leaf with a brushed-metal stile and offset pull.
    box(-jamb + 0.29, g.height / 2 + 0.045, 0.071, 0.215, g.height - 0.094, 0.081, iron)
    box(-jamb + 0.29, 1.12, 0.135, 0.043, 0.698, 0.087, hardware)
    for (let i = 0; i < 3; i++) {
      plate(jamb - 0.18 - i * 0.111, g.height / 2 + 0.03, 0.04, 0.026, g.height - 0.26, hardware)
    }
    return
  }
  for (const sign of [-1, 1]) {
    for (const y of [0.32, g.height - 0.24]) {
      box((jamb - 0.06) * sign, y, 0.049, 0.187, 0.052, 0.046, iron)
    }
    const centre = g.height + g.crown + Math.abs(local(-g.half, 0, 0)[1] - local(g.half, 0, 0)[1]) / 2
    box(0.054 * sign, centre * 0.5 + 0.027, 0.048, 0.078, centre - 0.074, 0.057, modern ? style.leaf : iron)
    if (modern) {
      box(0.166 * sign, 1.065, 0.081, 0.035, 0.686, 0.107, hardware)
    } else {
      box(0.144 * sign, 1.06, 0.06, 0.119, 0.171, 0.067, bronze)
      box(0.164 * sign, 1.08, 0.124, 0.068, 0.068, 0.07, hardware)
      for (const h of [0.32, g.height - 0.24]) {
        const strap = style.profile === finish.timber && covered ? jamb * 0.66 : 0.288
        plate((jamb - strap / 2) * sign, h, 0.051, strap, 0.078, iron)
        plate((jamb - strap + 0.044) * sign, h, 0.056, 0.025, 0.025, hardware)
      }
    }
    if (style.profile === finish.iron) {
      const band = g.height * 0.25
      for (let i = 1; i < 8; i++) {
        const x = (sign * i * jamb) / 8
        const h = i % 2 ? 0.062 : 0.096
        const y = band + 0.14
        m.quad(
          local(x - 0.054, y, 0.064),
          local(x, y - h, 0.064),
          local(x + 0.054, y, 0.064),
          local(x, y + h, 0.064),
          i % 2 ? iron : brass,
        )
      }
    }
  }
}

export function entrance(streets: Streets, g: Gate, style: Palette, m: Work, fine: boolean) {
  const ground = (u: number) => {
    const [x, , z] = at(g, u, 0, -g.inset)
    return floor(streets, x, z)
  }
  const left = ground(-g.half),
    right = ground(g.half)
  const local: Local = (u, h, d) => at(g, u, mix(left, right, 0.5 + u / (2 * g.half)) + h, d - g.inset)
  const level = (u: number) => Math.max(left, right) - mix(left, right, 0.5 + u / (2 * g.half))
  if (galleryGate(g.x, g.z)) {
    galleryEntrance(m, g, (u, h, d) => local(u, h + level(u), d), fine)
    if (!fine) drive(m, streets, g, style)
    return
  }

  // The eastern branch of the same drive has a smaller service gate.
  if (style.court === 'ochre' || (style.court === 'arch' && g.z < 1400)) {
    courtGate(m, g, style, (u, h, d) => local(u, h + level(u), d), fine)
    if (!fine) {
      if (style.court === 'arch') roundDrive(m, streets, g, style)
      else drive(m, streets, g, style)
    }
    return
  }
  if (style.crossing) {
    crossingGate(m, g, style, (u, h, d) => local(u, h + level(u), d), fine)
    if (!fine) drive(m, streets, g, style)
    return
  }
  const modern = style.profile === finish.louvre
  const r = random(Math.round(g.x * 14371) ^ Math.round(g.z * 3791))
  const covered = style.court
    ? false
    : style.frontage
      ? style.frontage === 'portico'
      : g.depth >= 3.7 && r() < (modern ? 0.44 : style.profile === finish.timber ? 0.34 : 0.13)
  const camera = !style.frontage && r() < (modern ? 0.61 : 0.26)
  const vertical = !style.frontage && modern && r() < 0.42
  const seat = covered ? Math.max(2.275, g.height + g.crown + 0.19) : g.height + 0.224
  if (covered) {
    const lintel = style.frontage === 'portico' ? { ...style, wall: 0x593a2c } : style
    canopy(m, (u, h, d) => local(u, seat + level(u) + h, d), g.half + g.post / 2 + 0.118, lintel, fine)
  }
  for (const sign of [-1, 1]) {
    const u = sign * g.half
    const postTop = seat + level(u)
    const post = (y: number, w: number, height: number, tint: number) => {
      const q = local(u, y, 0)
      m.box(q[0], q[1], q[2], w, height, w, tint, g.ux, g.uz)
    }
    if (style.frontage) {
      const [x, y, z] = local(u, 0, 0)
      neighbourPier(
        m,
        style,
        (v, h, d) => [x + g.ux * v - g.uz * d, y + h, z + g.uz * v + g.ux * d],
        g.post,
        postTop,
        fine,
        covered,
      )
    } else if (!fine) {
      post(postTop / 2 - 0.1, g.post, postTop + 0.2, style.stone ? limestone : style.wall)
      if (!covered) post(postTop + 0.04, g.post + 0.112, 0.084, style.cap)
    } else {
      post(0.124, g.post + 0.056, 0.427, style.plinth)
      if (!modern) {
        post(0.353, g.post + 0.033, 0.043, limestone)
        post(postTop - 0.079, g.post + 0.038, 0.105, style.plinth)
        post(postTop - 0.026, g.post + 0.072, 0.05, limestone)
      }
    }
    if (fine) {
      if (covered && !modern && style.lamps) {
        const d = g.post / 2
        const center = u - sign * 0.05
        const q = local(center, 1.811, d + 0.045)
        m.box(...q, 0.184, 0.287, 0.119, iron, g.ux, g.uz, true)
        const pane = (x: number, y: number) => local(center + x, y, d + 0.108)
        m.glass(pane(-0.068, 1.714), pane(0.068, 1.714), pane(0.068, 1.908), pane(-0.068, 1.908))
      } else if (!covered && style.lamps) light(m, g, u, local(u, postTop + 0.082, 0)[1], modern)
      else if (!style.frontage && !covered && !modern) post(postTop + 0.113, g.post - 0.006, 0.071, limestone)
    }
  }

  if (g.open) {
    // Paired folding leaves parked against each return. Each panel is
    // hinged beside its own pier, clear of the through drive.
    for (const sign of [-1, 1]) {
      const u = sign * g.half
      const leaf = (d: number, h: number, offset: number) => local(u + sign * (offset + 0.24 * d), h, -d)
      for (const offset of [-0.054, 0.054]) {
        if (!fine) {
          m.face(
            leaf(0.11, 0.095, offset),
            leaf(1.04, 0.095, offset),
            leaf(1.04, g.height - 0.08, offset),
            leaf(0.11, g.height - 0.08, offset),
            style.leaf,
            finish.iron,
            0.52,
            0,
            0.82,
          )
        } else {
          for (const d of [0.11, 1.04])
            m.box(...leaf(d, g.height / 2, offset), 0.061, g.height - 0.09, 0.062, style.leaf, g.ux, g.uz)
          for (const h of [0.126, g.height - 0.087]) {
            const dx = -g.uz + sign * 0.24 * g.ux,
              dz = g.ux + sign * 0.24 * g.uz
            m.box(...leaf(0.575, h, offset), 0.97, 0.075, 0.061, iron, dx / 1.0284, dz / 1.0284)
          }
        }
      }
    }
    if (!fine) drive(m, streets, g, style)
    return
  }

  const jamb = g.half - g.post / 2 + 0.012
  const top = (u: number) => g.height + level(u) + g.crown * (1 - (u / jamb) ** 2)
  if (style.frontage) gateTrim(m, style, (u, h, d) => local(u, h + level(u), d), jamb, g.height, fine)
  const n = g.crown ? 8 : 2
  for (let i = 0; i < n; i++) {
    const a = jamb * ((2 * i) / n - 1),
      b = jamb * ((2 * (i + 1)) / n - 1)
    const x = top(a),
      y = top(b)
    if (fine) {
      m.quad(
        local(a, x - 0.069, 0.061),
        local(b, y - 0.069, 0.061),
        local(b, y + 0.026, 0.061),
        local(a, x + 0.026, 0.061),
        modern ? style.leaf : iron,
      )
      m.quad(
        local(a, x + 0.026, 0.061),
        local(b, y + 0.026, 0.061),
        local(b, y + 0.026, -0.053),
        local(a, x + 0.026, -0.053),
        modern ? style.leaf : iron,
      )
    } else if (vertical) {
      // Turn the extruded louvre section through 90 degrees for narrow battens.
      m.face(
        local(b, 0.062, 0.029),
        local(b, y, 0.029),
        local(a, x, 0.029),
        local(a, 0.062, 0.029),
        style.leaf,
        finish.louvre,
        1,
      )
    } else {
      m.face(
        local(a, 0.062, 0.029),
        local(b, 0.062, 0.029),
        local(b, y, 0.029),
        local(a, x, 0.029),
        style.leaf,
        style.profile,
        2 / n,
        (2 * i) / n,
        0.72,
      )
    }
  }
  if (fine) {
    fittings(m, g, local, style, covered, camera && !(covered && !modern && style.lamps))
    m.quad(
      local(-jamb, 0.085, 0.057),
      local(jamb, 0.085, 0.057),
      local(jamb, 0.166, 0.057),
      local(-jamb, 0.166, 0.057),
      iron,
    )
  } else {
    drive(m, streets, g, style)
  }
}
