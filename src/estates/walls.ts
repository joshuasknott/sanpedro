import { distance, mix, random } from '../math.ts'
import type { Point } from '../math.ts'
import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { finish, Work } from './finishes.ts'
import { bendDoor, fairway, sideScreen } from './crossing.ts'
import { canopy } from './gates.ts'
import { courtyardReturn } from './court-finish.ts'
import { courtDoor } from './court-doors.ts'
import { neighbourPier, gardenTrim } from './neighbours.ts'
import { hinge } from './layout.ts'
import type { Palette, Plot } from './layout.ts'
import { hedge, type Section } from './hedge.ts'

// Choose once for the whole frontage, independently of the layout RNG.
function masonry(plot: Plot) {
  const { style, points } = plot
  if (style.frontage || style.crossing || style.court) {
    const rail = style.frontage === 'railings'
    return {
      screen: rail ? 0.61 : 0,
      stone: finish.stone,
      pitched: style.court === 'ochre' || style.court === 'orchard',
      edge: rail ? 0.018 : 0.048,
      cap: rail ? style.leaf : style.cap,
      band: false,
      cabinet: false,
    }
  }
  const r = random(Math.round(points[0].x * 3191) ^ Math.round(points[0].z * 17077))
  const modern = style.profile === finish.louvre
  const screen = style.height > 1.45 && !style.stone && r() < (style.hedge ? 0.29 : 0.48)
  const split = r() < (modern ? 0.72 : 0.35)
  const pitched = !modern && !screen && (style.tiled || r() < 0.28)
  return {
    screen: screen ? (modern ? 0.45 : 0.63) : 0,
    stone: split ? finish.ledge : finish.stone,
    pitched,
    edge: pitched ? 0.039 : modern ? 0.046 : 0.075,
    cap: screen ? (modern ? style.leaf : style.wall) : style.cap,
    band: !screen && !style.stone && style.height > 1.4 && r() < 0.55,
    cabinet: r() < (plot.gate ? 0.67 : 0.36),
  }
}

type Masonry = ReturnType<typeof masonry>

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
  if (style.frontage) {
    const { frontage } = style
    const top =
      frontage === 'pyramids'
        ? 2.02
        : frontage === 'railings'
          ? 2.13
          : frontage === 'portico'
            ? 1.88
            : frontage === 'courtyard'
              ? height
              : 2.12
    neighbourPier(
      m,
      style,
      (u, h, d) => [x + (nz * u + nx * d) / norm, y + h, z + (nz * d - nx * u) / norm],
      size,
      top,
      fine,
    )
    return
  }
  const post = (h: number, w: number, high: number, tint: number) =>
    m.box(x, y + h, z, w, high, w, tint, nz / norm, -nx / norm)
  if (style.court) {
    if (!fine && style.court === 'ochre') courtyardReturn(m, x, y, z, style)
    if (!fine) post(height / 2 - 0.08, size, height + 0.16, style.wall)
    else post(height + 0.016, size + 0.053, 0.052, style.cap)
    return
  }
  if (style.crossing) {
    if (style.crossing === 'court') height = 1.68
    if (!fine) post(height / 2 - 0.08, size, height + 0.16, style.wall)
    else if (style.crossing !== 'slats') post(height + 0.015, size + 0.048, 0.04, style.cap)
    return
  }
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

