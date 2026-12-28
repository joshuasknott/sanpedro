import { ShapeUtils, Vector2 } from 'three'
import { type Model } from '../arcada/model.ts'
import { at, type Side } from '../villas/plan.ts'
import { tileFaces } from '../villas/material.ts'
import { type V } from '../world/batch.ts'
import { across, depth, floor, type House, ux, uz } from './plan.ts'

// IGN PNOA July 2025, EPSG:25830 320450,4038120 to 320640,4038260.
// One dark street pitch and one sunlit garden pitch per offset run.
// First-coverage LiDAR along the high strip gives 8.7–9.7 m over grade.
// The two small third-level areas fit under the gables as loft space.
export const band = 6.17
function height(h: House, x: number, z: number) {
  return h.base + 9.41 - 0.38 * Math.abs(depth(x, z) - h.ridge)
}

function pitches(m: Model, h: House) {
  const tiles = tileFaces(m.shell)
  const clay = [0xedbc91, 0xe4b892, 0xf0c297, 0xe4ac81][h.i % 4]
  const ridge: V[] = []
  for (const sign of [-1, 1]) {
    const points: Vector2[] = []
    for (const s of h.upper) {
      const a = depth(s.x, s.z) - h.ridge
      const b = a + s.w * depth(s.ux, s.uz)
      if (sign * a >= 0) points.push(new Vector2(s.x, s.z))
      if (a * b < 0) {
        const p = at(s, (s.w * a) / (a - b), h.base + 9.41, 0)
        points.push(new Vector2(p[0], p[2]))
        if (sign === 1) ridge.push(p)
      }
    }
    const indices = points.map(({ x, y: z }) =>
      tiles.vertex([x, height(h, x, z), z], clay, across(x, z) * 0.32, (height(h, x, z) - h.base) * 0.63, 4.1),
    )
    for (const [a, b, c] of ShapeUtils.triangulateShape(points, []))
      tiles.triangle(indices[c], indices[b], indices[a])
  }
  // Folded barrel ridge over the joint, with a darker weathered lip.
  const [a, b] = ridge.sort((a, b) => a[0] - b[0])
  const cap = (p: V, d: number): V => [p[0] - uz * d, p[1] + (d ? -0.045 : 0.102), p[2] + ux * d]
  for (const sign of [-1, 1]) {
    const l = sign < 0 ? a : b,
      r = sign < 0 ? b : a
    m.shell.quad(cap(l, 0), cap(r, 0), cap(r, sign * 0.155), cap(l, sign * 0.155), 0xbb8463, 1, 1, 0, 0, 1, 0.64)
  }
}

// Close each party wall once. Follow whichever pitch is higher at that
// point, including the intersection of opposite slopes on each step.
function party(m: Model, h: House, next: House, s: Side) {
  const cuts = [0, s.w]
  const slope = depth(s.ux, s.uz)
  const start = depth(s.x, s.z)
  for (const house of [h, next]) {
    const u = (house.ridge - start) / slope
    if (u > 0 && u < s.w) cuts.push(u)
  }
  cuts.sort((a, b) => a - b)
  function levels(u: number) {
    const [x, , z] = at(s, u, 0, 0)
    const a = height(h, x, z),
      b = height(next, x, z)
    return { diff: a - b, top: Math.max(a, b) }
  }
  const extra: number[] = []
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1],
      b = cuts[i],
      da = levels(a).diff,
      db = levels(b).diff
    if (da * db < 0) extra.push(a + ((b - a) * da) / (da - db))
  }
  cuts.push(...extra)
  cuts.sort((a, b) => a - b)
  const bottom = Math.min(h.base, next.base) + floor - 0.02
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1],
      b = cuts[i]
    if (b - a < 0.001) continue
    const topA = levels(a).top,
      topB = levels(b).top
    m.shell.quad(
      at(s, a, bottom, 0),
      at(s, b, bottom, 0),
      at(s, b, topB, 0),
      at(s, a, topA, 0),
      h.paint,
      1,
      1,
      0,
      0,
      0.74,
      0.94,
    )
    for (const d of [-0.069, 0.069])
      m.shell.quad(
        at(s, a, topA + 0.052, 0),
        at(s, b, topB + 0.052, 0),
        at(s, b, topB - 0.018, d),
        at(s, a, topA - 0.018, d),
        0xb88766,
      )
  }
}

