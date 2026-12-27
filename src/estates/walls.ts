import { distance, mix, random } from '../math.ts'
import type { Point } from '../math.ts'
import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { finish, Work } from './finishes.ts'
import { hinge } from './layout.ts'
import type { Palette, Plot } from './layout.ts'

interface Section extends Point {
  y: number
  nx: number
  nz: number
}

function corner(a: Section, h: number, d: number): V {
  return [a.x + a.nx * d, a.y + h, a.z + a.nz * d]
}

function normal(a: Point, b: Point) {
  const length = distance(a, b)
  return { x: (a.z - b.z) / length, z: (b.x - a.x) / length }
}

// Mitres keep both faces and the coping continuous around curved streets.
function section(streets: Streets, points: Point[], i: number, start: number, end: number): Section {
  const p = points[i]
  const a = normal(points[Math.max(start, i - 1)], points[Math.max(start + 1, i)])
  const b = normal(points[Math.min(end - 1, i)], points[Math.min(end, i + 1)])
  const k = 1 / Math.max(0.85, 1 + a.x * b.x + a.z * b.z)
  return { ...p, nx: (a.x + b.x) * k, nz: (a.z + b.z) * k, y: streets.height(p.x, p.z) + 0.135 }
}

function pier(m: Work, p: Section, style: Palette, height: number, size: number, fine: boolean) {
  const { x, z, y, nx, nz } = p,
    norm = Math.hypot(nx, nz)
  const post = (h: number, w: number, high: number, tint: number) =>
    m.box(x, y + h, z, w, high, w, tint, nz / norm, -nx / norm)
  if (!fine) {
    post(height / 2 - 0.08, size, height + 0.16, style.stone ? 0xe7d8c4 : style.wall)
  } else {
    post(0.12, size + 0.04, 0.4, style.plinth)
    post(height - 0.036, size + 0.035, 0.068, style.plinth)
    post(height + 0.035, size + 0.106, 0.077, style.cap)
    if (style.tiled && height > 1.4) {
      // One glazed azulejo below the cap, centred on the street-facing pier.
      const tile = (u: number, v: number): V => {
        const d = size / 2 + 0.006
        return [x + (nx * d + nz * u) / norm, y + height - 0.34 + v, z + (nz * d - nx * u) / norm]
      }
      m.tile(tile(-0.095, -0.095), tile(0.095, -0.095), tile(0.095, 0.095), tile(-0.095, 0.095), 1 / 8)
    }
  }
}

const crown = (s: Section, h: number) => Math.max(h + 0.48, 2.05) + 0.12 * Math.sin(s.x * 0.61 + s.z * 0.28)

// A few untrimmed shoots grow from inside the clipped hedge. Keep all the
// foliage on the garden side and away from posts and splayed gate returns.
function shoots(m: Work, a: Section, b: Section, w: number, style: Palette) {
  if (w < 2.8) return
  const r = random(Math.round(a.x * 531) ^ Math.round(a.z * 3409))
  if (r() < 0.39) return
  const centre = 1.28 + r() * (w - 2.56)
  const p = crown(a, style.height),
    q = crown(b, style.height)
  function point(u: number, height: number, depth: number): V {
    const t = u / w
    return [
      mix(a.x + a.nx * depth, b.x + b.nx * depth, t),
      mix(a.y + p, b.y + q, t) + height,
      mix(a.z + a.nz * depth, b.z + b.nz * depth, t),
    ]
  }
  for (let i = -1; i <= 1; i++) {
    const u = centre + i * (0.29 + r() * 0.22),
      half = 0.32 + r() * 0.26
    const tip = (i ? 0.08 : 0.19) + 0.21 * r(),
      lean = r() * 0.28 - 0.14
    const d = -0.34 - 0.17 * r(),
      twist = 0.17 * (r() - 0.5)
    m.spray(
      point(u - half, -0.21, d),
      point(u + half, -0.21, d),
      point(u + half + lean, tip, d + twist),
      point(u - half + lean, tip, d - twist),
      style.hedge,
      r() < 0.5 ? 0 : 1,
    )
  }
}

