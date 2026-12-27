import type { V } from '../world/batch.ts'
import { finish, type Work } from './finishes.ts'
import type { Gate, Palette } from './layout.ts'

type Local = (u: number, h: number, d: number) => V
type Block = (u: number, h: number, d: number, w: number, height: number, depth: number, tint: number) => void
const iron = 0x2d2d2b,
  edge = 0x534e46

// The pan tiles stay on the shared atlas. In the close pass the covers
// overhang the cornice, with open, shaded ends visible from the pavement.
function coping(m: Work, p: Local, box: Block, half: number, y: number, arch: boolean, fine: boolean) {
  const reach = arch ? 0.42 : 0.64
  const ridge = y + (arch ? 0.15 : 0.32)
  const run = arch ? half : half - reach
  const n = Math.round((2 * half) / (arch ? 0.186 : 0.212))
  const pitch = (2 * half) / n
  if (!fine) {
    for (const sign of [-1, 1]) {
      const d = sign * reach,
        u = sign * half
      m.course(
        p(-half, y, d),
        p(half, y, d),
        p(run, ridge, 0),
        p(-run, ridge, 0),
        0xd6a06d,
        0,
        n / 16,
        1 / 32,
        90,
        18,
        0.69,
      )
      m.triangle(
        m.vertex(p(u, y, -reach), 0x995d3c),
        m.vertex(p(u, y, reach), 0x995d3c),
        m.vertex(p(sign * run, ridge, 0), 0xd09a6a),
      )
    }
    m.quad(p(-half, y, reach), p(half, y, reach), p(half, y, -reach), p(-half, y, -reach), 0x77492f)
    box(0, ridge + 0.009, 0, 2 * run + 0.038, 0.068, 0.146, 0xba8054)
    return
  }
  const clay = [0xca9062, 0xd5a473, 0xb47d54, 0xdbab7c, 0xbf9161, 0xb97451, 0xd4a26d]
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) * pitch - half
    const tint = clay[(i * 5 + Math.floor(i / 4)) % clay.length]
    const d = reach + 0.043 + (i % 3) * 0.006
    const top = y + pitch * 0.31
    const a = p(u - pitch * 0.36, y - 0.014, d),
      b = p(u - pitch * 0.16, top, d),
      c = p(u + pitch * 0.16, top, d),
      e = p(u + pitch * 0.36, y - 0.014, d)
    const back = reach - 0.225,
      h = y + ((ridge - y) * 0.225) / reach
    // At the hip the outside rows turn in to meet the sloping arris.
    const end = arch ? u : Math.max(-half + 0.25, Math.min(half - 0.25, u))
    const l = p(end - pitch * 0.13, h, back),
      r = p(end + pitch * 0.13, h, back)
    m.quad(a, b, l, p(end - pitch * 0.31, h - 0.063, back), tint)
    m.quad(b, c, r, l, tint)
    m.quad(c, e, p(end + pitch * 0.31, h - 0.063, back), r, tint)
    m.quad(a, b, c, e, 0x52392c)
    m.quad(b, c, p(u + pitch * 0.14, top - 0.014, d + 0.002), p(u - pitch * 0.14, top - 0.014, d + 0.002), 0xe0ae7a)
  }
}

