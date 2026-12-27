import { bar, frame, type Frame, type Site } from '../heritage/site.ts'
import { TAU } from '../math.ts'
import type { V } from '../world/batch.ts'
import { emitBulb, emitContact, emitSpill } from './shade.ts'

const ivory = 0xf6f2e9,
  canvas = 0xe2dfd5,
  teak = 0xa46a42,
  graphite = 0x45464a

function place(x: number, y: number, z: number, angle = 0): Frame {
  const at = frame(x, z, angle)
  return (u, h, d) => at(u, y + h, d)
}

// The post darkens towards its foot, over a small patch of contact shade.
function leg(site: Site, p: Frame, u: number, d: number, h: number, w: number, color = ivory, rake = 0) {
  emitContact(site, (x, h, z) => p(u + x, h, d + z), w + 0.13, w + 0.13, 0.32)
  const r = w / 2
  const ring = (k: number, z: number) => [
    p(u - r, k, z + r),
    p(u + r, k, z + r),
    p(u + r, k, z - r),
    p(u - r, k, z - r),
  ]
  const foot = ring(0, d),
    top = ring(h, d + rake)
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    site.main.quad(foot[i], foot[j], top[j], top[i], color, 1, 1, 0, 0, 0.48, 0.93)
  }
}

// Warm grain in the inset, with a slightly darker solid edge.
function table(site: Site, x: number, y: number, z: number, w: number, d: number, h: number) {
  const p = place(x, y, z)
  emitContact(site, p, w + 0.58, d + 0.5, h > 0.6 ? 0.22 : 0.31)
  site.main.box(x, y + h - 0.035, z, w, 0.06, d, teak, 1, 0, true)
  const u = w / 2 - 0.015,
    v = d / 2 - 0.015
  site.stone.quad(p(-u, h, v), p(u, h, v), p(u, h, -v), p(-u, h, -v), 0xfffaee, w / 5.3, d / 2.4, 0.17, 0.08)
  const gauge = h > 0.6 ? 0.078 : 0.045
  for (const a of [-1, 1]) {
    const i = a * (u - (h > 0.6 ? 0.23 : 0.065))
    for (const j of [0.8 * v, -0.8 * v]) leg(site, p, i, j, h - 0.06, gauge)
    bar(site.fine, p(i, gauge / 2, -0.8 * v), p(i, gauge / 2, 0.8 * v), gauge * 0.91, 0xd5d1c8)
  }
}

// Two coffees left at the garden end. Only this end of the long table
// is laid, with one length of striped linen folded over the near edge.
function coffee(site: Site, y: number) {
  const m = site.fine
  const x = -19.1
  const bands = [-0.228, -0.204, -0.19, -0.172, -0.165, 0.165, 0.172, 0.19, 0.204, 0.228]
  function hem(u: number): V[] {
    const curl = Math.sin(33 * u)
    return [
      [x + u - 0.021, y + 0.008, 10.99],
      [x + u, y + 0.008, 11.96],
      [x + u, y - 0.012, 11.986],
      [x + u + 0.012, y - 0.143 + 0.044 * u, 11.992 + 0.016 * curl],
    ]
  }
  for (let i = 1; i < bands.length; i++) {
    const left = hem(bands[i - 1]),
      right = hem(bands[i])
    const dye = i % 2 ? 0xe9dcc3 : 0x448387
    for (let j = 0; j < left.length - 1; j++) {
      m.quad(left[j + 1], right[j + 1], right[j], left[j], dye, 1, 1, 0, 0, j === 2 ? 0.61 : 1, 1)
    }
  }
  for (const [u, z, angle] of [
    [x - 0.062, 11.757, 2.79],
    [x + 0.042, 11.223, 0.47],
  ]) {
    const h = y + 0.008
    m.cylinder(u, h, z, 0.058, 0.091, 0.016, 12, 0xd8c4a4)
    m.cylinder(u, h + 0.016, z, 0.033, 0.051, 0.078, 10, ivory, false)
    m.cylinder(u, h + 0.094, z, 0.051, 0.046, 0.003, 10, 0xfbf1d6, false)
    m.cylinder(u, h + 0.079, z, 0.043, 0.046, 0.018, 10, 0xbaa182, false)
    m.cylinder(u, h + 0.077, z, 0.043, 0.043, 0.002, 10, 0x60361d)
    const p = place(u, h, z, angle)
    bar(m, p(0.046, 0.083, 0), p(0.077, 0.079, 0), 0.012, ivory)
    bar(m, p(0.077, 0.079, 0), p(0.074, 0.048, 0), 0.012, ivory)
    bar(m, p(0.074, 0.048, 0), p(0.038, 0.043, 0), 0.012, ivory)
  }
}

