import { random, TAU } from '../math.ts'
import { bar, frame, tri } from './site.ts'
import type { Frame, P, Site } from './site.ts'
import type { V } from '../world/batch.ts'
import { fence, marker, remains } from './enclosures.ts'

const ochre = 0xc4a383,
  stoneCap = 0xd6bb9a,
  brick = 0xaa6944
const angle = Math.PI / 4,
  slope = Math.tan(Math.PI / 8)
const radial = (r: number, a: number): P => [-r * Math.sin(a), r * Math.cos(a)]

/** The soffit and springing are real holes. In particular the western opening
 * gives a line of sight to the pool, including looking out from under the vault. */
function passage(
  site: Site,
  f: Frame,
  w: number,
  depth: number,
  height: number,
  spring: number,
  r: number,
  rand: () => number,
) {
  const { stone, main } = site
  const span = w / 2
  const crest = (h: number) => h + rand() * 0.19
  const front = (a: number, b: number, l: number, h: number, t: number, u: number) => {
    for (const z of [0, -depth]) {
      const v = (x: number, y: number, shade: number) =>
        stone.vertex(f(x, y, z), ochre, x / 3.36, y / 3.36, shade * (z === 0 ? 1 : 0.69))
      const i = v(a, l, 0.77),
        j = v(b, h, 0.77),
        k = v(b, u, 1),
        m = v(a, t, 1)
      stone.triangle(i, j, k)
      stone.triangle(i, k, m)
    }
    stone.quad(
      f(a, t, 0),
      f(b, u, 0),
      f(b, u, -depth),
      f(a, t, -depth),
      stoneCap,
      (b - a) / 3.3,
      depth / 3.3,
      a / 3.3,
    )
  }
  const cuts = r === 0 ? [-span, span] : [-span, -r, r, span]
  const peak = cuts.map(() => crest(height))
  for (let k = 0; k < cuts.length - 1; k++) {
    if (r > 0 && k === 1) continue
    const a = cuts[k],
      b = cuts[k + 1]
    front(a, b, -1.85, -1.85, peak[k], peak[k + 1])
    const p = f(a, 0, -depth / 2),
      q = f(b, 0, -depth / 2)
    site.barrier([p[0], p[2]], [q[0], q[2]], Math.max(0.39, depth * 0.46))
  }
  for (const s of [-1, 1]) {
    const x = span * s,
      h = s > 0 ? peak[peak.length - 1] : peak[0]
    stone.quad(
      f(x, -1.85, 0),
      f(x, -1.85, -depth),
      f(x, h, -depth),
      f(x, h, 0),
      ochre,
      depth / 3.36,
      (h + 1.85) / 3.36,
    )
    if (r > 0)
      stone.quad(
        f(r * s, -1.85, 0),
        f(r * s, -1.85, -depth),
        f(r * s, spring, -depth),
        f(r * s, spring, 0),
        0x93755d,
        depth / 3.36,
        spring / 3.36,
      )
  }
  if (!r) return
  const n = 15
  let top = peak[1]
  for (let i = 0; i < n; i++) {
    const a = (i * Math.PI) / n,
      b = ((i + 1) * Math.PI) / n
    const s = -r * Math.cos(a),
      t = -r * Math.cos(b),
      l = spring + r * Math.sin(a),
      h = spring + r * Math.sin(b)
    const next = i === n - 1 ? peak[2] : crest(height)
    front(s, t, l, h, top, next)
    stone.quad(
      f(s, l, 0),
      f(t, h, 0),
      f(t, h, -depth),
      f(s, l, -depth),
      0x8d705b,
      (r * Math.PI) / n / 2.7,
      depth / 2.7,
      i / n,
    )
    const outer = (v: number) => f(-(r + 0.145) * Math.cos(v), spring + (r + 0.145) * Math.sin(v), 0.024)
    if (rand() > (r > 2 ? 0.72 : 0.13))
      main.quad(f(s, l, 0.022), f(t, h, 0.022), outer(b), outer(a), i % 3 === 0 ? 0x97563d : brick)
    top = next
  }
}

