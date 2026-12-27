import { mix } from '../math.ts'
import { finish, Work } from './finishes.ts'
import { at } from './layout.ts'
import type { Gate, Palette } from './layout.ts'
import type { Streets } from '../world/town.ts'
import type { V } from '../world/batch.ts'

const bronze = 0x464039,
  iron = 0x303534,
  brass = 0xc4a16c,
  limestone = 0xe6dbca

function floor(s: Streets, x: number, z: number) {
  return s.index ? s.surface(x, z) : s.height(x, z) + 0.135
}

function drive(m: Work, streets: Streets, g: Gate, style: Palette) {
  // The face of each entrance meets the back of the pavement, never its kerb.
  let lip = 1.04
  for (const u of [0, g.span, -g.span]) {
    const [x, , z] = at(g, u, 0, 0)
    lip = Math.min(lip, (streets.nearest(x, z)?.edge ?? 2.5) - 1.76)
  }
  function point(u: number, d: number): V {
    const [x, , z] = at(g, u, 0, d)
    return [x, floor(streets, x, z) + 0.044, z]
  }
  function course(d: number, half: number) {
    return [point(-half, d), point(0.12 - half, d), point(0, d), point(half - 0.12, d), point(half, d)]
  }
  let last = course(lip, g.span - 0.15)
  const end = (a: V): V => [a[0], a[1] - 0.126, a[2]]
  const edge = (a: V, b: V) => m.quad(end(a), end(b), b, a, 0xb5a693)
  edge(last[0], last[2])
  edge(last[2], last[4])
  function lay(d: number, w: number) {
    const next = course(d, w)
    edge(next[0], last[0])
    edge(last[4], next[4])
    m.quad(last[0], last[1], next[1], next[0], limestone)
    m.quad(last[3], last[4], next[4], next[3], limestone)
    for (let i = 1; i <= 2; i++) {
      m.face(last[i], last[i + 1], next[i + 1], next[i], style.drive, finish.pavers, 0.5, (i - 1) * 0.5, 0.94, 1)
    }
    last = next
  }
  lay(-g.inset, g.half - 0.07)
  const n = Math.ceil((g.depth - g.inset) / 1.85)
  for (let i = 1; i <= n; i++) {
    const t = i / n
    lay(-mix(g.inset, g.depth, t), mix(g.half - 0.07, 1.56, Math.min(1, t * 2)))
  }
  edge(last[4], last[2])
  edge(last[2], last[0])
}

type Local = (u: number, h: number, d: number) => V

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

function fittings(m: Work, g: Gate, local: Local, style: Palette) {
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
  box(-g.half, 1.08, depth + 0.02, 0.35, 0.146, 0.05, modern ? iron : bronze)
  plate(-g.half, 1.08, depth + 0.047, 0.303, 0.054, 0x201f1c)
  box(-g.half, 1.129, depth + 0.055, 0.316, 0.028, 0.06, hardware)
  box(g.half, 1.32, depth + 0.022, 0.144, 0.308, 0.043, modern ? iron : bronze)
  plate(g.half, 1.32, depth + 0.045, 0.123, 0.282, 0xa19b8e)
  plate(g.half, 1.398, depth + 0.048, 0.105, 0.095, 0x283335)
  plate(g.half, 1.41, depth + 0.049, 0.039, 0.036, 0x617b7e)
  for (let i = 0; i < 4; i++) plate(g.half, 1.328 - i * 0.014, depth + 0.048, 0.076, 0.006, iron)
  box(g.half, 1.225, depth + 0.061, 0.055, 0.039, 0.026, hardware)

  const jamb = g.half - g.post / 2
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
      box((jamb - 0.06) * sign, y, 0.065, 0.187, 0.052, 0.035, iron)
    }
    const centre = g.height + g.crown + Math.abs(local(-g.half, 0, 0)[1] - local(g.half, 0, 0)[1]) / 2
    box(0.054 * sign, centre * 0.5 + 0.027, 0.048, 0.078, centre - 0.074, 0.057, modern ? style.leaf : iron)
    if (modern) {
      box(0.166 * sign, 1.065, 0.108, 0.035, 0.686, 0.072, hardware)
    } else {
      box(0.164 * sign, 1.06, 0.086, 0.096, 0.171, 0.047, bronze)
      box(0.164 * sign, 1.08, 0.132, 0.068, 0.068, 0.064, hardware)
      for (const h of [0.23, g.height - 0.23]) {
        plate((jamb - 0.156) * sign, h, 0.074, 0.262, 0.078, iron)
        plate((jamb - 0.255) * sign, h, 0.076, 0.025, 0.025, hardware)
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
  const modern = style.profile === finish.louvre
  for (const sign of [-1, 1]) {
    const u = sign * g.half
    const postTop = g.height + 0.224 + level(u)
    const post = (y: number, w: number, height: number, tint: number) => {
      const q = local(u, y, 0)
      m.box(q[0], q[1], q[2], w, height, w, tint, g.ux, g.uz)
    }
    if (!fine) {
      post(postTop / 2 - 0.1, g.post, postTop + 0.2, style.stone ? limestone : style.wall)
      post(postTop + 0.04, g.post + 0.112, 0.084, style.cap)
    } else {
      post(0.124, g.post + 0.056, 0.427, style.plinth)
      post(0.353, g.post + 0.033, 0.043, limestone)
      post(postTop - 0.079, g.post + 0.038, 0.105, style.plinth)
      post(postTop - 0.026, g.post + 0.072, 0.05, limestone)
      if (style.lamps) light(m, g, u, local(u, postTop + 0.082, 0)[1], modern)
      else if (!modern) post(postTop + 0.113, g.post - 0.006, 0.071, limestone)
    }
  }

  const jamb = g.half - g.post / 2 + 0.012
  const top = (u: number) => g.height + level(u) + g.crown * (1 - (u / jamb) ** 2)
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
    fittings(m, g, local, style)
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
