import { at, walls, type Side } from '../villas/plan.ts'
import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { finish, type Work } from './finishes.ts'
import { casitas, cosine, gardenCorners, patioPoint, sine, stepping } from './galerias-site.ts'

// The two one-storey buildings on the west side of 563 share an axis,
// but each has its own surveyed perimeter and independent level plinth.
// Openings, timber, lights and the pergola heights are interpretations.
const chalk = 0xfffff6,
  limestone = 0xdacdb7,
  iron = 0x3a3933,
  teak = 0x875841
const studios = casitas.map((ring) => walls(ring, 4))
const portals = [
  [0.58, 4.21],
  [19.04, 23.36],
]
// Offset the last pair inboard to leave a walking gap by the carport pier.
const posts = [
  ...portals.flatMap(([l, r], i) => [
    [i ? 10.05 : 12.68, l],
    [i ? 10.05 : 12.68, r],
  ]),
  [0.58, 9.26],
  [3.76, 9.26],
  [0.58, 14.4],
  [3.76, 14.4],
]

export const galeriaSolids = [
  ...studios.flatMap((sides) =>
    sides.flatMap((s) => {
      const n = Math.ceil(s.w / 0.29)
      return Array.from({ length: n }, (_, i) => {
        const [x, , z] = at(s, ((i + 0.5) * s.w) / n, 0, -0.13)
        return { x, z, r: 0.221 }
      })
    }),
  ),
  ...[...posts, ...gardenCorners].map(([u, v], i) => {
    const [x, z] = patioPoint(u, v)
    return { x, z, r: i < posts.length ? 0.187 : 0.354 }
  }),
]