// Tapered metal lantern with its lower finial just over the crown.
function lantern(m: Work, p: Local, box: Block, y: number, d: number, fine: boolean) {
  const base = y + 0.085,
    top = y + 0.495,
    z = d + 0.198
  const corner = (i: number, h: number, r: number) => p(i === 0 || i === 3 ? -r : r, h, z + (i < 2 ? r : -r))
  if (!fine) {
    box(0, base, z, 0.226, 0.047, 0.226, iron)
    box(0, top, z, 0.372, 0.043, 0.372, iron)
    box(0, top + 0.12, z, 0.042, 0.17, 0.042, iron)
    box(0, base - 0.043, z, 0.061, 0.075, 0.061, edge)
    box(0, top + 0.166, d + 0.09, 0.036, 0.038, 0.22, iron)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      const a = corner(i, base, 0.092),
        b = corner(j, base, 0.092),
        c = corner(j, top, 0.159),
        e = corner(i, top, 0.159)
      m.glass(a, b, c, e)
      m.quad(a, e, corner(i, top, 0.183), corner(i, base, 0.115), iron)
      m.triangle(
        m.vertex(corner(i, top + 0.02, 0.181), iron),
        m.vertex(corner(j, top + 0.02, 0.181), iron),
        m.vertex(p(0, top + 0.12, z), edge),
      )
    }
    return
  }
  const at = (h: number, r: number, s: number) => p(s * r, h, z + r + 0.002)
  m.quad(at(base, 0.092, -0.075), at(base, 0.092, 0.075), at(top, 0.159, 0.075), at(top, 0.159, -0.075), iron)

  for (const side of [-1, 1]) {
    m.quad(
      p(0, top + 0.153, z),
      p(0, top + 0.17, z),
      p(side * 0.24, top + 0.061, z),
      p(side * 0.222, top + 0.05, z),
      iron,
    )
    m.quad(
      p(side * 0.24, top + 0.061, z),
      p(side * 0.222, top + 0.05, z),
      p(side * 0.172, top + 0.012, z),
      p(side * 0.19, top + 0.006, z),
      iron,
    )
  }
  m.cylinder(...p(0, top + 0.197, z), 0.038, 0.009, 0.058, 8, 0xb89255)
}

// The closed leaves share the collision line. Keep the chalk portal open
// to views of its drive, while the older gate has a dark steel backing.
function leaves(m: Work, p: Local, box: Block, r: number, h: number, arch: boolean, fine: boolean) {
  const count = 2 * Math.round(r / (arch ? 0.123 : 0.176)),
    step = (2 * r) / count
  const z = -0.082
  const foot = arch ? 0.052 : 0.59
  if (!fine) {
    if (!arch)
      m.quad(p(-r, 0.04, z - 0.035), p(r, 0.04, z - 0.035), p(r, h, z - 0.035), p(-r, h, z - 0.035), 0x211f1f)
    m.course(
      p(-r, foot, z),
      p(r, foot, z),
      p(r, h, z),
      p(-r, h, z),
      arch ? 0x363632 : 0x68635c,
      finish.iron,
      count / 16,
      1.5 / 256,
      arch ? 14 : 34,
      arch ? 111 : 66,
    )
    box(0, (h + 0.04) / 2, z, 0.087, h - 0.04, 0.097, iron)
    if (arch) {
      // Preserve the upper rail when the narrow pickets mip out.
      box(0, foot + ((h - foot) * 88) / 111, z, 2 * r, 0.043, 0.057, iron)
    } else {
      box(0, h - 0.032, z, 2 * r, 0.065, 0.084, iron)
      box(0, foot, z, 2 * r, 0.079, 0.088, edge)
    }
    return
  }
  for (const side of [-1, 1]) {
    box(side * (r - 0.029), h / 2 + 0.015, z, 0.06, h - 0.03, 0.078, iron)
    box(side * 0.084, 1.045, z + 0.017, 0.075, 0.153, 0.064, iron)
    m.cylinder(...p(side * 0.084, 1.038, z + 0.076), 0.032, 0.027, 0.043, 6, 0xa7895e)
    if (arch) continue
    const left = (side * r) / 2 - r / 2 + 0.107,
      right = left + r - 0.214
    const frame = (x: number, t: number) => [
      p(left + x, 0.105 + x, t),
      p(right - x, 0.105 + x, t),
      p(right - x, 0.478 - x, t),
      p(left + x, 0.478 - x, t),
    ]
    const a = frame(0, z - 0.034),
      b = frame(0.043, z + 0.013)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      m.quad(a[i], a[j], b[j], b[i], i === 2 ? 0x666058 : 0x3c3936)
    }
    m.quad(b[0], b[1], b[2], b[3], 0x292725)
    const u = (side * r) / 2
    m.quad(
      p(u - 0.083, 0.29, z + 0.018),
      p(u, 0.202, z + 0.018),
      p(u + 0.083, 0.29, z + 0.018),
      p(u, 0.378, z + 0.018),
      edge,
    )
    m.quad(
      p(u - 0.034, 0.29, z + 0.022),
      p(u, 0.251, z + 0.022),
      p(u + 0.034, 0.29, z + 0.022),
      p(u, 0.329, z + 0.022),
      0xa18a66,
    )
  }
  // Wrought links at the head, midrail and foot of the old grille.
  if (!arch) {
    for (const y of [foot + 0.104, (h + foot) / 2, h - 0.13]) {
      for (let i = 0; i < count; i += 2) {
        const u = i * step - r,
          mid = u + step
        const knot = (x: number, t: number) => p(x, y + t, z + 0.026)
        for (const s of [-1, 1]) {
          m.quad(knot(u, -s * 0.015), knot(mid, s * 0.067), knot(mid, s * 0.096), knot(u, s * 0.015), edge)
          m.quad(
            knot(mid, s * 0.067),
            knot(mid + step, -s * 0.015),
            knot(mid + step, s * 0.015),
            knot(mid, s * 0.096),
            edge,
          )
        }
      }
    }
  }
}

