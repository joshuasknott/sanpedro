import type { finish, Work } from '../estates/finishes.ts'
import type { Solid } from '../heritage/site.ts'
import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'

// IGN PNOA MA, July 2025 (scne.es, CC BY 4.0). Rectifying the
// western alley gives ~55 x 119 pixels of blue at 20 cm/px. Use
// doubles dimensions for the paint, including the two singles alleys.
// Positive u runs across the net, d towards the villa.
const cos = Math.cos(0.045),
  sin = Math.sin(0.045)
const half = 9.14,
  end = 18.27
const site = (u: number, d: number) => [-1004.4 + u * cos + d * sin, 1495.32 - u * sin + d * cos]
export const pistaRing = [...site(-half, -end), ...site(half, -end), ...site(half, end), ...site(-half, end)]

// Use the same polygon on reload, including a structured clone of the
// live map. Partial maps without the estate must not acquire a pitch.
export function withPista(pitches: number[][], buildings: number[][]) {
  if (!buildings.some((b) => b[2] === -1039.85 && b[3] === 1545.8)) return pitches
  const i = pitches.findIndex((p) => p[0] === pistaRing[0] && p[1] === pistaRing[1])
  if (i < 0) return [...pitches, pistaRing]
  if (pitches[i] === pistaRing) return pitches
  const copy = pitches.slice()
  copy[i] = pistaRing
  return copy
}

export function onPista(x: number, z: number) {
  const dx = x + 1004.4,
    dz = z - 1495.32
  return Math.abs(dx * cos - dz * sin) <= half && Math.abs(dx * sin + dz * cos) <= end
}

const chalk = 0xf3f2df,
  green = 0x335349,
  iron = 0x233e39
type Point = (u: number, d: number, h?: number) => V

// Make paint and resin neighbours in the same surface. No overlay,
// including at the centre marks, service tees and baseline corners.
function surface(m: Work, point: Point, lime: number) {
  const widths = [-half, -5.485, -5.425, -4.115, -4.055, -0.025, 0.025, 4.055, 4.115, 5.425, 5.485, half]
  const depths = [0, 3.19, 6.34, 6.4, 9.1, 11.68, 11.79, 11.885, 15.1, end]
  const rows = [
    ...depths
      .slice(1)
      .reverse()
      .map((d) => -d),
    ...depths,
  ]
  // Crop the clean middle of the render swatch. A full repeat on
  // each narrow strip used to project a line of wall stains across
  // centre court and stretch streaks all along the baselines.
  const wash = (u: number) => 42 + Math.abs(Math.abs(u) - 5.485) * 12.6
  let last = widths.map((u) => point(u, -end))
  for (let i = 1; i < rows.length; i++) {
    const next = widths.map((u) => point(u, rows[i]))
    const d = Math.abs((rows[i] + rows[i - 1]) / 2)
    for (let j = 1; j < widths.length; j++) {
      const u = Math.abs((widths[j] + widths[j - 1]) / 2)
      const outside = u > 5.485 || d > 11.885
      const painted =
        u > 5.425 ||
        d > 11.79 ||
        (u > 4.055 && u < 4.115) ||
        (u < 4.055 && d > 6.34 && d < 6.4) ||
        (u < 0.025 && (d < 6.34 || d > 11.68))
      const a = last[j - 1],
        b = next[j - 1],
        c = next[j],
        e = last[j]
      if (!outside && painted) m.quad(a, b, c, e, chalk)
      else {
        const start = wash(widths[j - 1])
        m.course(
          a,
          b,
          c,
          e,
          outside ? 0x82965e : 0x568ab0,
          lime,
          (rows[i] - rows[i - 1]) / 11.6,
          rows[i - 1] / 11.6,
          start,
          wash(widths[j]) - start,
        )
      }
    }
    last = next
  }
}

function barrier(solids: Solid[], u: number, d: number, a: number, b: number, includeEnd = false) {
  const steps = Math.ceil(Math.hypot(a - u, b - d) / 0.36)
  for (let i = 0; i < steps + (includeEnd ? 1 : 0); i++) {
    const [x, z] = site(u + ((a - u) * i) / steps, d + ((b - d) * i) / steps)
    solids.push({ x, z, r: 0.215 })
  }
}

