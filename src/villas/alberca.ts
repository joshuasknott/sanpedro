import type { Batch, V } from '../world/batch.ts'
import type { Hip } from './hip.ts'
import { at } from './plan.ts'
import type { Side, Villa } from './plan.ts'

// Lot 389. The eaves follow the surveyed upper plate. Fit the two visible
// ridge runs, raised central hip and rear returns in the pool wall's frame.
// The aerial constrains the plan, not the heights or the fenestration.
export function albercaHip(sides: Side[]): Hip {
  const p = sides.map(({ x, z }): V => [x, 0, z])
  const point = (u: number, run: number, rise: number) => at(sides[3], u, rise, -run)
  const west = point(1.86, 3.15, 3.15),
    east = point(23.31, 3.15, 3.15)
  const a = point(9.72, 0, 0),
    b = point(16.75, 0, 0)
  const left = point(9.72, 3.15, 3.15),
    right = point(16.75, 3.15, 3.15)
  const peak = point(13.2, 3.87, 4.48),
    step = point(0.32, 3.24, 1.61)
  const faces: Hip['faces'] = []
  const ridges: Hip['ridges'] = [
    [west, left],
    [east, right],
    [a, peak],
    [b, peak],
    [p[9], peak],
    [p[10], peak],
    [p[0], step],
    [p[1], step],
    [p[3], west],
    [p[14], west],
    [p[4], east],
    [p[5], east],
  ]
  // The standard tile emitter expects the highest vertex last. Orient each
  // course across the grade of its own plane, including the oblique valleys.
  function facet(l: V, r: V, tip: V) {
    let [a, b, c] = [l, r, tip].sort((a, b) => a[1] - b[1])
    if ((b[2] - a[2]) * (c[0] - a[0]) < (b[0] - a[0]) * (c[2] - a[2])) {
      ;[a, b] = [b, a]
    }
    if (a[1] === c[1]) {
      ;[a, b, c] = [b, c, a]
    }
    const dx = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    const dz = (b[2] - a[2]) * (c[1] - a[1]) - (c[2] - a[2]) * (b[1] - a[1])
    const length = Math.hypot(dx, dz)
    faces.push({ a, b, c, d: c, ux: dx / length, uz: dz / length })
  }
  facet(p[3], a, left)
  facet(p[3], left, west)
  facet(a, b, peak)
  facet(a, peak, left)
  facet(b, right, peak)
  facet(b, p[4], east)
  facet(b, east, right)
  facet(p[4], p[5], east)
  facet(p[0], p[1], step)
  facet(p[1], p[2], step)
  facet(p[2], p[3], west)
  facet(p[2], west, step)
  facet(p[15], p[0], step)
  facet(p[14], p[15], west)
  facet(p[15], step, west)

  function wing(i: number, dir: number, end: V, join: V, low: V, high: V) {
    const [base, l, m, n, r] = Array.from({ length: 5 }, (_, k) => p[i + dir * k])
    facet(base, end, l)
    facet(end, low, l)
    facet(end, join, low)
    facet(l, m, high)
    facet(l, high, low)
    facet(m, n, high)
    facet(n, r, high)
    facet(r, low, high)
    facet(r, join, low)
    facet(r, peak, join)
    ridges.push([low, high], [m, high], [n, high])
  }
  wing(14, -1, west, left, point(8.42, 4.35, 2.04), point(8.42, 8.43, 2.04))
  wing(5, 1, east, right, point(18, 4.22, 1.9), point(18, 8.5, 1.9))
  facet(p[9], peak, p[10])
  return { faces, ridges, peak, decks: [] }
}

export function albercaVents(v: Villa, b: Batch, s: Side, top: number) {
  for (const [u, run, h] of [
    [4.36, 5.48, 1.26],
    [17.73, 5.13, 1.53],
  ]) {
    const [x, , z] = at(s, u, top, -run)
    b.box(x, top + h / 2, z, 0.74, h, 0.64, v.lime, s.ux, s.uz)
    b.box(x, top + h + 0.09, z, 0.62, 0.18, 0.52, 0x493e34, s.ux, s.uz)
    b.box(x, top + h + 0.24, z, 0.91, 0.12, 0.8, v.stone, s.ux, s.uz, true)
  }
}