function panel(
  m: Work,
  a: Section,
  b: Section,
  style: Palette,
  offset: number,
  fine: boolean,
  cheek: number,
  first: boolean,
  last: boolean,
) {
  const h = style.height,
    w = distance(a, b)
  const ha = h + Math.max(0, -cheek),
    hb = h + Math.max(0, cheek)
  const A = (y: number, d: number) => corner(a, y, d),
    B = (y: number, d: number) => corner(b, y, d)
  const modern = style.profile === finish.louvre
  const repeat = modern ? 5.6 : 3.84
  if (fine) {
    // Each cap is one course deep. The limewash already carries its shadow.
    if (style.stone) m.quad(A(ha - 0.052, 0.149), B(hb - 0.052, 0.149), B(hb, 0.149), A(ha, 0.149), 0xa89b88)
    m.course(
      A(ha - 0.01, 0.196),
      B(hb - 0.01, 0.196),
      B(hb + 0.075, 0.184),
      A(ha + 0.075, 0.184),
      style.cap,
      finish.pavers,
      w / repeat,
      offset / repeat,
      35,
      9,
      0.81,
    )
    m.quad(B(hb - 0.01, -0.192), A(ha - 0.01, -0.192), A(ha + 0.075, -0.18), B(hb + 0.075, -0.18), style.cap)
    m.course(
      A(ha + 0.075, 0.184),
      B(hb + 0.075, 0.184),
      B(hb + 0.075, -0.18),
      A(ha + 0.075, -0.18),
      style.cap,
      finish.pavers,
      w / repeat,
      offset / repeat,
      33,
      14,
    )
    if (style.base !== 'flush') {
      const clay = style.base === 'clay',
        stone = style.base === 'ashlar'
      const foot = stone ? (h < 1.3 ? 0.24 : 0.39) : clay ? 0.22 : 0.15
      const tint = clay ? 0xcb8e69 : style.plinth,
        span = clay ? 1.92 : 2.96
      // Rendered skirting, fired barro or two courses of cut limestone.
      const rows = Math.round(((foot + 0.17) * 256) / span)
      m.course(
        A(-0.17, 0.17),
        B(-0.17, 0.17),
        B(foot, 0.17),
        A(foot, 0.17),
        tint,
        clay ? finish.pavers : stone ? finish.stone : finish.lime,
        w / span,
        offset / span,
        (clay ? 80 : 68) - rows,
        rows,
        0.24,
      )
      m.quad(A(foot, 0.17), B(foot, 0.17), B(foot + 0.022, 0.144), A(foot + 0.022, 0.144), tint)
    }
    if (cheek && style.tiled) {
      m.tile(A(ha - 0.28, 0.151), B(hb - 0.28, 0.151), B(hb - 0.12, 0.151), A(ha - 0.12, 0.151), w / 1.27)
    }
    if (!cheek && style.hedge) shoots(m, a, b, w, style)
    return
  }

  const surface = style.stone ? finish.stone : finish.lime
  const span = style.stone ? 3.6 : repeat
  m.face(
    A(-0.24, 0.145),
    B(-0.24, 0.145),
    B(hb, 0.145),
    A(ha, 0.145),
    style.wall,
    surface,
    w / span,
    offset / span,
    0.64,
  )
  m.face(
    B(-0.24, -0.145),
    A(-0.24, -0.145),
    A(ha, -0.145),
    B(hb, -0.145),
    style.wall,
    surface,
    w / span,
    -(offset + w) / span,
    0.58,
    0.92,
  )
  m.quad(A(ha, 0.145), B(hb, 0.145), B(hb, -0.145), A(ha, -0.145), style.cap)
  if (cheek || !style.hedge) return

  // The hedge is behind the parapet, inset from each post. Leave the splayed
  // entrance free for visitors. The two shoulders break up the top silhouette.
  const leaf = style.hedge,
    cut = Math.min(0.34, w * 0.25)
  const left = first
    ? (y: number, d: number) => corner({ ...a, x: a.x + cut * a.nz, z: a.z - cut * a.nx }, y, d)
    : A
  const right = last
    ? (y: number, d: number) => corner({ ...b, x: b.x - cut * b.nz, z: b.z + cut * b.nx }, y, d)
    : B
  const p = crown(a, h),
    q = crown(b, h)
  m.face(
    left(ha - 0.26, -0.21),
    right(hb - 0.26, -0.21),
    right(q - 0.12, -0.24),
    left(p - 0.12, -0.24),
    leaf,
    finish.privet,
    w / 2.8,
    offset / 2.8,
    0.52,
    0.97,
  )
  m.face(
    left(p - 0.12, -0.24),
    right(q - 0.12, -0.24),
    right(q, -0.69),
    left(p, -0.69),
    leaf,
    finish.privet,
    w / 2.8,
    offset / 2.8,
    0.98,
    1.22,
  )
  m.face(
    right(-0.22, -0.77),
    left(-0.22, -0.77),
    left(p, -0.69),
    right(q, -0.69),
    leaf,
    finish.privet,
    w / 2.8,
    -offset / 2.8,
    0.36,
    0.92,
  )
  for (const side of [-1, 1]) {
    if (side === -1 ? !first : !last) continue
    const f = side === -1 ? left : right,
      top = side === -1 ? p : q
    m.face(
      f(-0.16, -0.77),
      f(-0.16, -0.21),
      f(top - 0.12, -0.24),
      f(top, -0.69),
      leaf,
      finish.privet,
      0.27,
      0,
      0.37,
      0.83,
    )
  }
}

