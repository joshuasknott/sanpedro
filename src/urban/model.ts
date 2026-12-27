import { Batch, paint } from '../world/batch.ts'
import type { V } from '../world/batch.ts'
import type { Rect } from './print.ts'

export const iron = 0x293436,
  steel = 0x69787b,
  alloy = 0xb1b8b8,
  seam = 0x182326
const lens = 0xffefd1

export class Model extends Batch {
  bulbs: V[] = []
  // A tapered four-sided rail, with an optional horizontal offset at its top.
  rail(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    w: number,
    d: number,
    color: number,
    w1 = w,
    d1 = d,
  ) {
    const corners = (a: number, b: number, c: number, u: number, v: number): V[] => [
      [a - u / 2, b, c + v / 2],
      [a + u / 2, b, c + v / 2],
      [a + u / 2, b, c - v / 2],
      [a - u / 2, b, c - v / 2],
    ]
    const lo = corners(x, y, z, w, d),
      hi = corners(x + dx, y + dy, z + dz, w1, d1)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.quad(lo[i], lo[j], hi[j], hi[i], color, 1, 1, 0, 0, color === lens ? 1 : 0.8)
    }
    this.quad(hi[0], hi[1], hi[2], hi[3], color)
    this.quad(lo[3], lo[2], lo[1], lo[0], color)
  }

  // A segment with a rectangular cross section, horizontal or raked in the YZ plane.
  bar(x: number, y: number, z: number, dy: number, dz: number, w: number, h: number, color: number) {
    const scale = (h * 0.5) / Math.hypot(dy, dz)
    const a = scale * dz,
      b = -scale * dy
    const start: V[] = [
      [x - w / 2, y + a, z + b],
      [x + w / 2, y + a, z + b],
      [x + w / 2, y - a, z - b],
      [x - w / 2, y - a, z - b],
    ]
    const end: V[] = start.map(([u, v, t]) => [u, v + dy, t + dz])
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.quad(start[i], end[i], end[j], start[j], color)
    }
    this.quad(start[0], start[1], start[2], start[3], color)
    this.quad(end[3], end[2], end[1], end[0], color)
  }

  print(rect: Rect, x: number, y: number, z: number, w: number, h: number, ux = 1, uz = 0) {
    const [a, b, u, v] = rect
    const dx = ux * w * 0.5,
      dz = uz * w * 0.5
    this.quad(
      [x - dx, y - h / 2, z - dz],
      [x + dx, y - h / 2, z + dz],
      [x + dx, y + h / 2, z + dz],
      [x - dx, y + h / 2, z - dz],
      0xffffff,
      (u - 3) / 1024,
      (v - 3) / 1024,
      2 + (a + 1.5) / 1024,
      1 - (b + v - 1.5) / 1024,
    )
  }

  light(x: number, y: number, z: number, w: number, h: number, d: number, flare = true) {
    this.box(x, y, z, w, h, d, lens, 1, 0, true)
    if (flare) this.bulbs.push([x, y - h / 2 - 0.015, z])
  }

  finish() {
    const geometry = this.build()
    const uv = geometry.getAttribute('uv'),
      color = geometry.getAttribute('color')
    // On luminaires, the two texels select the housing or the emitting diffuser.
    // For printed furniture, UVs above two select artwork. The rest sample white.
    for (let i = 0; i < uv.count; i++) {
      if (this.bulbs.length) {
        const lit = color.getX(i) === 1 && Math.abs(color.getY(i) - paint(lens).g) < 0.001
        uv.setXY(i, lit ? 0.75 : 0.25, 0.5)
      } else if (uv.getX(i) > 2) uv.setX(i, uv.getX(i) - 2)
      else uv.setXY(i, 0.942, 0.444)
    }
    return geometry
  }
}

export function column(m: Model, low: boolean, height: number, color: number, radius: number) {
  m.cylinder(0, -0.14, 0, radius, radius * 0.58, height + 0.14, low ? 5 : 10, color, false)
  if (low) return
  m.cylinder(0, -0.14, 0, 0.172, 0.172, 0.2, 10, iron)
  m.cylinder(0, 0.06, 0, radius * 1.37, radius * 1.1, 0.42, 10, color)
  m.cylinder(0, 0.48, 0, radius * 1.15, radius, 0.03, 10, steel)
  m.box(0, 0.8, radius * 0.92, 0.082, 0.365, 0.014, iron)
  m.box(0, 0.8, radius, 0.068, 0.34, 0.012, color)
  for (const y of [0.65, 0.95]) m.box(0, y, radius + 0.008, 0.014, 0.012, 0.006, alloy)
  for (const x of [-0.098, 0.098])
    for (const z of [-0.098, 0.098]) m.cylinder(x, 0.06, z, 0.017, 0.015, 0.026, 6, steel)
}