// A small pierced terracotta wall light and the call plate beneath it.
function sconce(m: Work, p: Local, box: Block, u: number, d: number, fine: boolean) {
  const front = d + 0.183
  if (!fine) {
    box(u, 1.83, d + 0.086, 0.214, 0.317, 0.185, 0xb96e40)
    box(u, 1.985, d + 0.091, 0.265, 0.048, 0.231, 0xce8a59)
    box(u, 1.674, d + 0.091, 0.255, 0.043, 0.223, 0xd39260)
    return
  }
  const cap = (y: number, w: number, z: number) => [
    p(u - w, y, d - 0.005),
    p(u - w, y, d + z),
    p(u + w, y, d + z),
    p(u + w, y, d - 0.005),
  ]
  const a = cap(2.005, 0.129, 0.2),
    b = cap(2.126, 0.043, 0.098)
  for (let i = 0; i < 3; i++) m.quad(a[i], a[i + 1], b[i + 1], b[i], 0xc88351)
  box(u, 2.143, d + 0.05, 0.107, 0.042, 0.128, 0xda9465)
  for (const [x, y] of [
    [0, 1.83],
    [-0.056, 1.874],
    [0.056, 1.874],
    [-0.056, 1.786],
    [0.056, 1.786],
  ]) {
    const opening = (s: number, z: number) =>
      [p(u + x - s, y, z), p(u + x, y - s * 1.5, z), p(u + x + s, y, z), p(u + x, y + s * 1.5, z)] as const
    m.quad(...opening(0.027, front), 0x483325)
    m.glass(...opening(0.015, front + 0.003))
  }
  box(u, 1.48, d + 0.016, 0.154, 0.168, 0.039, edge)
  box(u, 1.48, d + 0.038, 0.126, 0.14, 0.014, 0xb4ab99)
  box(u, 1.458, d + 0.052, 0.056, 0.032, 0.024, iron)
}

// Spring the opening directly from the clear distance between jambs.
// Each strip closes both spandrels and the underside of the barrel.
function opening(m: Work, p: Local, r: number, spring: number, top: number, d: number, wall: number) {
  const n = 20
  const point = (i: number, z: number) => {
    const a = Math.PI * (i / n - 0.5)
    return p(r * Math.sin(a), spring + r * Math.cos(a), z)
  }
  for (let i = 0; i < n; i++) {
    const a = point(i, d),
      b = point(i + 1, d),
      c = point(i + 1, -d),
      e = point(i, -d)
    m.quad(a, b, c, e, 0xd7d0c3)
    const x = r * Math.sin(Math.PI * (i / n - 0.5)),
      u = r * Math.sin(Math.PI * ((i + 1) / n - 0.5))
    for (const z of [-d, d]) {
      m.course(
        z > 0 ? a : e,
        z > 0 ? b : c,
        p(u, top, z),
        p(x, top, z),
        wall,
        finish.lime,
        (u - x) / 4,
        x / 4,
        37,
        85,
        0.94,
      )
    }
  }
}