function centralRoom(site: Site, rand: () => number) {
  const { stone, main } = site
  const apothem = 4.875 * Math.cos(Math.PI / 8)
  const radius = apothem + 1.05
  for (let i = 0; i < 8; i++) {
    const a = angle * i
    const f = frame(...radial(radius, a), a)
    passage(site, f, radius * slope * 2, 1.05, 4.89, 2.94, i % 2 === 0 ? 1.31 : 0.76, rand)
    if (i % 2 !== 0) {
      // Recesses between the four through passages.
      stone.quad(
        f(-0.88, -1.2, 0.006),
        f(0.88, -1.2, 0.006),
        f(0.88, 3.91, 0.006),
        f(-0.88, 3.91, 0.006),
        0x8b705a,
        0.6,
        1.45,
      )
    }
    const side = frame(0, 0, a)
    // Three short descending rings create the octagonal alveus.
    for (let k = 0; k < 3; k++) {
      const inner = 1.46 + k * 0.27,
        outer = inner + 0.27
      const y = 0.39 + k * 0.17
      main.quad(
        side(-inner * slope, y - 0.18, inner),
        side(inner * slope, y - 0.18, inner),
        side(inner * slope, y, inner),
        side(-inner * slope, y, inner),
        0x815e45,
      )
      main.quad(
        side(-inner * slope, y, inner),
        side(inner * slope, y, inner),
        side(outer * slope, y, outer),
        side(-outer * slope, y, outer),
        0xd0ad8b,
      )
    }
    tri(main, [0, 0.217, 0], side(-1.46 * slope, 0.217, 1.46), side(1.46 * slope, 0.217, 1.46), 0x836554)
    main.quad(
      side(-2.27 * slope, 0.73, 2.27),
      side(2.27 * slope, 0.73, 2.27),
      side(apothem * slope, 0.73, apothem),
      side(-apothem * slope, 0.73, apothem),
      0xb98e6c,
    )
    // Shallow octagonal springing with a broken opening to the sky.
    for (let j = 0; j < 4; j++) {
      const t = j / 4,
        u = t + 0.25
      const inner = (v: number) => side((v * 2 - 1) * slope * 1.91, 6.21, 1.91)
      const outer = (v: number) => side((v * 2 - 1) * slope * apothem, 4.84, apothem)
      const lip = (v: number) => side((v * 2 - 1) * slope * 1.91, 6.78, 1.91)
      const roof = (v: number) => side((v * 2 - 1) * slope * radius, 5.93, radius)
      stone.quad(outer(t), outer(u), inner(u), inner(t), 0x927059, 0.29, 0.9, t)
      stone.quad(inner(t), inner(u), lip(u), lip(t), 0xa08466, 0.16, 0.22, t)
      stone.quad(lip(t), lip(u), roof(u), roof(t), stoneCap, 0.43, 1.05, t)
    }
    const span = radius * slope
    stone.quad(f(-span, 4.87, 0), f(span, 4.87, 0), f(span, 5.93, 0), f(-span, 5.93, 0), ochre, 1.3, 0.43)
    if (i !== 1) passageTop(site, f, span, rand, i === 2 || i === 0)
  }
}

function passageTop(site: Site, f: Frame, w: number, rand: () => number, broken: boolean) {
  const { stone } = site
  let h = broken ? 6.23 : 7.05
  for (let j = 0; j < 7; j++) {
    const x = ((2 * j) / 7 - 1) * w,
      b = x + (2 * w) / 7
    const high = 6.97 + rand() * 0.26 - (broken ? Math.min(0.85, Math.abs(j - 3) * 0.31) : 0)
    stone.quad(f(x, 5.91, 0), f(b, 5.91, 0), f(b, high, 0), f(x, h, 0), ochre, 0.17, 0.35, x / 3.7)
    stone.quad(
      f(x, 5.91, -0.58),
      f(b, 5.91, -0.58),
      f(b, high, -0.58),
      f(x, h, -0.58),
      0xa78c72,
      0.17,
      0.35,
      x / 3.7,
    )
    stone.quad(f(x, h, 0), f(b, high, 0), f(b, high, -0.58), f(x, h, -0.58), stoneCap, 0.17, 0.18, x / 3.7)
    if (j === 0 || j === 6) {
      const p = j === 0 ? x : b,
        y = j === 0 ? h : high
      stone.quad(f(p, 5.9, 0), f(p, 5.9, -0.58), f(p, y, -0.58), f(p, y, 0), ochre, 0.18, 0.33)
    }
    h = high
  }
}