function dining(site: Site, y: number) {
  table(site, -18, y, 11.45, 3.16, 1.04, 0.76)
  for (const side of [-1, 1]) {
    const row = 11.45 + side * 0.81
    for (const u of [-1.14, -0.38, 0.38, 1.14]) {
      const pulledBack = side > 0 && u === -1.14
      const p = place(
        -18 + u,
        y,
        row + (pulledBack ? 0.115 : 0.04 * Math.sin(u * 4)),
        (side > 0 ? Math.PI : 0) + (pulledBack ? -0.23 : u * 0.042),
      )
      emitContact(site, p, 0.91, 0.84, 0.24)
      for (const i of [-0.246, 0.246]) {
        leg(site, p, i, 0.22, 0.436, 0.027, ivory, -0.03)
        leg(site, p, i, -0.24, 0.43, 0.027, ivory, 0.03)
        bar(site.main, p(i, 0.43, -0.21), p(i, 0.89, -0.29), 0.027, ivory)
      }
      bar(site.main, p(-0.26, 0.89, -0.29), p(0.26, 0.89, -0.29), 0.029, ivory)
      site.main.quad(
        p(-0.25, 0.445, 0.23),
        p(0.25, 0.445, 0.23),
        p(0.25, 0.445, -0.22),
        p(-0.25, 0.445, -0.22),
        0xb9b1a2,
      )
      pad(site, p, 0, 0.445, 0.01, 0.47, 0.443, 0.052)
      bar(site.main, p(-0.258, 0.43, 0.215), p(0.258, 0.43, 0.215), 0.04, ivory)
      for (let i = 0; i < 4; i++) {
        const h = 0.55 + i * 0.082,
          d = -0.21 - (h - 0.43) * 0.174
        site.main.quad(
          p(-0.24, h, d),
          p(0.24, h, d),
          p(0.24, h + 0.076, d - 0.013),
          p(-0.24, h + 0.076, d - 0.013),
          i % 2 ? teak : 0xb57a4a,
          1,
          1,
          0,
          0,
          0.66,
          1,
        )
      }
    }
    const z = 11.45 + side * 0.54
    site.barrier([-19, z], [-17, z], 0.6)
  }
  coffee(site, y + 0.76)
  // Offset the bottles across the tray so their different profiles read
  // from both the pool and the approach along the portico.
  site.fine.cylinder(-18, y + 0.761, 11.45, 0.22, 0.24, 0.028, 14, 0xc9b393)
  for (const [x, z, h, color] of [
    [-18.067, 11.39, 0.207, 0x4d8686],
    [-17.931, 11.536, 0.124, 0xfff4d9],
  ]) {
    site.fine.cylinder(x, y + 0.789, z, 0.068, 0.08, h, 10, color, false)
    site.fine.cylinder(x, y + 0.789 + h, z, 0.08, 0.032, 0.064, 10, color, false)
    site.fine.cylinder(x, y + 0.853 + h, z, 0.032, 0.032, 0.073, 10, color, false)
    site.fine.cylinder(x, y + 0.926 + h, z, 0.032, 0.037, 0.012, 10, color, false)
  }
}