export function courtGate(m: Work, g: Gate, style: Palette, p: Local, fine: boolean) {
  const arch = style.court === 'arch'
  const box: Block = (u, h, d, w, height, depth, tint) =>
    m.box(...p(u, h, d), w, height, depth, tint, g.ux, g.uz, true)
  const r = g.half - g.post / 2
  const outer = Math.min(g.span - 0.15, r + Math.max(g.post, arch ? 0.714 : 0.54))
  const width = outer - r,
    d = arch ? 0.229 : 0.29
  const spring = arch ? Math.max(1.94, g.height) : Math.max(2.33, g.height + 0.125)
  const top = spring + (arch ? r + 0.89 : 0.364)
  const wall = style.wall
  leaves(m, p, box, r, spring - (arch ? 0.061 : 0.103), arch, fine)
  coping(m, p, box, outer + 0.14, top + 0.136, arch, fine)
  if (arch) lantern(m, p, box, spring + r, d, fine)
  else sconce(m, p, box, r + Math.min(width / 2, 0.216), d, fine)

  if (fine) {
    box(0, top + 0.024, 0, outer * 2 + 0.071, 0.064, 2 * d + 0.068, wall)
    box(0, top - 0.012, 0, outer * 2 + 0.033, 0.027, 2 * d + 0.034, arch ? 0xd8d1c5 : 0xa26244)
    return
  }
  box(0, top + 0.091, 0, outer * 2 + 0.165, 0.09, 2 * d + 0.178, wall)
  // A continuous bed under the projecting cornice, including at distance.
  box(0, top + 0.023, 0, outer * 2, 0.046, 2 * d, wall)
  for (const sign of [-1, 1]) {
    const x = sign * r,
      u = sign * outer
    for (const z of [-d, d])
      m.face(
        p(x, -0.32, z),
        p(u, -0.32, z),
        p(u, top, z),
        p(x, top, z),
        wall,
        finish.lime,
        (sign * width) / 4,
        x / 4,
        0.72,
      )
    m.face(p(u, -0.32, -d), p(u, -0.32, d), p(u, top, d), p(u, top, -d), wall, finish.lime, d / 2, 0, 0.68)
    m.face(
      p(x, -0.32, -d),
      p(x, -0.32, d),
      p(x, spring, d),
      p(x, spring, -d),
      wall,
      finish.lime,
      d / 2,
      0,
      0.64,
      0.77,
    )
    if (!arch) continue
    box(sign * (r + width / 2), spring - 0.035, 0, width + 0.105, 0.075, 2 * d + 0.11, wall)
    box(sign * (r + width / 2), spring - 0.092, 0, width + 0.053, 0.041, 2 * d + 0.053, 0xe6e2d9)
    // Curved shoulders tucked behind the splayed return walls.
    const wing = Math.min(0.66, g.span - outer - 0.035)
    const shoulder = (i: number, z: number) => {
      const a = i / 5
      const y = style.height + 0.06 + (spring + 0.96 - style.height) * (1 - a) * (1 - a)
      return p(u + sign * wing * a, y, z)
    }
    for (let i = 0; i < 5; i++) {
      for (const z of [-0.162, 0.162])
        m.quad(
          p(u + (sign * wing * i) / 5, -0.28, z),
          p(u + (sign * wing * (i + 1)) / 5, -0.28, z),
          shoulder(i + 1, z),
          shoulder(i, z),
          wall,
        )
      m.quad(shoulder(i, 0.162), shoulder(i + 1, 0.162), shoulder(i + 1, -0.162), shoulder(i, -0.162), wall)
    }
    const end = u + sign * wing
    m.quad(p(end, -0.28, -0.162), p(end, -0.28, 0.162), shoulder(5, 0.162), shoulder(5, -0.162), wall)
  }
  if (arch) opening(m, p, r, spring, top, d, wall)
  else {
    for (const z of [-d, d])
      m.course(
        p(-r, spring, z),
        p(r, spring, z),
        p(r, top, z),
        p(-r, top, z),
        wall,
        finish.lime,
        r / 2,
        -r / 4,
        76,
        46,
      )
    m.quad(p(-r, spring, -d), p(r, spring, -d), p(r, spring, d), p(-r, spring, d), 0xa6613c)
  }
}