function chamber(site: Site, i: number, rand: () => number) {
  const { stone, main } = site
  const a = i * angle
  const center = radial(8.28, a)
  const local = frame(...center, a)
  const roof = [5.58, 3.7, 0, 5.27, 5.86, 5.94, 5.71, 5.49][i]
  const exposed = [0, 3, 6, 7].includes(i)
  // The lost fronts of the seaward chambers expose broad vaulted sections.
  // Their shared haunches run through to the next room, rather than leaving
  // gaps between seven isolated polygonal volumes.
  if (exposed) {
    const outer = 9.71,
      span = outer * slope
    const mouth = frame(...radial(outer, a), a)
    passage(site, mouth, 2 * span, 1.23, roof, roof - 3.39, 2.6, rand)
    const roofEdge = (u: number) => mouth(u, roof + 0.016, 0)
    const back = (u: number) => local(u, roof, 1.17)
    const apex: V = [center[0], roof - 0.33, center[1]]
    tri(stone, back(-2.85), back(2.85), apex, stoneCap)
    stone.quad(back(-2.85), back(2.85), roofEdge(span), roofEdge(-span), stoneCap, 1.72, 0.19)
    for (let k = 0; k < 15; k++) {
      const edge = (j: number, d: number) => {
        const t = (Math.PI * j) / 15
        return mouth(2.6 * Math.cos(t), roof - 3.39 + 2.6 * Math.sin(t), d)
      }
      stone.quad(
        edge(k, -1.22),
        edge(k + 1, -1.22),
        edge(k + 1, -3.42),
        edge(k, -3.42),
        0x826954,
        0.18,
        0.73,
        k * 0.18,
      )
    }
    for (const side of [-1, 1]) {
      const u = side * span
      const x = side * 2.85
      stone.quad(local(x, -1.37, 1.17), mouth(u, -1.37, 0), roofEdge(u), back(x), ochre, 0.45, 1.84)
      // Battered lower corners at the fractured piers.
      for (let k = 0; k < 5; k++) {
        const p = mouth(side * (3.08 + rand() * 0.46), 0, 0)
        const y = site.ground(p[0], p[2]) + rand() * 0.51
        const start = mouth(side * (3.14 + 0.16 * k), y - 0.33, 0.41 + rand() * 0.37)
        const end = mouth(side * (3.05 + 0.15 * k), roof - 1.29 - rand(), -0.29)
        const dx = 0.31 + rand() * 0.19
        stone.quad(
          start,
          [start[0] + dx * Math.cos(a), start[1], start[2] + dx * Math.sin(a)],
          [end[0] + dx * Math.cos(a), end[1], end[2] + dx * Math.sin(a)],
          end,
          0xb39575,
          0.14,
          1.03,
          k * 0.21,
        )
      }
    }
  }
  const r = 2.85,
    w = r * slope
  for (let j = 0; j < 8; j++) {
    if (exposed && (j === 0 || j === 1 || j === 7)) continue
    const dir = j * angle
    const [x, , z] = local(-Math.sin(dir) * r, 0, Math.cos(dir) * r)
    const f = frame(x, z, a + dir)
    const broken = i === 1 && [0, 1, 7].includes(j)
    const apex: V = [center[0], roof - 0.33, center[1]]
    if (broken) {
      const p = f(-w, 0, 0),
        q = f(w, 0, 0)
      remains(site, [p[0], p[2]], [q[0], q[2]], j === 0 ? 0.27 : 0.85)
      continue
    }
    // The common wall closes the inner face. Several peripheral rooms have
    // suffered deep outer breaches, leaving the reveals and vaults exposed.
    if (j !== 4) {
      const opened = (j === 0 && i !== 5) || (j === 1 && i % 2 === 0) || (j === 7 && i === 3)
      const portal = opened ? 0.92 : j === 6 || j === 2 ? 0.68 : 0
      passage(site, f, 2 * w, 0.76, roof - 0.13, Math.min(2.71, roof - 1.38), portal, rand)
    }
    const p = f(-w, roof, 0),
      q = f(w, roof, 0)
    tri(stone, p, q, apex, stoneCap)
    const spring = roof - 1.93
    const inner = r - 0.73
    const rim = (u: number, y: number) => f(u * inner * slope, y, -0.73)
    const innerTop = (u: number) => f(u * 1.31 * slope, roof - 0.99, 1.31 - r)
    stone.quad(rim(-1, spring), rim(1, spring), innerTop(1), innerTop(-1), 0x856d5a, 0.6, 0.4)
    tri(stone, innerTop(-1), innerTop(1), [center[0], roof - 0.79, center[1]], 0x967b5e)
    if (j === 4 || j === 3 || j === 5) continue
    const c = f(0, 0, 0.18),
      dy = site.ground(c[0], c[2])
    if ((i + j) % 2 === 0) {
      for (let k = 0; k < 4; k++) {
        const [xx, yy, zz] = f(w * 0.83, dy + 0.52 + k * 0.28, 0.29 - k * 0.08)
        main.box(xx, yy, zz, 0.76 - k * 0.074, 0.98, 0.72, 0x9b7759, Math.cos(a + dir), Math.sin(a + dir))
      }
    }
    const lip = (u: number) => f(u, roof - 0.034, -0.12)
    for (let k = 0; k < 6; k++) {
      const [xx, yy, zz] = lip((rand() - 0.5) * (2 * w - 0.22))
      const s = 0.05 + rand() * 0.18
      site.fine.cylinder(xx, yy - 0.04, zz, s, s * 0.65, 0.15 + rand() * 0.15, 5, k % 3 === 0 ? 0x826b55 : 0xba9576)
    }
  }
}