// The annexes have no near-detail pass. Keep the smaller amount of
// joinery on those two buildings in the shell along with the actual holes.
export function albercaWall(v: Villa, s: Side, y: number, b: Batch, atlas?: Batch) {
  const upper = y > v.base
  const arch = v.annex ? s.id === (v.p[0] === -1466 ? 4 : 0) : !upper && s.id === 20
  const row = v.annex || upper ? s.id === 6 : s.id === 12 || s.id === 28
  if (!arch && !row) return false

  const detail = !atlas || v.annex
  const width = arch ? (v.annex ? 2.22 : 2.08) : v.annex ? 1.22 : upper ? 1.52 : 1.66
  const half = width / 2
  const sill = y + (upper ? 1.01 : v.annex && !arch ? 0.85 : arch && !v.annex ? 0.055 : 0.17)
  const head = y + (arch ? (v.annex ? 2.01 : 2.15) : upper ? 2.57 : v.annex ? 2.28 : 2.47)
  const height = head - sill
  const recess = arch ? -0.38 : -0.2
  const pt = (u: number, h: number, d = 0) => at(s, u, h, d)
  const panel = (u: number, h: number, d: number, w: number, t: number, color: number, shade = 1) => {
    const l = u - w / 2,
      r = u + w / 2
    b.quad(pt(l, h, d), pt(r, h, d), pt(r, h + t, d), pt(l, h + t, d), color, 1, 1, 0, 0, shade, 0.84 * shade)
  }
  const plaster = (l: number, r: number, low: number, high: number) =>
    b.quad(
      pt(l, low),
      pt(r, low),
      pt(r, high),
      pt(l, high),
      v.lime,
      1,
      (high - low) / v.floor,
      0,
      (low - y) / v.floor,
      0.82 + 0.16 * ((low - y) / v.floor),
      0.82 + 0.16 * ((high - y) / v.floor),
    )
  const reveal = (l: number, low: number, r: number, high: number) =>
    b.quad(pt(l, low), pt(r, high), pt(r, high, recess), pt(l, low, recess), v.lime, 1, 1, 0, 0, 0.84, 0.38)

  // Segmental stone arch. Continue the curved soffit all the way back
  // to a divided fanlight, so the opening reads from along the return too.
  function fan(u: number) {
    const rise = v.annex ? 0.39 : 0.51
    const curve = (i: number, edge = 0, d = 0) =>
      pt(u - (half + edge) * Math.cos((i * Math.PI) / 8), head + (rise + edge) * Math.sin((i * Math.PI) / 8), d)
    for (let i = 0; i < 8; i++) {
      const a = curve(i),
        c = curve(i + 1)
      if (atlas) {
        b.quad(a, c, [c[0], y + v.floor, c[2]], [a[0], y + v.floor, a[2]], v.lime, 1, 1, 0, 0, 0.92, 0.98)
        b.quad(c, a, curve(i, 0, recess), curve(i + 1, 0, recess), v.stone, 1, 1, 0, 0, 0.78, 0.35)
        b.triangle(
          b.vertex(pt(u, head, recess), 0x354445),
          b.vertex(curve(i + 1, 0, recess), 0x243237),
          b.vertex(curve(i, 0, recess), 0x243237),
        )
      }
      if (detail) {
        b.quad(
          curve(i, 0, 0.025),
          curve(i + 1, 0, 0.025),
          curve(i + 1, 0.125, 0.025),
          curve(i, 0.125, 0.025),
          v.stone,
        )
        if (i > 0 && i % 2 === 0)
          b.quad(
            pt(u - 0.025, head, recess + 0.012),
            pt(u + 0.025, head, recess + 0.012),
            curve(i + 0.05, 0, recess + 0.012),
            curve(i - 0.05, 0, recess + 0.012),
            v.timber,
          )
      }
    }
    if (!detail) return
    for (const sign of [-1, 1]) {
      const jamb = u + sign * (half + 0.0625)
      panel(jamb, sill, 0.025, 0.125, height, v.stone)
      panel(jamb, head - 0.085, 0.036, 0.235, 0.09, v.stone)
      if (!v.annex) {
        const lamp = u + sign * 1.393
        const [x, , z] = pt(lamp, y + 2.32, 0.065)
        b.box(x, y + 2.32, z, 0.17, 0.36, 0.145, 0x403932, s.ux, s.uz, true)
        panel(lamp, y + 2.2, 0.142, 0.128, 0.23, 0xe5c78c)
      }
    }
  }

  function shutters(u: number) {
    const w = width * 0.36
    for (const sign of [-1, 1]) {
      const hinge = u + sign * (half + 0.05)
      const edge = hinge + sign * w
      const slat = (h: number, t: number, offset: number, color: number) => {
        const a = sign > 0 ? hinge : edge,
          c = sign > 0 ? edge : hinge
        const da = (sign > 0 ? 0.04 : 0.122) + offset,
          dc = (sign > 0 ? 0.122 : 0.04) + offset
        b.quad(pt(a, h, da), pt(c, h, dc), pt(c, h + t, dc), pt(a, h + t, da), color)
      }
      slat(sill, height, 0, v.shutter)
      for (const h of [sill + 0.06, sill + height * 0.5, head - 0.13]) slat(h, 0.07, 0.012, 0x414837)
      if (!v.annex) for (let j = 0; j < 3; j++) slat(head - 0.23 - j * 0.095, 0.031, 0.006, 0x72775c)
    }
  }

  const centres = arch
    ? [s.w / 2]
    : upper
      ? [1.8, 5.2, 8.62, s.w / 2, 17.94, 21.32, 24.67]
      : v.annex
        ? [s.w * 0.26, s.w * 0.74]
        : [s.w / 6, s.w / 2, (s.w * 5) / 6]
  if (atlas) {
    plaster(0, s.w, y, sill)
    if (!arch) plaster(0, s.w, head, y + v.floor)
  }
  const pierTop = arch ? y + v.floor : head
  let last = 0
  for (const [i, u] of centres.entries()) {
    const l = u - half,
      r = u + half
    if (atlas) {
      plaster(last, l, sill, pierTop)
      last = r
      if (!arch) reveal(r, head, l, head)
      reveal(l, head, l, sill)
      reveal(r, sill, r, head)
      reveal(l, sill, r, sill)
      panel(u, sill, recess, width, height, v.timber, 0.7)
      const room = (i + s.id / 2 + (v.annex ? 1 : 0)) % 4
      atlas.quad(
        pt(l + 0.076, sill + 0.095, recess + 0.016),
        pt(r - 0.076, sill + 0.095, recess + 0.016),
        pt(r - 0.076, head - 0.077, recess + 0.016),
        pt(l + 0.076, head - 0.077, recess + 0.016),
        0xffffff,
        1,
        1,
        0,
        16 * (32 + room),
      )
      panel(u, sill, recess + 0.04, 0.065, height, v.timber)
    }
    if (arch) fan(u)
    if (!detail) continue
    const lip = arch ? 0.085 : 0.118
    b.quad(pt(l - 0.1, sill, lip), pt(r + 0.1, sill, lip), pt(r + 0.1, sill), pt(l - 0.1, sill), v.stone)
    panel(u, sill - 0.085, lip, width + 0.2, 0.085, v.stone)
    panel(u, head - 0.41, recess + 0.049, width, 0.054, v.timber)
    if (!upper) {
      for (const sign of [-1, 1])
        panel(u + sign * width * 0.25, sill + 0.078, recess + 0.03, 0.035, height - 0.145, v.timber)
      panel(u, sill + 0.66, recess + 0.042, width, 0.045, v.timber)
    }
    if (!arch && (!upper || i % 2 === 0)) shutters(u)
    if (upper && i % 2 === 1) {
      // Shallow wrought-iron guards, fixed into the cheeks of the opening.
      for (const h of [0.08, 0.58]) panel(u, sill + h, 0.059, width + 0.13, 0.044, 0x382f2a)
      for (let j = 0; j <= 10; j++) panel(l + (j * width) / 10, sill + 0.083, 0.048, 0.024, 0.52, 0x423831)
    }
  }
  if (atlas) plaster(last, s.w, sill, pierTop)
  if (detail && upper) {
    const [x, , z] = pt(s.w / 2, y, 0.036)
    b.box(x, y + 0.064, z, s.w, 0.128, 0.106, v.stone, s.ux, s.uz, true)
  }
  return true
}