function net(body: Work, trim: Work, wire: Work, point: Point, solids: Solid[], mesh: number) {
  const span = 6.4
  const top = (u: number, h = 0) => point(u, 0, 0.914 + 0.156 * (u / span) ** 2 + h)
  const dark = 0x273436
  for (let i = 0; i < 16; i++) {
    const u = (i - 8) * 0.8,
      a = (i - 7) * 0.8
    wire.course(
      point(u, 0, 0.034),
      point(a, 0, 0.034),
      top(a, -0.058),
      top(u, -0.058),
      dark,
      mesh,
      0.375,
      i * 0.375,
      14,
      100,
    )
    body.quad(top(u, -0.058), top(a, -0.058), top(a), top(u), chalk)
    trim.quad(point(u, 0, 0.019), point(a, 0, 0.019), point(a, 0, 0.034), point(u, 0, 0.034), dark)
  }
  for (const side of [-1, 1]) {
    const [x, y, z] = point(side * span, 0)
    body.cylinder(x, y - 0.015, z, 0.058, 0.058, 1.123, 8, green)
    trim.cylinder(x, y, z, 0.102, 0.102, 0.062, 8, iron)
    trim.cylinder(x, y + 1.106, z, 0.066, 0.033, 0.043, 8, 0x708074)
    const strap = (u: number, h: number) => point(u, 0.011 * side, h)
    trim.quad(strap(-0.027, 0), strap(0.027, 0), strap(0.027, 0.917), strap(-0.027, 0.917), chalk)
  }
  // Tensioner on the far side of the eastern post.
  for (const [u, h, w, t, k] of [
    [6.474, 0.77, 0.075, 0.11, 0.14],
    [6.521, 0.722, 0.031, 0.047, 0.174],
    [6.577, 0.65, 0.102, 0.041, 0.038],
  ]) {
    const [x, y, z] = point(u, 0, h)
    trim.box(x, y, z, w, k, t, 0x84897d, cos, -sin, true)
  }
  barrier(solids, -span, 0, span, 0, true)
}

// The long sides and end stops are visible, the east entry is under
// tree cover. Leave an opening here with a full-height clear approach.
function surround(body: Work, trim: Work, wire: Work, point: Point, solids: Solid[], mesh: number) {
  function post(u: number, d: number) {
    const [x, y, z] = point(u, d)
    body.box(x, y + 1.49, z, 0.088, 3.23, 0.088, green, cos, -sin)
    trim.box(x, y + 3.115, z, 0.103, 0.036, 0.103, iron, cos, -sin, true)
  }
  function row(u: number, d: number, a: number, b: number, n: number, last = false) {
    const du = (a - u) / n,
      dd = (b - d) / n,
      length = Math.hypot(du, dd)
    const p = (i: number, h: number, s = 0) =>
      point(u + i * du - (s * dd) / length, d + i * dd + (s * du) / length, h)
    for (let i = 0; i < n; i++) {
      const j = i + 1
      post(u + i * du, d + i * dd)
      // Keep the wire diamonds at the same scale on the end and side panels.
      for (const h of [0.11, 1.57])
        wire.face(p(i, h), p(j, h), p(j, h + 1.46), p(i, h + 1.46), green, mesh, length / 3.18)
      body.quad(p(i, 3.03), p(j, 3.03), p(j, 3.088), p(i, 3.088), green)
      body.quad(p(i, -0.18), p(j, -0.18), p(j, 0.11), p(i, 0.11), 0xa9a893)
      trim.quad(p(i, 3.088, -0.031), p(j, 3.088, -0.031), p(j, 3.088, 0.031), p(i, 3.088, 0.031), 0x506c5b)
      trim.quad(p(i, 0, 0.064), p(j, 0, 0.064), p(j, 0.11, 0.064), p(i, 0.11, 0.064), 0xbebca6)
      trim.quad(p(i, 0.11, -0.064), p(j, 0.11, -0.064), p(j, 0.11, 0.064), p(i, 0.11, 0.064), 0xd8d3ba)
      // The perimeter runs clockwise. Brace the first and last bays on the outside.
      if (!i || j === n) {
        const k = i ? j : i,
          l = i ? i : j
        trim.quad(p(k, 2.42, -0.041), p(l, 0.18, -0.041), p(l, 0.25, -0.041), p(k, 2.49, -0.041), green)
      }
    }
    if (last) post(a, b)
    barrier(solids, u, d, a, b, last)
  }
  row(-half, -end, half, -end, 6)
  row(half, -end, half, -1.1, 6, true)
  row(half, 1.1, half, end, 6)
  row(half, end, -half, end, 6)
  row(-half, end, -half, -end, 12)
  // Closer stiles and overhead lintel frame the opening without a bottom rail.
  for (const side of [-1, 1]) {
    const [x, y, z] = point(half, 1.1 * side)
    trim.box(x, y + 1.04, z, 0.122, 0.088, 0.124, 0x839284, cos, -sin, true)
  }
  body.quad(
    point(half, -1.1, 2.96),
    point(half, 1.1, 2.96),
    point(half, 1.1, 3.088),
    point(half, -1.1, 3.088),
    green,
  )
  body.quad(point(half, -1.1, -0.16), point(half, 1.1, -0.16), point(half, 1.1), point(half, -1.1), 0xbcbba4)
}