function mainRail(site: Site, a: V, b: V) {
  bar(site.main, a, b, 0.047, 0x514943)
  bar(site.main, [a[0], a[1] - 0.96, a[2]], a, 0.044, 0x514943)
  bar(site.fine, [a[0], a[1] - 0.37, a[2]], [b[0], b[1] - 0.37, b[2]], 0.023, 0x635750)
}

export function baths(site: Site) {
  const rand = random(285595941)
  centralRoom(site, rand)
  for (let i = 0; i < 8; i++) if (i !== 2) chamber(site, i, rand)
  // Trapezoidal opening west of the central room, with truncated sidewalls.
  remains(site, [-5.42, -2.27], [-12.63, -3.2], 1.86, 1.18)
  remains(site, [-5.42, 2.27], [-11.31, 3.89], 1.13, 1.08)
  remains(site, [-12.63, -3.2], [-13.1, 0.68], 0.58, 0.85)
  for (let i = 0; i < 5; i++) {
    const p = -5.81 - i * 0.61
    site.main.box(p, 0.125 - i * 0.067, 0, 0.64, 1.21, 3.28, i % 2 ? 0xba9776 : 0xb08a6b)
  }
  // Two north-side heating channels. They are fragmentary remains.
  for (const x of [-3.4, 2.9]) {
    for (const side of [-1, 1])
      remains(site, [x + side * 0.81, -10.38], [x + side * 0.81, -14.16], 0.81, 0.49, 0xb98f68)
    for (let k = 0; k < 7; k++) {
      const z = -11.5 - k * 0.41
      site.main.box(x, site.ground(x, z) + 0.035, z, 1.13, 0.18, 0.39, k % 2 ? 0x9b5940 : 0xae7555)
    }
  }
  // Rail on the seaward edge of the exposed vaults.
  for (let i = 0; i < 19; i++) {
    const [x, z] = radial(13.04, -1.94 + i * 0.131)
    const [xx, zz] = radial(13.04, -1.94 + (i + 1) * 0.131)
    const y = site.ground(x, z),
      yy = site.ground(xx, zz)
    mainRail(site, [x, y + 0.89, z], [xx, yy + 0.89, zz])
  }
  const lip: P[] = [
    [-6.4, 11.2],
    [-4, 13.6],
    [0.5, 12.1],
    [5, 12.3],
    [8.7, 10.9],
    [11.8, 8.1],
    [12.1, 4.25],
  ]
  for (let i = 1; i < lip.length; i++) remains(site, lip[i - 1], lip[i], 0.32 + rand() * 0.29)
  // Small fragments in the excavated apron, embedded rather than free-floating.
  for (let i = 0; i < 81; i++) {
    const [x, z] = radial(11.6 + rand() * 3.2, rand() * TAU)
    const s = 0.087 + rand() * 0.14
    site.fine.cylinder(
      x,
      site.ground(x, z) - 0.085,
      z,
      s * 1.4,
      s * 0.83,
      s + 0.035,
      5,
      i % 3 ? 0xaa8b6e : 0xb19274,
    )
  }
  // Survey polygon of the enclosure, leaving the north gate open.
  const p: P[] = [
    [-10, -28.5],
    [3.4, -31],
    [31.3, 6.76],
    [28.82, 16.55],
    [3.4, 30.8],
    [-3.2, 28.9],
    [-38.7, -23.4],
    [-13.9, -27.9],
  ]
  for (let i = 1; i < p.length; i++) fence(site, p[i - 1], p[i], true)
  marker(site, -8.1, -27.67, Math.PI - 0.18, 0)
}