function verge(m: Model, h: House, s: Side) {
  const mid = (h.ridge - depth(s.x, s.z)) / depth(s.ux, s.uz)
  const cuts = mid > 0 && mid < s.w ? [0, mid, s.w] : [0, s.w]
  for (let i = 1; i < cuts.length; i++) {
    const l = cuts[i - 1],
      r = cuts[i]
    const p = (u: number, dy: number, d = 0): V => {
      const [x, , z] = at(s, u, 0, 0)
      return at(s, u, height(h, x, z) + dy, d)
    }
    const bottom = h.base + band
    m.shell.quad(at(s, l, bottom, 0), at(s, r, bottom, 0), p(r, -0.165), p(l, -0.165), h.paint, 1, 1, 0, 0, 1, 0.75)
    m.shell.quad(p(l, -0.165), p(r, -0.165), p(r, -0.165, 0.109), p(l, -0.165, 0.109), 0x97735d)
    m.shell.quad(
      p(l, -0.165, 0.109),
      p(r, -0.165, 0.109),
      p(r, -0.035, 0.109),
      p(l, -0.035, 0.109),
      0x946649,
      1,
      1,
      0,
      0,
      0.58,
      0.98,
    )
    m.shell.quad(p(l, -0.035, 0.109), p(r, -0.035, 0.109), p(r, 0), p(l, 0), 0xbc8762)
    m.fine.quad(p(l, -0.29, 0.03), p(r, -0.29, 0.03), p(r, -0.172, 0.03), p(l, -0.172, 0.03), 0xf7e1c6)
    if (Math.abs(across(s.ux, s.uz)) < 0.9) continue
    // Short alternating barrel mouths on the leading edge of the tile bed.
    const n = Math.round((r - l) / 0.296)
    for (let j = 0; j < n; j++) {
      const a = l + ((r - l) * j) / n,
        b = l + ((r - l) * (j + 1)) / n,
        c = (a + b) / 2
      const tint = [0xc79770, 0xbf865e, 0xad775a, 0xdaa27b][(h.i + j) % 4]
      m.fine.quad(p(a, -0.04, 0.115), p(c, 0.017, 0.115), p(c, 0.06, -0.08), p(a, 0.013, -0.08), tint)
      m.fine.quad(
        p(c, 0.017, 0.115),
        p(b, -0.04, 0.115),
        p(b, 0.013, -0.08),
        p(c, 0.06, -0.08),
        tint,
        1,
        1,
        0,
        0,
        0.72,
        0.89,
      )
    }
  }
}

// Slender rendered stacks with an open lantern and a small hipped cap.
// Positions come from the roof rows, proportions from the public street view.
function stack(m: Model, h: House) {
  const start = h.upper[0],
    u = across(start.x, start.z) + (h.i === 0 || h.i >= 9 ? 5.45 : 3.28)
  const v = h.ridge - 2.55
  const x = ux * u - uz * v,
    z = uz * u + ux * v
  const box = (y: number, w: number, t: number, c: number) => m.shell.box(x, h.base + y, z, w, t, w, c, ux, uz)
  box(9.025, 0.46, 1.55, h.paint)
  box(9.786, 0.55, 0.094, 0xffefd1)
  box(9.913, 0.4, 0.162, 0x41372f)
  const cap: V = [x, h.base + 10.26, z]
  for (let i = 0; i < 4; i++) {
    const point = (j: number, r: number, y: number): V => {
      const a = (j * Math.PI) / 2 + Math.PI / 4
      return [
        x + r * (Math.cos(a) * ux - Math.sin(a) * uz),
        h.base + y,
        z + r * (Math.cos(a) * uz + Math.sin(a) * ux),
      ]
    }
    const [px, py, pz] = point(i, 0.27, 9.914)
    m.fine.box(px, py, pz, 0.075, 0.18, 0.075, 0xffe6c8, ux, uz)
    m.shell.triangle(
      m.shell.vertex(point(i, 0.42, 9.99), 0xab7656),
      m.shell.vertex(cap, 0xe1bd8f),
      m.shell.vertex(point(i + 1, 0.42, 9.99), 0xb68161),
    )
  }
}

export function roof(m: Model, h: House, next?: House) {
  pitches(m, h)
  for (const s of h.upper) {
    if (s.id >= 0) verge(m, h, s)
    else if (s.id === -2 && next) party(m, h, next, s)
  }
  stack(m, h)
}
