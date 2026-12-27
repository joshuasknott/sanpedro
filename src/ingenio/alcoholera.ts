import { iron, lime, render, type Face, type P, type Works } from './model.ts'
import type { V } from '../world/batch.ts'

function oculus(s: Works, { at, w, box }: Face) {
  const u = w / 2,
    y = 6.45
  const ring = (i: number, r: number, d: number) =>
    at(u + Math.cos((i * Math.PI) / 16) * r, y + Math.sin((i * Math.PI) / 16) * r, d)
  const centre = s.trim.vertex(at(u, y, 0.038), 0x192435)
  for (let i = 0; i < 32; i++) {
    const r = i % 4 < 2 ? 0.83 : 0.71
    s.trim.triangle(
      centre,
      s.trim.vertex(ring(i, 0.5, 0.038), 0x192435),
      s.trim.vertex(ring(i + 1, 0.5, 0.038), 0x192435),
    )
    s.trim.quad(
      ring(i, 0.5, 0.15),
      ring(i + 1, 0.5, 0.15),
      ring(i + 1, r, 0.15),
      ring(i, r, 0.15),
      [0xb57d61, 0xc6886c, 0xb37154][i % 3],
    )
    s.trim.quad(ring(i, 0.5, 0.035), ring(i + 1, 0.5, 0.035), ring(i + 1, 0.5, 0.15), ring(i, 0.5, 0.15), 0x633d32)
    s.trim.quad(ring(i, r, 0), ring(i + 1, r, 0), ring(i + 1, r, 0.15), ring(i, r, 0.15), 0x9c5d47)
  }
  for (let j = -2; j <= 2; j++) {
    const d = j * 0.18,
      len = 2 * Math.sqrt(0.25 - d * d)
    box(u + d, y, 0.06, 0.024, len, 0.028, iron, s.fine)
    box(u, y + d, 0.06, len, 0.024, 0.028, iron, s.fine)
  }
  s.trim.quad(at(u, 8.24, 0.09), at(u + 0.4, 8.68, 0.09), at(u, 9.12, 0.09), at(u - 0.4, 8.68, 0.09), lime)
  box(u, 8.68, 0.104, 0.105, 0.105, 0.028, 0xb8a689, s.fine)
}

function gable(s: Works, f: Face, front: boolean) {
  const { w, at, box } = f
  f.wall(7, render)
  const step = w / 7
  for (let j = 0; j < 7; j++) {
    const u = (j + 0.5) * step,
      y = 7.76 + Math.min(j, 6 - j) * 0.8
    box(u, (y + 7) / 2, -0.12, step, y - 7, 0.24, render)
    box(u, y - 0.25, 0.028, step, 0.5, 0.22, lime)
    box(u, y, -0.04, step + 0.016, 0.11, 0.46, lime)
    if (front) f.band(u - step / 2, u + step / 2, y - 0.43, 0.32)
    if (j === 3) continue
    const side = j < 3 ? -1 : 1,
      x = u + side * (step / 2 - 0.19)
    box(x, y - 0.65, 0.024, 0.42, 0.95, 0.226, lime)
    if (front)
      s.blue.quad(
        at(x - 0.16, y - 1.12, 0.156),
        at(x + 0.16, y - 1.12, 0.156),
        at(x + 0.16, y - 0.43, 0.156),
        at(x - 0.16, y - 0.43, 0.156),
        0xffffff,
        1,
        0.48,
        0,
        0.01,
      )
  }
  f.pier(0.29, 6.95)
  f.pier(w - 0.29, 6.95)
  if (front) {
    f.arch(w / 2, -0.25, 3.32, 4.38, true)
    oculus(s, f)
  } else {
    box(w / 2, 1.29, 0.035, 1.37, 3.12, 0.095, 0x48312c)
    for (let i = 1; i <= 7; i++) {
      box((w * i) / 8, 5.62, 0.026, 0.33, 0.29, 0.064, 0x635b54)
      if (i % 4) box((w * i) / 8, 2.37, 0.025, 0.46, 0.69, 0.082, iron)
    }
    const vent = (x: number, y: number) => s.trim.vertex(at(w / 2 + x, y, 0.03), 0x443c36)
    s.trim.triangle(vent(-0.85, 7.36), vent(0.85, 7.36), vent(0, 8.23))
  }
}

