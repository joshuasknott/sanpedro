import type { Tiles } from './material.ts'
import { ShapeUtils, Vector2 } from 'three'
import { inside } from '../math.ts'
import type { Batch, V } from '../world/batch.ts'
import { hip } from './hip.ts'
import type { Hip } from './hip.ts'
import { at } from './plan.ts'
import type { Side, Villa } from './plan.ts'

function deck(batch: Batch, p: number[], y: number, color: number) {
  const path: Vector2[] = []
  for (let i = 0; i < p.length; i += 2) path.push(new Vector2(p[i], p[i + 1]))
  const index = path.map((q) => batch.vertex([q.x, y, q.y], color))
  for (const [a, b, c] of ShapeUtils.triangulateShape(path, [])) batch.triangle(index[c], index[b], index[a])
}

function raised(v: V, height: number): V {
  return [v[0], v[1] + height, v[2]]
}

// Intersect adjacent eave offsets. Short steps and acute corners get a
// shorter return so that roof overhangs cannot shoot out over the road.
function offsets(sides: Side[], width: number, y: number, sign = 1) {
  return sides.map((s, i): V => {
    const prev = sides[(i + sides.length - 1) % sides.length]
    const x = -prev.uz - s.uz,
      z = prev.ux + s.ux
    const k = Math.min(
      width / Math.max(0.2, 1 + s.ux * prev.ux + s.uz * prev.uz),
      Math.min(width * 1.8, prev.w * 0.56, s.w * 0.56) / Math.max(0.01, Math.hypot(x, z)),
    )
    return [s.x + x * k * sign, y, s.z + z * k * sign]
  })
}

function joint(batch: Batch, a: V, b: V, color: number) {
  const dx = b[0] - a[0],
    dz = b[2] - a[2],
    len = Math.hypot(dx, dz)
  if (len < 1.25) return
  const x = (dz / len) * 0.105,
    z = (-dx / len) * 0.105
  const offset = (p: V, t: number): V => [p[0] + x * t, p[1] + (t ? -0.025 : 0.067), p[2] + z * t]
  batch.quad(offset(a, 0), offset(b, 0), offset(b, 1), offset(a, 1), color, 1, 1, 0, 0, 0.64, 0.39)
  batch.quad(offset(a, -1), offset(b, -1), offset(b, 0), offset(a, 0), color, 1, 1, 0, 0, 0.39, 0.64)
}

function tiled(v: Villa, sides: Side[], shape: Hip, solid: Batch, tiles: Tiles) {
  const { top, clay, seed } = v
  const pitch = 0.32 + (seed % 8) * 0.012
  const surface = (p: V): V => [p[0], top + p[1] * pitch, p[2]]
  const value = 3.85 + (seed % 5) * 0.23
  const vertex = (p: V, ux: number, uz: number) =>
    tiles.vertex(surface(p), clay, (p[0] * ux + p[2] * uz) * 0.32, p[1] * 0.235, value)
  for (const { a, b, c, d, ux, uz } of shape.faces) {
    const rise = d[1] - a[1]
    const start = (Math.abs(a[0] - b[0]) + Math.abs(a[2] - b[2])) * rise > 1e-6
    const end = (Math.abs(c[0] - d[0]) + Math.abs(c[2] - d[2])) * rise > 1e-6
    if (!start && !end) continue
    const i = vertex(a, ux, uz),
      k = vertex(c, ux, uz)
    if (start) tiles.triangle(i, vertex(b, ux, uz), k)
    if (end) tiles.triangle(i, k, vertex(d, ux, uz))
    // Raised hip tiles, only along convex seams and never in the valleys.
    if ((d[0] - a[0]) * ux + (d[2] - a[2]) * uz > 1.45) joint(solid, surface(a), surface(d), clay)
  }
  for (const [a, b] of shape.ridges) joint(solid, surface(a), surface(b), clay)
  for (const cap of shape.decks)
    deck(
      solid,
      cap.flatMap((q) => [q[0], q[2]]),
      surface(cap[0])[1],
      0xb69a82,
    )
  const width = v.annex ? 0.26 : 0.37 + (seed % 4) * 0.036
  const outer = offsets(sides, width, -width)
  for (let i = 0; i < sides.length; i++) {
    const s = sides[i],
      n = (i + 1) % sides.length
    const a = outer[i],
      b = outer[n],
      c: V = [sides[n].x, 0, sides[n].z],
      d: V = [s.x, 0, s.z]
    const left = vertex(a, s.ux, s.uz),
      right = vertex(b, s.ux, s.uz)
    const end = vertex(c, s.ux, s.uz),
      start = vertex(d, s.ux, s.uz)
    if ((b[2] - a[2]) * (c[0] - a[0]) < (b[0] - a[0]) * (c[2] - a[2])) {
      tiles.triangle(left, right, start)
      tiles.triangle(right, end, start)
    } else {
      tiles.triangle(left, right, end)
      tiles.triangle(left, end, start)
    }
    const l = surface(a),
      r = surface(b),
      bottom = -0.17
    solid.quad(raised(l, bottom), raised(r, bottom), r, l, v.seed % 3 ? clay : v.timber, 1, 1, 0, 0, 0.41, 0.75)
    solid.quad(
      raised(r, bottom),
      raised(l, bottom),
      raised(surface(d), bottom - width * pitch),
      raised(surface(c), bottom - width * pitch),
      v.seed % 3 ? v.stone : v.timber,
      1,
      1,
      0,
      0,
      0.8,
      0.48,
    )
  }
  if (!v.annex && shape.peak[1] > 1.12 && seed % 6 !== 0) {
    const [x, y, z] = surface(shape.peak),
      s = sides[0]
    const h = 0.72 + 0.12 * (seed % 5)
    solid.box(x, y + h / 2 - 0.35, z, 0.79, h + 0.7, 0.66, v.lime, s.ux, s.uz)
    solid.box(x, y + h, z, 0.9, 0.1, 0.78, v.stone, s.ux, s.uz)
    solid.box(x, y + h + 0.14, z, 0.64, 0.21, 0.54, 0x453931, s.ux, s.uz)
    solid.box(x, y + h + 0.29, z, 0.96, 0.13, 0.82, 0xa85e40, s.ux, s.uz, true)
  }
}