function room(streets: Streets, m: Work, sides: Side[], south: boolean, fine: boolean) {
  const base = Math.max(...sides.map((s) => streets.surface(s.x, s.z))) + 0.053
  const top = base + 3.08
  function rim(y: number, out: number): V[] {
    return sides.map((s, i) => {
      const prev = sides[(i + 3) % 4]
      const k = out / (1 + prev.ux * s.ux + prev.uz * s.uz)
      return [s.x - k * (prev.uz + s.uz), y, s.z + k * (prev.ux + s.ux)]
    })
  }
  function band(a: V[], b: V[], color: number) {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      m.quad(a[i], a[j], b[j], b[i], color)
    }
  }
  if (!fine) {
    const coping = rim(top + 0.08, 0.073),
      inside = rim(top + 0.08, -0.151),
      deck = rim(top - 0.137, -0.151)
    band(rim(top, 0), rim(top, 0.073), 0xa6a098)
    band(rim(top, 0.073), coping, chalk)
    band(coping, inside, chalk)
    band(inside, deck, 0xd0c5b5)
    m.face(deck[0], deck[1], deck[2], deck[3], south ? 0xb5a69a : 0xb2aa9f, finish.lime, 1.08)
  }
  for (const [n, s] of sides.entries()) {
    const w = s.w,
      c = w / 2
    const p = (u: number, h: number, d = 0) => at(s, u, base + h, d)
    const slab = (u: number, h: number, d: number, width: number, rise: number, depth: number, tint: number) => {
      const [x, y, z] = p(u, h, d)
      m.box(x, y, z, width, rise, depth, tint, s.ux, s.uz, true)
    }
    const facing = n === (south ? 0 : 2)
    const service = n === 3 && south
    const slit = n === (south ? 2 : 0)
    const left = service ? 0.74 : slit ? c - 1.17 : facing ? 0.49 : c - 0.8
    const right = service ? left + 1.14 : slit ? c + 1.17 : facing ? w - 0.48 : c + 0.8
    const low = slit ? 1.68 : 0,
      high = slit ? 2.2 : 2.38
    const plane = (
      u: number,
      v: number,
      b: number,
      t: number,
      d: number,
      tint: number,
      kind: number = finish.lime,
      shade = 1,
    ) => {
      m.face(
        p(u, b, d),
        p(v, b, d),
        p(v, t, d),
        p(u, t, d),
        tint,
        kind,
        (v - u) / (kind === finish.timber ? 1.74 : 4.7),
        0.1 * n,
        shade,
        1,
      )
    }
    if (!fine) {
      // The opening is cut out of the wall, with full returns on all
      // four sides. The dark frames sit inside, under the lintel.
      plane(0, w, -0.35, 0, 0, 0xc3b8a4, finish.ledge, 0.52)
      if (n === 1) {
        plane(0, w, 0, 3.08, 0, 0xefe7da, finish.lime, 0.68)
        continue
      }
      plane(0, left, 0, 3.08, 0, chalk, finish.lime, 0.73)
      plane(right, w, 0, 3.08, 0, chalk, finish.lime, 0.73)
      if (low > 0) plane(left, right, 0, low, 0, chalk, finish.lime, 0.73)
      plane(left, right, high, 3.08, 0, chalk, finish.lime, 0.81)
      for (const u of [left, right]) m.quad(p(u, low), p(u, high), p(u, high, -0.22), p(u, low, -0.22), 0xd3c8b9)
      for (const h of [low, high])
        m.quad(p(left, h), p(right, h), p(right, h, -0.22), p(left, h, -0.22), h === low ? limestone : 0x978e80)
      m.quad(p(left, low, -0.212), p(right, low, -0.212), p(right, high, -0.212), p(left, high, -0.212), iron)
      const panels = facing ? 3 : service ? 1 : 2
      const pitch = (right - left - 0.048) / panels
      for (let j = 0; j < panels; j++) {
        const start = left + 0.047 + j * pitch
        const wood = service || (!slit && !facing && j === 0) || (facing && !south && j === 2)
        plane(
          start,
          start + pitch - 0.046,
          low + 0.059,
          high - 0.059,
          -0.206,
          wood ? teak : slit ? 0x758689 : [0x7c8887, 0x68787a, 0x57696c][j],
          wood ? finish.timber : slit ? finish.louvre : finish.lime,
          wood ? 0.71 : 0.29,
        )
      }
    } else {
      if (n === 1) continue
      slab((left + right) / 2, low - 0.026, -0.058, right - left + 0.116, 0.057, 0.344, limestone)
      slab((left + right) / 2, high - 0.024, -0.157, right - left, 0.048, 0.098, iron)
      if (slit) continue
      const u = service ? right - 0.135 : left + 0.137
      slab(u, 1.12, -0.133, 0.031, 0.56, 0.042, 0xbdb8a8)
      for (const h of [0.897, 1.343]) slab(u, h, -0.172, 0.03, 0.022, 0.086, iron)
      const lamp = right + 0.235
      slab(lamp, 1.84, 0.056, 0.13, 0.294, 0.125, iron)
      m.glass(
        p(lamp - 0.048, 1.755, 0.12),
        p(lamp + 0.048, 1.755, 0.12),
        p(lamp + 0.048, 1.927, 0.12),
        p(lamp - 0.048, 1.927, 0.12),
      )
    }
  }
}

function myrtle(m: Work, x: number, y: number, z: number, fine: boolean) {
  const phase = x * 0.7 + z
  const point = (a: number, r: number, h: number): V => [x + r * Math.cos(a), y + h, z + r * Math.sin(a)]
  if (fine) {
    for (let i = 0; i < 9; i++) {
      const a = phase + 2.4 * i,
        h = 0.92 + 0.26 * Math.sin(3.6 * i + phase)
      const r = 0.384 - 0.127 * Math.abs((h - 0.92) / 0.26)
      m.spray(
        point(a - 0.35, r - 0.11, h - 0.092),
        point(a + 0.35, r - 0.11, h - 0.092),
        point(a + 0.32, r + 0.068, h + 0.175),
        point(a - 0.32, r + 0.068, h + 0.175),
        0x9db75a,
        i % 2,
      )
    }
    return
  }
  m.cylinder(x, y + 0.37, z, 0.055, 0.036, 0.449, 5, 0x70543b, false)
  const rings = [
    [0.071, 0.632, 0.37],
    [0.307, 0.706, 0.62],
    [0.393, 0.95, 0.89],
    [0.282, 1.193, 1.18],
    [0.044, 1.262, 1.28],
  ]
  let row: number[] = []
  for (const [r, h, light] of rings) {
    const next = []
    for (let j = 0; j <= 7; j++) {
      const a = phase + (j * 2 * Math.PI) / 7
      const k = m.privet(
        point(a, r * (1 + 0.038 * Math.sin(3 * a)), h + 0.019 * Math.cos(2 * a)),
        0x98ae5d,
        0.12 * j + phase,
        (h - 0.6) * 171 + 5,
        light,
      )
      if (row.length && j) {
        m.triangle(row[j - 1], next[j - 1], row[j])
        m.triangle(row[j], next[j - 1], k)
      }
      next.push(k)
    }
    row = next
  }
  for (let i = 1; i < 6; i++) m.triangle(row[0], row[i + 1], row[i])
}