function distillery(s: Works, points: P[], base: number) {
  const top = 15.2
  const middle: V = [(points[1][0] + points[4][0]) / 2, base + top, (points[1][1] + points[4][1]) / 2]
  for (let j = 0; j < points.length; j++) {
    const a = points[j],
      b = points[(j + 1) % points.length]
    const f = s.face(a, b, base)
    const { w, box, arch, at } = f
    f.wall(top, render, j === 4 ? 6.9 : -1.25)
    if (j !== 4) {
      box(w / 2, -0.14, 0.015, w, 1.23, 0.09, lime)
      if (j !== 3 && j !== 5) f.pier(0.3, 13.92)
      if (j !== 5) f.pier(w - 0.3, 13.92)
    }
    const bays = j >= 4 ? [] : j === 1 ? [0.28, 0.72] : [0.49]
    for (const t of bays) {
      const u = w * t
      arch(u, 0.89, 1.22, 1.28)
      arch(u, 5.59, 1.12, 2.58)
      arch(u, 11.72, 1.24, 0.78)
    }
    if (j === 0) {
      arch(1.77, -0.23, 1.92, 2.55, true)
      for (let k = 0; k < 19; k++) box(1.75, 3.34 + k * 0.32, 0.116, 0.55, 0.032, 0.23, iron, s.fine)
      for (const x of [3.21, 7.08]) {
        box(x, 2.67, 0.26, 0.05, 0.06, 0.55, iron, s.fine)
        box(x, 2.87, 0.5, 0.21, 0.34, 0.21, 0xffe3ad, s.fine)
        box(x, 3.08, 0.5, 0.34, 0.09, 0.34, iron, s.fine)
      }
    }
    box(w / 2, 13.98, 0.035, w + 0.13, 0.145, 0.24, lime)
    f.band(0, w, 14.06, 0.5, true)
    box(w / 2, 14.67, 0.04, w + 0.22, 0.23, 0.36, lime)
    box(w / 2, 14.94, 0.05, w + 0.48, 0.32, 0.56, 0xeee8db)
    box(w / 2, 15.16, 0.07, w + 0.73, 0.14, 0.81, lime)
    box(w / 2, 15.32, -0.1, w + 0.09, 0.21, 0.36, 0x975544)
    const count = Math.round(w / 1.12)
    for (let k = 0; k < count; k++) {
      const u = ((k + 0.5) * w) / count
      box(u, 15.54, -0.1, 0.69, 0.24, 0.35, 0xa35b45)
      box(u, 15.78, -0.1, 0.42, 0.25, 0.34, 0xad6750)
    }
    s.trim.triangle(
      s.trim.vertex(middle, 0xcbbaa1),
      s.trim.vertex(at(0, top), 0xcbbaa1),
      s.trim.vertex(at(w, top), 0xcbbaa1),
    )
  }
  // A small rooftop service enclosure and paired vents visible above the courtyard.
  s.trim.box(-555.8, base + 15.7, 205.7, 2.8, 1.1, 2.4, lime, 0.805, -0.593)
  for (const x of [-555.95, -555.03]) s.trim.cylinder(x, base + 16.2, 205.66, 0.31, 0.31, 0.15, 10, iron)
}

export function alcoholera(s: Works, p: P[], base: number) {
  const [rear, corner, elbow, court, bevel, street, end] = p
  // The street side is clipped by the road compiler. Keep that bevel, including
  // above eye level, so that neither the doorway nor the cornice enters asphalt.
  const join: P = [end[0] + (street[0] - end[0]) * 0.75, end[1] + (street[1] - end[1]) * 0.75]
  const inner: P = [elbow[0] - 0.83, elbow[1] - 1.12]
  distillery(s, [elbow, court, bevel, street, join, inner], base)
  const west = s.face(rear, corner, base),
    east = s.face(join, end, base)
  gable(s, west, false)
  gable(s, east, true)
  for (const [a, b, count] of [
    [corner, elbow, 3],
    [end, rear, 5],
  ] as const) {
    const f = s.face(a, b, base)
    f.wall(7, render)
    f.box(f.w / 2, -0.06, 0.014, f.w, 1.04, 0.08, lime)
    f.box(f.w / 2, 6.11, 0.03, f.w, 0.12, 0.23, lime)
    f.band(0, f.w, 6.17, 0.36)
    f.box(f.w / 2, 6.65, 0.04, f.w, 0.24, 0.42, lime)
    f.box(f.w / 2, 6.87, 0.08, f.w, 0.205, 0.62, lime)
    for (let i = 0; i < count; i++) {
      f.arch(((i + 0.5) * f.w) / count, 4.32, 1.88, 1.04)
      if (i) f.pier((i * f.w) / count, 6.05)
    }
    for (const x of [0.58, f.w - 0.58]) f.box(x, 3.26, 0.228, 0.093, 7.16, 0.094, 0x807e78, s.fine)
  }
  // Two planes of flat Alicante tile, broken by a raised ventilating ridge.
  for (const sign of [-1, 1]) {
    const slope = (t: number, h: number) =>
      [west.at(west.w * (0.5 + t * sign), h, -0.11), east.at(east.w * (0.5 - t * sign), h, -0.11)] as const
    const [a, b] = slope(0.525, 6.97),
      [c, d] = slope(0.14, 8.36)
    const [e, f] = slope(0.17, 8.62),
      [g, h] = slope(0, 9.18)
    s.clay.quad(a, b, d, c, 0xe9b28b, 14, 1.8)
    s.trim.quad(c, d, f, e, 0x4a3529)
    s.clay.quad(e, f, h, g, 0xe4a677, 14, 0.78)
    s.trim.quad([a[0], a[1] - 0.13, a[2]], [b[0], b[1] - 0.13, b[2]], b, a, 0x966048)
  }
}