function flat(v: Villa, p: number[], sides: Side[], solid: Batch) {
  const y = v.top,
    h = 0.31 + (v.seed % 5) * 0.05
  deck(solid, p, y, v.modern ? 0xd9d5cb : 0xc3a583)
  const inner = offsets(sides, 0, y),
    outer = offsets(sides, v.modern ? 0.29 : 0.19, y)
  for (let i = 0; i < sides.length; i++) {
    const n = (i + 1) % sides.length
    const a = inner[i],
      b = inner[n],
      l = outer[i],
      r = outer[n]
    solid.quad(raised(l, -0.18), raised(r, -0.18), raised(r, h), raised(l, h), v.lime)
    solid.quad(raised(l, h), raised(r, h), raised(b, h), raised(a, h), 0xfffdf6)
    solid.quad(b, a, raised(a, h), raised(b, h), v.stone, 1, 1, 0, 0, 0.51, 0.91)
    solid.quad(raised(r, -0.18), raised(l, -0.18), raised(a, -0.18), raised(b, -0.18), v.stone)
  }
  if (!v.annex && (v.seed % 3 || v.area > 360)) {
    const s = sides.reduce((a, b) => (a.w > b.w ? a : b))
    const [x, , z] = at(s, s.w * 0.5, y, -3.8)
    if (
      s.w > 6 &&
      [-1.7, 1.7].every((u) =>
        [-1.2, 1.2].every((d) => inside(x + s.ux * u - s.uz * d, z + s.uz * u + s.ux * d, p)),
      )
    ) {
      solid.box(x, y + 0.17, z, 3.4, 0.34, 2.4, v.lime, s.ux, s.uz)
      solid.box(x, y + 0.36, z, 3.08, 0.08, 2.1, 0x52666f, s.ux, s.uz)
      solid.box(x, y + 0.42, z, 0.09, 0.05, 2.25, 0xc4c4bd, s.ux, s.uz)
    }
  }
}

export function roof(v: Villa, solid: Batch, tiles: Tiles) {
  const { p, sides } = v.upper ?? v
  const form = !v.modern && hip(p, 4.8 + (v.seed % 9) * 0.24)
  if (form) tiled(v, sides, form, solid, tiles)
  else flat(v, p, sides, solid)
  if (!v.upper) return

  // The stepped storey has a walkable sun terrace. Leave the wall shared
  // with the upper volume open and fit the other edges with solid parapets.
  const { terrace, rim, cut } = v.upper,
    y = v.base + v.floor
  deck(solid, terrace, y, v.modern ? 0xdbcdbb : 0xbb8061)
  const inner = offsets(rim, 0.17, y, -1)
  const outer = offsets(rim, 0, y)
  for (let i = 0; i < rim.length; i++) {
    if (i === cut) continue
    const j = (i + 1) % rim.length
    const a = outer[i],
      b = outer[j],
      l = inner[i],
      r = inner[j]
    solid.quad(a, b, raised(b, 0.92), raised(a, 0.92), v.lime)
    solid.quad(r, l, raised(l, 0.92), raised(r, 0.92), v.lime, 1, 1, 0, 0, 0.69, 0.91)
    solid.quad(raised(a, 0.92), raised(b, 0.92), raised(r, 0.92), raised(l, 0.92), v.modern ? 0xeae8dd : 0xbc8363)
  }
}