// Narrow shadow stripes on the paving are real slats. All three runs join
// the buildings below the roof caps. No collision bar across a walk.
function shade(streets: Streets, m: Work, fine: boolean) {
  const y = Math.max(...posts.map(([u, v]) => streets.surface(...patioPoint(u, v)))) + 2.504
  const beam = (u: number, v: number, w: number, d: number, h: number, base: number, color = chalk) => {
    const [x, z] = patioPoint(u, v)
    m.box(x, base + h / 2, z, w, h, d, color, cosine, sine, true)
  }
  for (const [u, v] of posts) {
    const h = streets.surface(...patioPoint(u, v))
    if (!fine) beam(u, v, 0.186, 0.186, y - h + 0.1, h - 0.07)
    else {
      beam(u, v, 0.26, 0.26, 0.196, h - 0.017, limestone)
      beam(u, v, 0.21, 0.21, 0.052, h + 0.179, iron)
    }
  }
  // The wider spans float over the route to the pool. Narrower
  // transverse rails turn the corner onto the western walk.
  function canopy(a: number, b: number, l: number, r: number, n: number, west: boolean) {
    const joist = (t: number, d: number, w: number, depth: number, h: number, base: number, color: number) =>
      west ? beam(d, t, depth, w, h, base, color) : beam(t, d, w, depth, h, base, color)
    if (!fine) for (const d of [l, r]) joist((a + b) / 2, d, b - a, 0.172, 0.237, y, chalk)
    for (let i = 0; i <= n; i++) {
      const u = a + 0.14 + ((b - a - 0.28) * i) / n
      if (!fine) joist(u, (l + r) / 2, 0.115, r - l + 0.342, 0.174, y + 0.235, chalk)
      else if (i < n) {
        const pitch = (b - a - 0.28) / n
        for (let j = 1; j < 4; j++) {
          const t = u + (pitch * j) / 4
          // Stained timber infill has an underside and a narrow edge.
          // The white joists remain when this near batch fades.
          const p = (along: number, d: number, h: number) => {
            const [x, z] = west ? patioPoint(d, along) : patioPoint(along, d)
            return [x, y + h, z] as V
          }
          m.quad(
            p(t - 0.039, l - 0.11, 0.237),
            p(t - 0.039, r + 0.11, 0.237),
            p(t + 0.039, r + 0.11, 0.237),
            p(t + 0.039, l - 0.11, 0.237),
            i % 3 === 0 ? 0x957359 : 0xa28669,
          )
          m.quad(
            p(t - 0.039, l - 0.11, 0.237),
            p(t - 0.039, l - 0.11, 0.326),
            p(t - 0.039, r + 0.11, 0.326),
            p(t - 0.039, r + 0.11, 0.237),
            0x705741,
          )
        }
      }
    }
  }
  for (const [l, r] of portals) canopy(4.31, 13.2, l, r, 8, false)
  canopy(4.88, 18.86, 0.58, 3.76, 12, true)
}