// Two sets of narrow cane strips wind in opposite directions around a
// pear-shaped former. Leave real openings so the bulb shows through.
function pendant(site: Site, x: number, y: number, z: number) {
  emitBulb(site, x, y + 0.26, z)
  const profile = [
    [0, 0.086],
    [0.14, 0.207],
    [0.32, 0.257],
    [0.49, 0.216],
    [0.61, 0.064],
  ]
  for (const sign of [-1, 1]) {
    const point = (i: number, n: number): V => {
      const [h, r] = profile[i],
        t = ((n + sign * i * 0.47) * TAU) / 14
      return [x + (r + sign * 0.003) * Math.sin(t), y + h, z + (r + sign * 0.003) * Math.cos(t)]
    }
    for (let i = 0; i < profile.length - 1; i++) {
      for (let n = 0; n < 14; n++) {
        site.main.quad(
          point(i, n),
          point(i, n + 0.22),
          point(i + 1, n + 0.22),
          point(i + 1, n),
          sign > 0 ? 0xe3ad66 : 0xc38848,
        )
      }
    }
  }
  site.main.cylinder(x, y, z, 0.09, 0.11, 0.025, 14, 0xb5783e, false)
  site.main.cylinder(x, y + 0.6, z, 0.083, 0.043, 0.06, 10, 0x89623a)
  site.main.cylinder(x, y + 0.34, z, 0.032, 0.032, 0.27, 8, 0x79583c, false)
  site.main.cylinder(x, y + 0.18, z, 0.024, 0.081, 0.08, 10, 0xffe2a3, false)
  site.main.cylinder(x, y + 0.26, z, 0.081, 0.032, 0.1, 10, 0xfff6d8, false)
}

function lights(site: Site, y: number) {
  const p = place(-17.93, y, 11.45)
  bar(site.main, p(0, 5.16, 0), p(0, 3.64, 0), 0.022, graphite)
  site.main.box(-17.93, y + 3.64, 11.45, 1.2, 0.044, 0.044, graphite, 1, 0, true)
  for (const [u, h] of [
    [-0.56, 2.18],
    [0.56, 2.37],
  ]) {
    bar(site.main, p(u, 3.64, 0), p(u, h + 0.65, 0), 0.015, graphite)
    pendant(site, -17.93 + u, y + h, 11.45)
    // The night wash falls entirely on the inset teak tabletop.
    const top = 0.035 + 0.76 + 0.004
    emitSpill(
      site,
      p(u - 0.88, top, 0.49),
      p(u + 0.88, top, 0.49),
      p(u + 0.88, top, -0.49),
      p(u - 0.88, top, -0.49),
      0xffb968,
      0.11,
    )
  }
}

// Rounded shoulders and a darker welt at the bottom of each pad. Pull
// the upper ring of a back pad away from the seat for a slight recline.
function pad(
  site: Site,
  p: Frame,
  u: number,
  h: number,
  d: number,
  w: number,
  depth: number,
  height: number,
  lean = 0,
) {
  function ring(k: number, inset: number) {
    const a = w / 2 - inset,
      b = depth / 2 - inset
    const at = (x: number, z: number) => p(u + x, h + k, d + z - lean * k)
    return [at(-a, b), at(a, b), at(a, -b), at(-a, -b)] as const
  }
  const bottom = ring(0, 0.014),
    side = ring(height - 0.038, 0),
    top = ring(height, 0.032)
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    site.main.quad(bottom[i], bottom[j], side[j], side[i], canvas, 1, 1, 0, 0, 0.58, 1)
    site.main.quad(side[i], side[j], top[j], top[i], 0xeeeade)
  }
  site.main.quad(...top, 0xf3efe5)
}