function panel(
  m: Work,
  a: Section,
  b: Section,
  style: Palette,
  trim: Masonry,
  offset: number,
  fine: boolean,
  cheek: number,
) {
  const h = style.height,
    w = distance(a, b)
  const ha = h + Math.max(0, -cheek),
    hb = h + Math.max(0, cheek)
  const A = (y: number, d: number) => corner(a, y, d),
    B = (y: number, d: number) => corner(b, y, d)
  const modern = style.profile === finish.louvre
  const repeat = modern ? 5.6 : 3.84
  const screen = cheek ? 0 : trim.screen
  const sill = h - screen
  const cap = cheek ? style.cap : trim.cap
  const edge = trim.edge
  if (fine) {
    if (!cheek && style.frontage) gardenTrim(m, style, A, B, w)
    if (screen) {
      m.quad(A(sill - 0.05, 0.163), B(sill - 0.05, 0.163), B(sill, 0.163), A(sill, 0.163), style.wall)
      m.quad(A(sill, 0.163), B(sill, 0.163), B(sill, 0.145), A(sill, 0.145), style.wall)
    } else if (trim.band && !cheek) {
      // A string course with a sloping upper arris and a recessed shadow line.
      m.quad(A(h - 0.29, 0.153), B(h - 0.29, 0.153), B(h - 0.254, 0.176), A(h - 0.254, 0.176), style.plinth)
      m.quad(A(h - 0.254, 0.176), B(h - 0.254, 0.176), B(h - 0.16, 0.176), A(h - 0.16, 0.176), style.wall)
      m.quad(A(h - 0.16, 0.176), B(h - 0.16, 0.176), B(h - 0.127, 0.144), A(h - 0.127, 0.144), style.wall)
    }
    if (screen && style.frontage === 'railings') return
    if (style.stone) m.quad(A(ha - 0.052, 0.149), B(hb - 0.052, 0.149), B(hb, 0.149), A(ha, 0.149), 0xa89b88)
    m.course(
      A(ha - 0.01, 0.196),
      B(hb - 0.01, 0.196),
      B(hb + edge, 0.184),
      A(ha + edge, 0.184),
      cap,
      finish.pavers,
      w / repeat,
      offset / repeat,
      35,
      9,
      0.81,
    )
    m.quad(B(hb - 0.01, -0.192), A(ha - 0.01, -0.192), A(ha + edge, -0.18), B(hb + edge, -0.18), cap)
    if (trim.pitched) {
      for (const d of [0.184, -0.18])
        m.course(
          A(ha + edge, d),
          B(hb + edge, d),
          B(hb + 0.136, 0),
          A(ha + 0.136, 0),
          cap,
          0,
          w / 3.84,
          offset / 3.84,
          90,
          18,
        )
    } else {
      m.course(
        A(ha + edge, 0.184),
        B(hb + edge, 0.184),
        B(hb + edge, -0.18),
        A(ha + edge, -0.18),
        cap,
        finish.pavers,
        w / repeat,
        offset / repeat,
        33,
        14,
      )
    }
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
        clay ? finish.pavers : stone ? trim.stone : finish.lime,
        w / span,
        offset / span,
        clay ? 80 - rows : stone ? 68 - rows : 13,
        rows,
        0.24,
      )
      m.quad(A(foot, 0.17), B(foot, 0.17), B(foot + 0.022, 0.144), A(foot + 0.022, 0.144), tint)
    }
    if (cheek && style.tiled && !style.court) {
      m.tile(A(ha - 0.28, 0.151), B(hb - 0.28, 0.151), B(hb - 0.12, 0.151), A(ha - 0.12, 0.151), w / 1.27)
    }
    return
  }

  const surface = style.stone ? trim.stone : finish.lime
  const span = style.stone ? 3.6 : repeat
  m.face(
    A(-0.24, 0.145),
    B(-0.24, 0.145),
    B(hb - screen, 0.145),
    A(ha - screen, 0.145),
    style.wall,
    surface,
    w / span,
    offset / span,
    0.64,
  )
  m.face(
    B(-0.24, -0.145),
    A(-0.24, -0.145),
    A(ha - screen, -0.145),
    B(hb - screen, -0.145),
    style.wall,
    surface,
    w / span,
    -(offset + w) / span,
    0.58,
    0.92,
  )
  if (screen) {
    // Set the openwork back from the rendered sill. Use a single double-sided
    // surface so oblique views through it don't produce two crossing grids.
    m.quad(A(sill, 0.145), B(sill, 0.145), B(sill, -0.145), A(sill, -0.145), style.wall)
    if (style.frontage === 'railings') {
      m.course(
        A(sill, 0.065),
        B(sill, 0.065),
        B(h, 0.065),
        A(h, 0.065),
        cap,
        finish.iron,
        w / 2.3,
        offset / 2.3,
        27,
        98,
      )
      m.course(
        A(sill, 0.077),
        B(sill, 0.077),
        B(sill + 0.17, 0.077),
        A(sill + 0.17, 0.077),
        cap,
        finish.screen,
        w / 1.14,
        offset / 1.14,
        4,
        24,
      )
      return
    }
    m.course(
      A(sill, 0.065),
      B(sill, 0.065),
      B(h, 0.065),
      A(h, 0.065),
      cap,
      finish.screen,
      w / 1.68,
      offset / 1.68,
      modern ? 84 : 4,
      modern ? 38 : 72,
      0.82,
    )
  }
  m.quad(A(ha - 0.01, 0.196), B(hb - 0.01, 0.196), B(hb - 0.01, -0.192), A(ha - 0.01, -0.192), cap)
}