// Scalloped row of closely clipped evergreens outside the west fence.
function border(body: Work, trim: Work, point: Point, solids: Solid[]) {
  for (let i = 0; i < 16; i++) {
    const u = -10.06 + 0.047 * Math.sin(i * 5),
      d = -16.91 + 2.25 * i
    const h = 2.19 + 0.19 * Math.sin(1.7 * i)
    const r = 0.794 + 0.046 * Math.cos(i * 3.68)
    const leaf = i % 2 ? 0x536d39 : 0x456235
    for (const offset of [-0.32, 0.32]) {
      const [x, z] = site(u, d + offset)
      solids.push({ x, z, r: r * 0.88 })
    }
    const tip = body.privet(point(u, d, h), leaf, 0.5, 120, 1.3)
    const arc = (j: number, scale: number, y: number, row: number, light: number) => {
      const angle = (j * Math.PI) / 3 + 0.13 * Math.sin(i * 3)
      return body.privet(
        point(u + r * scale * Math.sin(angle), d + scale * 1.035 * Math.cos(angle), y),
        leaf,
        j * 0.28,
        row,
        light,
      )
    }
    let bottom = arc(0, 1, -0.24, 6, 0.48),
      shoulder = arc(0, 0.94, h - 0.39, 97, 1)
    for (let j = 1; j <= 6; j++) {
      const a = arc(j, 1, -0.24, 6, 0.48),
        b = arc(j, 0.94, h - 0.39, 97, 1)
      body.triangle(bottom, a, b)
      body.triangle(bottom, b, shoulder)
      body.triangle(shoulder, b, tip)
      bottom = a
      shoulder = b
    }
    for (const dir of [-1, 1]) {
      const tuft = (v: number, t: number) => point(u + v, d + dir * v, h + t)
      trim.spray(tuft(-0.46, -0.44), tuft(0.46, -0.44), tuft(0.54, 0.098), tuft(-0.54, 0.098), leaf, i % 2)
    }
  }
}

// Pass in the existing estate atlas to keep the exclusion outline usable
// in tree and ground-cover code without loading the renderer.
export function pista(streets: Streets, body: Work, trim: Work, wire: Work, solids: Solid[], atlas: typeof finish) {
  const point: Point = (u, d, h = 0) => {
    const [x, z] = site(u, d)
    return [x, streets.surface(x, z) + 0.042 + h, z]
  }
  surface(body, point, atlas.lime)
  surround(body, trim, wire, point, solids, atlas.mesh)
  net(body, trim, wire, point, solids, atlas.mesh)
  border(body, trim, point, solids)
}