function pillow(site: Site, p: Frame, u: number, tilt: number, color: number) {
  const point = (x: number, k: number, d: number) =>
    p(u + x - tilt * k, 0.637 + k + tilt * x, -0.096 + d - k * 0.31)
  const seam = [
    [-0.2, -0.175],
    [0, -0.21],
    [0.2, -0.175],
    [0.186, 0],
    [0.2, 0.196],
    [0, 0.17],
    [-0.2, 0.196],
    [-0.186, 0],
  ]
  for (const sign of [-1, 1]) {
    const centre = site.main.vertex(point(0, 0, 0.12 * sign), color)
    const rim = seam.map(([x, h]) => site.main.vertex(point(x, h, 0), color, 0, 0, 0.69 + h))
    for (let i = 0; i < rim.length; i++) {
      const j = (i + 1) % rim.length
      site.main.triangle(centre, rim[sign > 0 ? i : j], rim[sign > 0 ? j : i])
    }
  }
}

function sofa(site: Site, p: Frame, seats: number, accent = false) {
  const half = 0.365 * seats
  emitContact(site, p, half * 2 + 0.63, 1.38, 0.4)
  for (const u of [-half, half]) {
    for (const d of [-0.36, 0.36]) leg(site, p, u, d, 0.6, 0.053)
    bar(site.main, p(u, 0.3, -0.36), p(u, 0.81, -0.44), 0.052, ivory)
    bar(site.main, p(u, 0.61, -0.425), p(u, 0.61, 0.39), 0.064, ivory)
    site.main.quad(
      p(u - 0.032, 0.578, 0.39),
      p(u + 0.032, 0.578, 0.39),
      p(u + 0.032, 0.642, 0.39),
      p(u - 0.032, 0.642, 0.39),
      ivory,
    )
    for (let i = 0; i < 3; i++) {
      const h = 0.327 + 0.079 * i
      site.main.quad(
        p(u, h, -0.36),
        p(u, h, 0.36),
        p(u, h + 0.073, 0.36),
        p(u, h + 0.073, -0.36),
        teak,
        1,
        1,
        0,
        0,
        0.74,
        1,
      )
    }
  }
  for (const d of [-0.36, 0.36]) bar(site.main, p(-half, 0.286, d), p(half, 0.286, d), 0.064, ivory)
  bar(site.main, p(-half, 0.796, -0.44), p(half, 0.796, -0.44), 0.048, ivory)
  const edge = half - 0.02
  site.main.quad(
    p(-edge, 0.317, -0.39),
    p(-edge, 0.317, 0.395),
    p(edge, 0.317, 0.395),
    p(edge, 0.317, -0.39),
    0xa49580,
  )
  for (let i = 0; i < 5; i++) {
    const h = 0.34 + i * 0.088,
      d = -0.366 - i * 0.014
    site.main.quad(
      p(-edge, h, d),
      p(edge, h, d),
      p(edge, h + 0.082, d - 0.013),
      p(-edge, h + 0.082, d - 0.013),
      teak,
      1,
      1,
      0,
      0,
      0.62,
      1,
    )
  }
  const pitch = ((half - 0.029) * 2) / seats
  for (let i = 0; i < seats; i++) {
    const u = (i + 0.5 - seats / 2) * pitch
    pad(site, p, u, 0.317, 0.025, pitch - 0.009, 0.744, 0.132)
    pad(site, p, u, 0.448, -0.252, pitch - 0.013, 0.185, 0.437, 0.16)
  }
  if (accent) {
    pillow(site, p, -half + 0.3, -0.18, 0x097e92)
    if (seats === 3) pillow(site, p, -half + 0.78, 0.12, 0xce875d)
    pillow(site, p, half - (seats === 3 ? 0.43 : 0.31), seats === 3 ? 0.29 : -0.08, 0x34acb3)
  }
}