// A recessed service cupboard on the last clear bay before the driveway.
// Keep its frame proud of the skirting, below any openwork, even on low walls.
function cabinet(m: Work, a: Section, b: Section, style: Palette, sill: number) {
  const w = distance(a, b)
  if (w < 2.05) return
  const dx = (b.x - a.x) / w,
    dz = (b.z - a.z) / w
  const t = 1 - Math.min(1.31 / w, 0.5)
  const x = mix(a.x, b.x, t),
    z = mix(a.z, b.z, t),
    y = mix(a.y, b.y, t)
  const point = (u: number, h: number, d: number): V => [x + dx * u - dz * d, y + h, z + dz * u + dx * d]
  const panel = (u: number, h: number, d: number, width: number, height: number, tint: number) => {
    const left = u - width / 2,
      right = u + width / 2
    m.quad(point(left, h, d), point(right, h, d), point(right, h + height, d), point(left, h + height, d), tint)
  }
  const tall = sill > 1.15 && style.profile !== finish.iron
  const base = tall ? 0.26 : 0.15
  const width = tall ? 0.58 : 0.43,
    height = tall ? 0.78 : 0.47
  const door = style.stone ? 0x96958b : tall ? 0xcacac0 : 0xaaa99c
  const q = point(0, base + height / 2, 0.17)
  m.box(...q, width, height, 0.136, 0x77786e, dx, dz, true)
  panel(0, base + 0.022, 0.242, width - 0.043, height - 0.044, door)
  panel(width / 2 - 0.083, base + height * 0.45, 0.246, 0.027, 0.048, 0x555449)
  for (let i = 0; i < 4; i++) panel(0, base + 0.069 + i * 0.023, 0.246, width * 0.56, 0.011, 0x676960)
  if (tall) {
    panel(0, base + 0.456, 0.246, 0.25, 0.165, 0x787a72)
    panel(0, base + 0.472, 0.25, 0.21, 0.133, 0x364346)
    panel(0, base + 0.51, 0.254, 0.139, 0.037, 0x9daca5)
  }
  for (const h of [base + 0.08, base + height - 0.136]) panel(0.02 - width / 2, h, 0.248, 0.024, 0.056, 0x454c49)
}