// Every edge follows the 30 cm fall across the site. Keep the expansion
// joints phase locked on either side of the opening for the lawn.
function patio(streets: Streets, m: Work, fine: boolean) {
  const point = (u: number, v: number, lift = 0.042): V => {
    const [x, z] = patioPoint(u, v)
    return [x, streets.surface(x, z) + lift, z]
  }
  if (!fine) {
    const us = [0.32, 2.31, 4.32, 5.15, 7.04, 8.93, 10.82, 12.1, 13.52]
    const vs = [0.14, 1.76, 3.84, 5.16, 6.4, 8.33, 10.26, 12.19, 14.12, 16.05, 17.59, 18.78, 20.35, 21.93, 23.52]
    for (let j = 1; j < vs.length; j++) {
      const t = vs[j - 1],
        b = vs[j]
      const start = 9 + ((768 - b * 31) % 32)
      for (let i = 1; i < us.length; i++) {
        const l = us[i - 1],
          r = us[i]
        if ((l >= 5.15 && r <= 10.82 && t >= 6.4 && b <= 16.05) || (r <= 4.32 && (b <= 3.84 || t >= 18.78)))
          continue
        m.course(
          point(l, b),
          point(r, b),
          point(r, t),
          point(l, t),
          l < 4.32 ? 0xdbc7af : 0xf6ead6,
          finish.pavers,
          (r - l) / 4.15,
          l / 4.15,
          start,
          31 * (b - t),
          l < 4.32 || j < 4 || j > 11 ? 0.85 : t === 6.4 || b === 16.05 ? 0.9 : 0.97,
        )
      }
    }
    // Recess the strips along the edge of the lawn and at both thresholds.
    const edge = (u: number, v: number, a: number, b: number) => {
      m.quad(point(u, v, -0.04), point(a, b, -0.04), point(a, b), point(u, v), 0xac9b82)
    }
    for (const u of [5.15, 10.82]) for (let j = 4; j < 9; j++) edge(u, vs[j], u, vs[j + 1])
    for (const v of [6.4, 16.05]) for (let i = 3; i < 6; i++) edge(us[i], v, us[i + 1], v)
    for (let j = 3; j < 11; j++) edge(0.32, vs[j], 0.32, vs[j + 1])
    for (let i = 2; i < 8; i++) {
      edge(us[i], 0.14, us[i + 1], 0.14)
      edge(us[i], 23.52, us[i + 1], 23.52)
    }
    for (const [k, [u, v, r]] of stepping.entries()) {
      const stone = [0xdecfbd, 0xefe3d1, 0xe3d5bb, 0xeaddca][k % 4]
      const h = 0.031 + (k % 3) * 0.003
      // A honed face with an exposed, darker sawn edge, the same plane
      // as the grass beneath. Sample separate patches of the lime strip.
      const face = (i: number, radius: number, shade: number) => {
        const a = k + (i * Math.PI) / 8
        const du = radius * Math.sin(a),
          dv = radius * Math.cos(a)
        return m.vertex(
          point(u + du, v + dv, h),
          stone,
          du * 0.43 + 0.27 * k,
          (finish.lime + 0.5 + dv * 0.46) / 11,
          shade,
        )
      }
      const centre = face(0, 0, 0.975)
      let a = face(0, r, 0.81)
      for (let i = 1; i <= 16; i++) {
        const b = face(i, r, 0.81)
        m.triangle(centre, a, b)
        a = b
        const edge = (j: number, lift: number) =>
          point(u + r * Math.sin(k + (j * Math.PI) / 8), v + r * Math.cos(k + (j * Math.PI) / 8), lift)
        m.course(
          edge(i - 1, -0.026),
          edge(i, -0.026),
          edge(i, h),
          edge(i - 1, h),
          0xb9aa91,
          finish.ledge,
          0.091,
          0.091 * i,
          51,
          23,
          0.47,
        )
      }
    }
  }
  for (const [u, v] of gardenCorners) {
    const [x, y, z] = point(u, v)
    myrtle(m, x, y, z, fine)
    if (!fine) {
      m.cylinder(x, y - 0.084, z, 0.268, 0.337, 0.425, 10, 0x85654d, false)
      m.cylinder(x, y + 0.338, z, 0.349, 0.351, 0.055, 10, 0xb49072, false)
      m.cylinder(x, y + 0.366, z, 0.337, 0.337, 0.02, 10, 0x443328)
    } else {
      m.cylinder(x, y + 0.094, z, 0.3, 0.301, 0.021, 10, 0xc9a081, false)
    }
  }
}

export function galerias(streets: Streets, m: Work, fine: boolean) {
  for (const [i, sides] of studios.entries()) room(streets, m, sides, i === 1, fine)
  shade(streets, m, fine)
  patio(streets, m, fine)
}