function lounge(site: Site, y: number) {
  const x = -10.96
  sofa(site, place(x, y, 10.61), 3, true)
  site.barrier([x - 0.71, 10.61], [x + 0.71, 10.61], 0.43)
  for (const side of [-1, 1]) {
    const u = x + 1.88 * side
    sofa(site, place(u, y, 11.67, (side * Math.PI) / 2), 2, true)
    site.barrier([u, 11.33], [u, 12.01], 0.42)
  }
  table(site, x, y, 11.73, 1.62, 0.94, 0.405)
  site.barrier([x - 0.4, 11.73], [x + 0.4, 11.73], 0.49)
  // Shallow blue earthenware bowl with a pale lip.
  site.fine.cylinder(x, y + 0.406, 11.73, 0.11, 0.24, 0.087, 20, 0x17738a, false)
  site.fine.cylinder(x, y + 0.493, 11.73, 0.24, 0.23, 0.013, 20, 0x7abcc3, false)
  site.fine.cylinder(x, y + 0.424, 11.73, 0.107, 0.23, 0.082, 20, 0x209aaa, false)
  site.fine.cylinder(x, y + 0.42, 11.73, 0.107, 0.107, 0.004, 20, 0x105e72)
  // Low bench, with a clear view across the table from the pool.
  table(site, x, y, 12.65, 1.48, 0.47, 0.445)
  site.barrier([x - 0.44, 12.65], [x + 0.44, 12.65], 0.27)
}

function chaise(site: Site, p: Frame, mesh: boolean) {
  const metal = mesh ? graphite : ivory
  emitContact(site, p, 1.14, 2.34, mesh ? 0.19 : 0.33)
  for (const u of [-0.36, 0.36]) {
    for (const d of [-0.69, 0.79]) leg(site, p, u, d, 0.3, 0.035, metal)
    bar(site.main, p(u, 0.29, -0.83), p(u, 0.29, 0.98), 0.047, metal)
    bar(site.main, p(u, 0.29, -0.23), p(u, 0.84, -0.89), 0.044, metal)
    bar(site.fine, p(u, 0.29, -0.79), p(u, 0.71, -0.735), 0.031, metal)
  }
  bar(site.main, p(-0.375, 0.29, 0.98), p(0.375, 0.29, 0.98), 0.047, metal)
  for (const [h, d, k, e, n] of [
    [0.31, 0.98, 0.31, -0.23, 15],
    [0.31, -0.23, 0.85, -0.89, 10],
  ]) {
    const at = (x: number, t: number, offset = 0) => p(x, h + (k - h) * t + offset, d + (e - d) * t)
    bar(site.main, at(-0.36, 1), at(0.36, 1), 0.039, metal)
    if (!mesh) {
      site.main.quad(at(-0.35, 0), at(0.35, 0), at(0.35, 1), at(-0.35, 1), 0xc9c7c1)
      continue
    }
    for (let i = 0; i < n; i++) {
      const a = i / n,
        b = (i + 0.37) / n
      site.main.quad(at(-0.36, a), at(0.36, a), at(0.36, b), at(-0.36, b), graphite)
    }
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.094
      site.main.quad(
        at(a - 0.013, 0, 0.005),
        at(a + 0.013, 0, 0.005),
        at(a + 0.013, 1, 0.005),
        at(a - 0.013, 1, 0.005),
        0x58565a,
      )
    }
  }
}

function upper(site: Site, y: number) {
  // Conversation group outside the bedroom. Keep the corner and approach
  // to the pool-facing pair clear. None of these props blocks the deck below.
  sofa(site, place(-12.28, y, 10.83), 3)
  for (const side of [-1, 1]) sofa(site, place(-12.28 + side * 1.52, y, 11.98, side * 1.31), 1)
  table(site, -12.28, y, 11.99, 1.14, 0.61, 0.411)
  for (const x of [-4.92, -3.57]) chaise(site, place(x, y, 11.68), false)
  for (const side of [-1, 1]) sofa(site, place(-6.66, y, 16.59 + side * 0.99, Math.PI / 2 + side * 0.25), 1)
  table(site, -6.67, y, 16.59, 0.47, 0.52, 0.46)
  // Graphite open webbing on the separate western rooftop.
  for (const x of [-31.94, -30.11]) chaise(site, place(x, y, 8.44, -0.22), true)
  table(site, -31.01, y, 8.44, 0.55, 0.5, 0.44)
}

export function seating(site: Site, y: number) {
  dining(site, y + 0.035)
  lights(site, y)
  lounge(site, y + 0.035)
  upper(site, y + 3.55)
}