// A smaller pedestrian leaf in the outer wall of wider plots. The deep
// surround projects past the coping, with a sheltered jamb and a tiled lintel.
function sideDoor(streets: Streets, plot: Plot, m: Work, fine: boolean) {
  const { style, gate, entry, points } = plot
  if (!gate || !points[entry + 2] || style.hedge || style.height < 1.43 || gate.span < 3.08) return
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
  const roof = modern || style.tiled || gate.crown > 0.24
  if (roof) canopy(m, (u, h, d) => f(u, 2.212 + h, d), 0.874, style, fine)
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
    if (!roof) box(0, 2.249, 0, 1.675, 0.079, 0.565, style.cap)
  } else {
    for (const sign of [-1, 1]) {
      box(0.546 * sign, 0.941, 0.23, 0.088, 2.106, 0.119, style.plinth)
    }
    box(0, 2.016, 0.229, 1.188, 0.086, 0.117, style.plinth)
    box(0, 0.017, 0.19, 1.28, 0.145, 0.307, 0xd9cbb7)
    box(-0.344, 1.047, 0.23, 0.087, modern ? 0.482 : 0.152, 0.054, 0x373c39)
    box(-0.344, 1.064, 0.279, 0.058, modern ? 0.404 : 0.062, 0.076, 0xc1a378)
    if (!modern && !roof)
      m.tile(f(-0.55, 2.07, 0.216), f(0.55, 2.07, 0.216), f(0.55, 2.199, 0.216), f(-0.55, 2.199, 0.216), 1)
  }
}

// Shared lot lines have one two-sided wall, with a thin coping. The
// orchard and bare earth enclosures instead use tensioned wire on
// galvanised posts. Both follow the grade beneath the garden, including
// at the lower end of a sloping plot.
function division(streets: Streets, plot: Plot, m: Work, fine: boolean) {
  const mesh = plot.boundary === 'mesh'
  if (!mesh && fine) return
  const { points, style } = plot
  const h = mesh ? 1.68 : Math.min(1.77, Math.max(1.31, style.height - 0.1))
  const iron = 0x425343
  const last = points.length - 1
  let a = section(streets, points, 0, 0, last)
  for (let i = 1; i <= last; i++) {
    const end = section(streets, points, i, 0, last)
    const n = Math.ceil(distance(a, end) / (mesh ? 3.38 : 5.7))
    const start = a
    const face = normal(start, end)
    for (let j = 1; j <= n; j++) {
      const x = mix(start.x, end.x, j / n)
      const z = mix(start.z, end.z, j / n)
      const b = j === n ? end : { x, z, y: streets.height(x, z) + 0.135, nx: face.x, nz: face.z }
      const width = distance(a, b)
      if (!fine) {
        m.face(
          corner(a, -0.24, 0),
          corner(b, -0.24, 0),
          corner(b, h, 0),
          corner(a, h, 0),
          mesh ? iron : style.wall,
          mesh ? finish.mesh : finish.lime,
          width / (mesh ? 3.46 : 4.2),
          0,
          0.68,
        )
        if (mesh) {
          m.box(a.x, a.y + h / 2 - 0.04, a.z, 0.062, h + 0.17, 0.062, iron)
          if (i === last && j === n) m.box(b.x, b.y + h / 2 - 0.04, b.z, 0.072, h + 0.17, 0.072, iron)
        } else {
          m.quad(corner(a, h, -0.108), corner(b, h, -0.108), corner(b, h, 0.108), corner(a, h, 0.108), style.cap)
        }
      } else if (width > 0.05) {
        m.quad(corner(a, h - 0.03, 0), corner(b, h - 0.03, 0), corner(b, h, 0), corner(a, h, 0), iron)
        m.face(
          corner(a, -0.28, 0.02),
          corner(b, -0.28, 0.02),
          corner(b, 0.17, 0.02),
          corner(a, 0.17, 0.02),
          0xb5ac99,
          finish.ledge,
          width / 3.6,
        )
      }
      a = b
    }
  }
}