// Dark, square, tapered cast lanterns on residential lanes. The open cage is
// built around a recessed warm diffuser, so the silhouette holds up at eye level.
export function villa(low: boolean) {
  const m = new Model()
  const finish = 0x303c3b
  if (low) {
    column(m, true, 3.76, finish, 0.087)
    m.light(0, 3.98, 0, 0.32, 0.44, 0.32)
    m.rail(0, 4.2, 0, 0, 0.2, 0, 0.53, 0.53, iron, 0.09, 0.09)
    return m
  }
  m.cylinder(0, -0.14, 0, 0.174, 0.174, 0.21, 12, iron)
  for (const [y, a, b, h] of [
    [0.07, 0.166, 0.145, 0.07],
    [0.14, 0.143, 0.111, 0.52],
    [0.66, 0.125, 0.118, 0.06],
    [0.72, 0.118, 0.081, 0.14],
    [0.86, 0.087, 0.085, 0.045],
    [0.905, 0.077, 0.054, 2.49],
    [3.395, 0.076, 0.076, 0.06],
    [3.455, 0.059, 0.095, 0.125],
    [3.58, 0.095, 0.066, 0.075],
    [3.655, 0.068, 0.149, 0.078],
  ]) {
    m.cylinder(0, y, 0, a, b, h, 10, finish)
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    m.rail(
      0.136 * Math.cos(a),
      0.15,
      0.136 * Math.sin(a),
      -0.029 * Math.cos(a),
      0.5,
      -0.029 * Math.sin(a),
      0.023,
      0.023,
      iron,
    )
  }
  m.rail(0, 3.72, 0, 0, 0.047, 0, 0.277, 0.277, iron, 0.353, 0.353)
  m.rail(0, 3.767, 0, 0, 0.434, 0, 0.28, 0.28, lens, 0.386, 0.386)
  m.bulbs.push([0, 3.98, 0])
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      m.rail(x * 0.152, 3.76, z * 0.152, x * 0.055, 0.449, z * 0.055, 0.027, 0.027, iron)
    }
  m.box(0, 4.202, 0, 0.486, 0.041, 0.486, iron, 1, 0, true)
  m.rail(0, 4.222, 0, 0, 0.132, 0, 0.519, 0.519, finish, 0.196, 0.196)
  m.box(0, 4.363, 0, 0.153, 0.038, 0.153, seam)
  m.cylinder(0, 4.38, 0, 0.062, 0.024, 0.096, 8, iron)
  m.cylinder(0, 4.476, 0, 0.029, 0.004, 0.052, 7, iron)
  return m
}

export function street(kind: 'duero' | 'boulevard' | 'trunk' | 'avenue', low: boolean) {
  const m = new Model()
  const tall = kind === 'trunk',
    paired = kind === 'duero' || kind === 'boulevard'
  // The two pedestrian arms at 4 m and 3 m follow Marbella's 25 March 2026
  // lighting renewal on Marqués del Duero. The road variant has a high outreach.
  const height = kind === 'duero' ? 4 : tall ? 9.7 : paired ? 7.25 : 6.6
  const coat = tall ? 0x90999a : paired ? 0x434e53 : 0x4c6573
  const length = tall ? 2.48 : paired ? 1.32 : 1.14
  column(m, low, height + 0.095, coat, tall ? 0.116 : 0.094)
  function arm(y: number, reach: number, rise: number) {
    const dir = Math.sign(reach)
    m.bar(0, y, 0, rise, reach, 0.087, 0.089, coat)
    const z = reach + dir * 0.19,
      top = y + rise
    m.box(0, top, z, 0.35, 0.105, 0.73, coat, 1, 0, true)
    m.light(0, top - 0.071, z + 0.078 * dir, 0.271, 0.046, 0.477)
    if (low) return
    m.cylinder(0, y - 0.112, 0, 0.088, 0.086, 0.203, 9, coat)
    m.rail(0, top + 0.05, z, 0, 0.047, -0.04 * dir, 0.35, 0.73, steel, 0.23, 0.48)
    m.box(0, top - 0.056, z - 0.243 * dir, 0.26, 0.031, 0.162, seam, 1, 0, true)
    for (const u of [-0.091, 0, 0.091])
      m.box(u, top - 0.098, z + 0.078 * dir, 0.009, 0.009, 0.485, alloy, 1, 0, true)
    if (tall) m.bar(0, y - 0.54, 0, 0.54 + rise * 0.6, reach * 0.6, 0.057, 0.051, coat)
  }
  arm(height, length, paired ? 0 : tall ? 0.75 : 0.29)
  if (paired) arm(kind === 'duero' ? 3 : 4.33, -0.81, 0)
  return m
}