// A smaller pedestrian leaf in the outer wall of wider plots. The deep
// surround projects past the coping, with a sheltered jamb and a tiled lintel.
function sideDoor(streets: Streets, plot: Plot, m: Work, fine: boolean) {
  const { style, gate, entry, points } = plot
  if (!gate || style.hedge || style.height < 1.43 || gate.span < 3.08) return
  const a = points[entry + 1],
    b = points[entry + 2],
    length = distance(a, b)
  if (length < 5.5) return
  const dx = (b.x - a.x) / length,
    dz = (b.z - a.z) / length
  const x = a.x + dx * 2.32,
    z = a.z + dz * 2.32,
    y = streets.height(x, z) + 0.135
  const modern = style.profile === finish.louvre
  const wood = style.profile === finish.timber
  const shade = wood || modern ? style.leaf : 0x46514a
  const f = (u: number, h: number, d: number): V => [x + dx * u - dz * d, y + h, z + dz * u + dx * d]
  const box = (u: number, h: number, d: number, w: number, height: number, depth: number, color: number) => {
    const c = f(u, h, d)
    m.box(c[0], c[1], c[2], w, height, depth, color, dx, dz)
  }
  if (!fine) {
    box(0, 1.012, 0, 1.53, 2.407, 0.416, style.stone ? 0xe5d8c4 : style.wall)
    m.face(
      f(-0.52, -0.06, 0.212),
      f(0.52, -0.06, 0.212),
      f(0.52, 1.981, 0.212),
      f(-0.52, 1.981, 0.212),
      shade,
      wood ? finish.timber : finish.louvre,
      0.59,
      0,
      0.66,
      0.95,
    )
    box(0, 2.249, 0, 1.675, 0.079, 0.565, style.cap)
  } else {
    for (const sign of [-1, 1]) {
      box(0.546 * sign, 0.941, 0.23, 0.088, 2.106, 0.119, style.plinth)
    }
    box(0, 2.016, 0.229, 1.188, 0.086, 0.117, style.plinth)
    box(0, 0.017, 0.19, 1.28, 0.145, 0.307, 0xd9cbb7)
    box(-0.344, 1.047, 0.23, 0.087, modern ? 0.482 : 0.152, 0.054, 0x373c39)
    box(-0.344, 1.064, 0.279, 0.058, modern ? 0.404 : 0.062, 0.076, 0xc1a378)
    if (!modern)
      m.tile(f(-0.55, 2.07, 0.216), f(0.55, 2.07, 0.216), f(0.55, 2.199, 0.216), f(-0.55, 2.199, 0.216), 1)
  }
}

export function walls(streets: Streets, plot: Plot, m: Work, fine: boolean) {
  const { points, style, gate, entry, endPost } = plot
  function run(path: Point[], start: number, end: number, cheek = 0) {
    let a = section(streets, path, start, start, end)
    if (!cheek) pier(m, a, style, style.height + 0.09, 0.386, fine)
    let offset = 0
    for (let i = start; i < end; i++) {
      const origin = a,
        dest = section(streets, path, i + 1, start, end)
      const count = Math.ceil(distance(a, dest) / (style.hedge ? 6.8 : 8))
      const normalAtEdge = normal(a, dest)
      for (let j = 1; j <= count; j++) {
        const t = j / count,
          x = mix(origin.x, dest.x, t),
          z = mix(origin.z, dest.z, t)
        const b: Section =
          j === count
            ? dest
            : {
                x,
                z,
                nx: normalAtEdge.x,
                nz: normalAtEdge.z,
                y: streets.height(x, z) + 0.135,
              }
        panel(m, a, b, style, offset, fine, cheek, i === start && j === 1, i === end - 1 && j === count)
        offset += distance(a, b)
        if (fine && j < count && !style.stone && !style.hedge) {
          // Shallow engaged piers are only visible up close.
          m.box(b.x, b.y + style.height / 2 - 0.04, b.z, 0.29, style.height + 0.08, 0.373, style.wall, b.nz, -b.nx)
        }
        a = b
      }
    }
    if (cheek) return
    if (end !== points.length - 1 || endPost) {
      pier(m, a, style, style.height + 0.09, 0.386, fine)
    } else {
      // The next plot supplies the shared pier. Its parapet can be lower.
      const h = style.height
      if (fine) {
        m.quad(
          corner(a, h - 0.01, 0.196),
          corner(a, h - 0.01, -0.192),
          corner(a, h + 0.075, -0.18),
          corner(a, h + 0.075, 0.184),
          style.cap,
        )
      } else {
        m.quad(
          corner(a, -0.24, 0.145),
          corner(a, -0.24, -0.145),
          corner(a, h, -0.145),
          corner(a, h, 0.145),
          style.wall,
        )
      }
    }
  }
  if (!gate) return run(points, 0, points.length - 1)
  const rise = style.profile === finish.louvre ? 0.042 : Math.min(0.77, (gate.height - style.height + 0.08) * 0.87)
  run(points, 0, entry)
  run([points[entry], hinge(gate, -1)], 0, 1, rise)
  run([hinge(gate, 1), points[entry + 1]], 0, 1, -rise)
  run(points, entry + 1, points.length - 1)
  sideDoor(streets, plot, m, fine)
}