export function walls(streets: Streets, plot: Plot, m: Work, fine: boolean) {
  if (plot.boundary) return division(streets, plot, m, fine)
  const { points, style, gate, entry, endPost } = plot
  const trim = masonry(plot)
  if (style.crossing === 'fairway' && gate) {
    // The hedge helper grows on the inside of a wall. Here its spine
    // itself is the boundary, so centre its full width on the solids.
    const path: Point[] = [fairway[0]]
    for (let i = 1; i < fairway.length; i++) {
      const a = fairway[i - 1],
        b = fairway[i]
      const n = Math.ceil(distance(a, b) / 2.5)
      for (let j = 1; j <= n; j++) path.push({ x: mix(a.x, b.x, j / n), z: mix(a.z, b.z, j / n) })
    }
    const line = path.map((_, i) => {
      const s = section(streets, path, i, 0, path.length - 1)
      s.x += s.nx * 0.47
      s.z += s.nz * 0.47
      return s
    })
    hedge(m, line, { ...style, height: 2.07, hedge: 0x314723 }, 0.15, fine)
  }
  function run(path: Point[], start: number, end: number, cheek = 0, jamb?: 'first' | 'last') {
    if (start === end) return
    // The pedestrian leaves sit in the existing wall plane, away from the
    // vehicle openings. Cut the hedge as well as the render at both jambs.
    if (!cheek && !jamb && (style.court === 'timber' || style.court === 'orchard')) {
      // Fit to breaks in the planted verge. These are visual estimates,
      // so only place the door if this surveyed stretch is still present.
      const [x, z] = style.court === 'timber' ? [-863.65, 1162.83] : [-1129.99, 1378.51]
      for (let i = start; i < end; i++) {
        const a = path[i],
          b = path[i + 1]
        const n = normal(a, b)
        const d = (x - a.x) * n.z - (z - a.z) * n.x
        if (d < 2 || d > distance(a, b) - 2 || Math.abs((x - a.x) * n.x + (z - a.z) * n.z) > 0.1) continue
        const point = (u: number) => ({ x: a.x + n.z * (d + u), z: a.z - n.x * (d + u) })
        const left = path.slice(),
          right = path.slice()
        left[i + 1] = point(-0.925)
        right[i] = point(0.925)
        run(left, start, i + 1, 0, 'last')
        run(right, i, end, 0, 'first')
        const c = point(0)
        const y = streets.height(c.x, c.z) + 0.135
        courtDoor(
          m,
          style,
          (u, h, depth) => [c.x + u * n.z + depth * n.x, y + h, c.z - u * n.x + depth * n.z],
          fine,
        )
        return
      }
    }
    let a = section(streets, path, start, start, end)
    if (!cheek && jamb !== 'first') pier(m, a, style, style.height + 0.09, 0.386, fine)
    const court = style.crossing === 'court' && !cheek && start === 0
    const screen = style.crossing === 'slats' && gate && !cheek && start === 0
    const planting = !cheek && (style.hedge || court || screen) ? [a] : undefined
    let offset = 0
    for (let i = start; i < end; i++) {
      const origin = a,
        dest = section(streets, path, i + 1, start, end)
      if (style.crossing === 'bend' && i === 1 && end === 3) {
        bendDoor(m, a, dest, style, fine)
        offset += distance(a, dest)
        a = dest
        continue
      }
      const spacing = style.frontage === 'pyramids' ? 3.9 : style.hedge ? 6.8 : 8
      const count = Math.ceil(distance(a, dest) / spacing)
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
        const last = i === end - 1 && j === count
        panel(m, a, b, style, trim, offset, fine, cheek)
        planting?.push(b)
        offset += distance(a, b)
        if (fine && !cheek && last && start === 0 && (trim.cabinet || (style.crossing === 'bend' && end === 3)))
          cabinet(m, a, b, style, style.height - trim.screen)
        if (style.frontage && !cheek) {
          if (!last && (style.frontage === 'pyramids' || style.frontage === 'portico'))
            pier(m, b, style, style.height, 0.32, fine)
        } else if (fine && trim.screen && !cheek) {
          // Divide the lattice into short bays. Keep the pedestrian opening clear.
          const length = distance(a, b)
          const bays = Math.ceil(length / 3.8)
          for (let k = 1; k <= bays; k++) {
            if (k === bays && last) break
            const t = k / bays
            if (gate && start === entry + 1 && Math.abs(offset - length + length * t - 2.32) < 0.96) continue
            m.box(
              mix(a.x, b.x, t),
              mix(a.y, b.y, t) + style.height / 2 - 0.025,
              mix(a.z, b.z, t),
              0.2,
              style.height + 0.084,
              0.357,
              style.wall,
              normalAtEdge.z,
              -normalAtEdge.x,
            )
          }
        } else if (fine && j < count && !style.stone && !style.hedge) {
          // Shallow engaged piers are only visible up close.
          m.box(b.x, b.y + style.height / 2 - 0.04, b.z, 0.29, style.height + 0.08, 0.373, style.wall, b.nz, -b.nx)
        }
        a = b
      }
    }
    if (planting) {
      // End at the corner, before the short turn into the gate cheek.
      if (court || screen) planting.pop()
      const bed = court ? { ...style, hedge: 0x485926 } : screen ? { ...style, hedge: 0x4e612d } : style
      hedge(m, planting, bed, style.height - trim.screen, fine)
    }
    if (cheek || jamb === 'last') return
    if (end !== points.length - 1 || endPost) {
      pier(m, a, style, style.height + 0.09, 0.386, fine)
    } else {
      // The next plot supplies the shared pier. Its parapet can be lower.
      const h = style.height
      const { edge, cap } = trim
      if (fine) {
        m.quad(
          corner(a, h - 0.01, 0.196),
          corner(a, h - 0.01, -0.192),
          corner(a, h + edge, -0.18),
          corner(a, h + edge, 0.184),
          cap,
        )
        if (trim.pitched)
          m.triangle(
            m.vertex(corner(a, h + edge, -0.18), cap),
            m.vertex(corner(a, h + edge, 0.184), cap),
            m.vertex(corner(a, h + 0.136, 0), cap),
          )
      } else {
        m.quad(
          corner(a, -0.24, 0.145),
          corner(a, -0.24, -0.145),
          corner(a, h - trim.screen, -0.145),
          corner(a, h - trim.screen, 0.145),
          style.wall,
        )
      }
    }
  }
  if (!gate) return run(points, 0, points.length - 1)
  const rise = style.profile === finish.louvre ? 0.042 : Math.min(0.77, (gate.height - style.height + 0.08) * 0.87)
  // The small closed pedestrian leaves take the place of the last 1.4 m
  // of wall. Both jambs stay on the existing collision line. The surveyed
  // ends of the driveway and its splayed returns never move.
  let path = points
  const kind = style.frontage
  const right = kind === 'pyramids' || kind === 'fluted'
  const slats = style.crossing === 'slats'
  if (right || slats || kind === 'railings' || kind === 'planter' || kind === 'ochre') {
    const i = right ? entry + 1 : entry
    const a = points[i],
      b = points[i + (right ? 1 : -1)]
    if (b && distance(a, b) > (slats ? 2.1 : 2.7)) {
      const t = 1.4 / distance(a, b)
      path = points.slice()
      path[i] = { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t) }
      const start = right ? i : i - 1
      const inner = section(streets, path, i, start, start + 1)
      const end = section(streets, points, i, start, start + 1)
      pier(m, end, style, slats ? 1.66 : 2.12, 0.386, fine)
      if (slats) sideScreen(m, inner, end, fine)
      else if (!fine) {
        const [l, r] = right ? [end, inner] : [inner, end]
        m.face(
          corner(l, -0.02, 0),
          corner(r, -0.02, 0),
          corner(r, 1.96, 0),
          corner(l, 1.96, 0),
          style.leaf,
          style.profile,
          0.62,
          0,
          0.66,
        )
      }
    }
  }
  run(path, 0, entry)
  run([points[entry], hinge(gate, -1)], 0, 1, rise)
  run([hinge(gate, 1), points[entry + 1]], 0, 1, -rise)
  run(path, entry + 1, points.length - 1)
  if (!style.frontage && !style.crossing && !style.court) sideDoor(streets, plot, m, fine)
}
