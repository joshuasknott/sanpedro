import { azotea } from '../estates/azotea.ts'
import { albercaHip } from './alberca.ts'
import { calle4cDetails, calle4cRoofs, isCalle4C } from './calle4c.ts'
import { calle10Setback, isCalle10 } from './calle10.ts'
import type { Tiles } from './material.ts'
import { ShapeUtils, Vector2 } from 'three'
import { inside } from '../math.ts'
import type { Batch, V } from '../world/batch.ts'
import { roofDetails } from './neighbours.ts'
import { hip } from './hip.ts'
import type { Hip } from './hip.ts'
import { at, roofPitch, overhang, walls } from './plan.ts'
import type { Side, Villa } from './plan.ts'

function deck(batch: Batch, p: number[], y: number, color: number) {
  const path: Vector2[] = []
  for (let i = 0; i < p.length; i += 2) path.push(new Vector2(p[i], p[i + 1]))
  const index = path.map((q) => batch.vertex([q.x, y, q.y], color))
  for (const [a, b, c] of ShapeUtils.triangulateShape(path, [])) {
    // Decimetre floor plates may retain a vertex exactly on a common edge.
    const u = path[a],
      v = path[b],
      w = path[c]
    if (Math.abs((v.x - u.x) * (w.y - u.y) - (v.y - u.y) * (w.x - u.x)) > 1e-7)
      batch.triangle(index[c], index[b], index[a])
  }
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

// A hip can end in a sub-millimetre wedge. At map-scale coordinates
// rounding can flatten or even reverse it despite three distinct vertices.
function upward(a: V, b: V, c: V) {
  const x = Math.fround(a[0]),
    z = Math.fround(a[2])
  return (Math.fround(b[2]) - z) * (Math.fround(c[0]) - x) > (Math.fround(b[0]) - x) * (Math.fround(c[2]) - z)
}

function onEave(p: V, rim: Side[]) {
  return rim.some((r) => {
    const dx = p[0] - r.x,
      dz = p[2] - r.z
    const along = dx * r.ux + dz * r.uz
    return along >= -0.001 && along <= r.w + 0.001 && Math.abs(dx * r.uz - dz * r.ux) < 0.05
  })
}

// Close just the underside where the next floor projects a few cm
// beyond the wall below. Leave the roof skeleton and exposed eaves alone.
function soffits(v: Villa, sides: Side[], rim: Side[], solid: Batch, y: number) {
  const level = Math.round((y - v.base) / v.floor)
  for (const upper of v.tiers ?? []) {
    if (upper.start !== level) continue
    for (const u of upper.sides) {
      for (const s of sides) {
        const dot = u.ux * s.ux + u.uz * s.uz
        if (dot < 0.99) continue
        // Project both finite sides onto the upper wall's tangent.
        const x = s.x - u.x,
          z = s.z - u.z
        const origin = x * u.ux + z * u.uz
        let a = Math.max(0, -origin / dot),
          b = Math.min(s.w, (u.w - origin) / dot)
        if (b - a < 0.15) continue
        const gap = x * u.uz - z * u.ux
        const slope = s.ux * u.uz - s.uz * u.ux
        const left = gap + slope * a,
          right = gap + slope * b
        if (Math.max(left, right) < 0.001 || Math.max(Math.abs(left), Math.abs(right)) > 0.1) continue
        // A corner can cross the wall plane. End at the intersection,
        // rather than folding a quad or drawing over a genuine eave.
        if (left < 0) a = -gap / slope
        if (right < 0) b = -gap / slope
        const mid = at(s, (a + b) / 2, y, 0)
        if (onEave(mid, rim)) continue
        const lowerA = solid.vertex(at(s, a, y, 0), v.lime)
        const upperB = solid.vertex(at(u, origin + dot * b, y, 0), v.lime)
        if (right > 0.0001) solid.triangle(lowerA, solid.vertex(at(s, b, y, 0), v.lime), upperB)
        if (left > 0.0001) solid.triangle(lowerA, upperB, solid.vertex(at(u, origin + dot * a, y, 0), v.lime))
      }
    }
  }
}

function tiled(v: Villa, sides: Side[], shape: Hip, solid: Batch, tiles: Tiles, top = v.top, rim?: Side[]) {
  const fitted = v.neighbour === 'cream' && !rim && !v.annex
  const { clay, seed } = v
  // Shallow cross-wings tuck below the first-floor stone sills.
  const pitch = rim ? 0.215 : roofPitch(v)
  const surface = (p: V): V => [p[0], top + p[1] * pitch, p[2]]
  const value = 3.85 + (seed % 5) * 0.23
  const vertex = (p: V, ux: number, uz: number) =>
    tiles.vertex(surface(p), clay, (p[0] * ux + p[2] * uz) * 0.32, p[1] * 0.235, value)
  for (const { a, b, c, d, ux, uz } of shape.faces) {
    if (d[1] - a[1] <= 1e-5) continue
    const start = upward(a, b, c)
    const end = upward(a, c, d)
    if (!start && !end) continue
    const i = vertex(a, ux, uz),
      k = vertex(c, ux, uz)
    if (start) tiles.triangle(i, vertex(b, ux, uz), k)
    if (end) tiles.triangle(i, k, vertex(d, ux, uz))
    // The fitted roof supplies every cap, including its oblique hips.
    if (fitted) continue
    // Raised hip tiles, only along convex seams and never in the valleys.
    if ((d[0] - a[0]) * ux + (d[2] - a[2]) * uz > 1.45) {
      // A cap is wider than the ridge it covers. Start it inside the roof
      // where a storey continues through the lower eaves.
      const from = surface(a)
      const to = surface(d)
      if (rim && a[1] < 0.1 && !onEave(a, rim)) {
        const inset = 0.23 / Math.hypot(d[0] - a[0], d[2] - a[2])
        for (let i = 0; i < 3; i++) from[i] += (to[i] - from[i]) * inset
      }
      joint(solid, from, to, clay)
    }
  }
  for (const [a, b] of shape.ridges) joint(solid, surface(a), surface(b), fitted ? v.stone : clay)
  for (const cap of shape.decks)
    deck(
      solid,
      cap.flatMap((q) => [q[0], q[2]]),
      surface(cap[0])[1],
      0xb69a82,
    )
  if (rim) soffits(v, sides, rim, solid, top)
  const width = overhang(v)
  const outer = offsets(sides, width, -width)
  // A lower eave terminates against the taller wing. Keep the mitres at
  // exposed corners and square off the cut end where it meets the wall.
  const eaves = rim ?? sides
  for (let i = 0; i < eaves.length; i++) {
    const s = eaves[i]
    const n = (i + 1) % sides.length
    let a = outer[i],
      b = outer[n]
    let c: V = [sides[n].x, 0, sides[n].z],
      d: V = [s.x, 0, s.z]
    if (rim) {
      // The exposed edges are on the five-centimetre grid. Snap both edges of
      // the overhang to the original polygon to avoid slivers of sky.
      const end = (u: number): [V, V] => {
        const [x, , z] = at(s, u, 0, 0)
        const j = sides.findIndex((q) => Math.hypot(q.x - x, q.z - z) < 0.1)
        if (j >= 0) return [outer[j], [sides[j].x, 0, sides[j].z]]
        return [at(s, u, -width, width), at(s, u, 0, -0.055)]
      }
      ;[a, d] = end(0)
      ;[b, c] = end(s.w)
    }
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
    solid.quad(
      raised(l, bottom),
      raised(r, bottom),
      r,
      l,
      v.fork ? v.lime : !v.neighbour && seed % 3 ? clay : v.timber,
      1,
      1,
      0,
      0,
      0.41,
      0.75,
    )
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
  if (v.fork) return
  if (!rim && isCalle4C(v)) return calle4cDetails(v, solid)
  if (v.neighbour) {
    roofDetails(v, solid, sides, top, pitch, !!rim)
    return
  }
  if (!rim && !v.annex && shape.peak[1] > 1.12 && seed % 6 !== 0) {
    const [x, y, z] = surface(shape.peak),
      s = sides[0]
    const h = 0.72 + 0.12 * (seed % 5)
    solid.box(x, y + h / 2 - 0.35, z, 0.79, h + 0.7, 0.66, v.lime, s.ux, s.uz)
    solid.box(x, y + h, z, 0.9, 0.1, 0.78, v.stone, s.ux, s.uz)
    solid.box(x, y + h + 0.14, z, 0.64, 0.21, 0.54, 0x453931, s.ux, s.uz)
    solid.box(x, y + h + 0.29, z, 0.96, 0.13, 0.82, 0xa85e40, s.ux, s.uz, true)
  }
}

function flat(v: Villa, p: number[], sides: Side[], solid: Batch, y = v.top) {
  const h = 0.31 + (v.seed % 5) * 0.05
  deck(solid, p, y, v.modern ? 0xd9d5cb : 0xc3a583)
  const inner = offsets(sides, 0, y),
    outer = offsets(sides, v.fork ? 0.055 : v.modern ? 0.29 : 0.19, y)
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
  if (azotea(v, p, solid, y)) return
  if (v.fork === 'oculus') {
    // The low circular roof light sits on the western end of the upper plate.
    const [x, , z] = at(sides[8], 3, 0, -2.85)
    solid.cylinder(x, y, z, 2.19, 2.19, 0.52, 24, v.lime, false)
    solid.cylinder(x, y + 0.52, z, 2.19, 2.05, 0.06, 24, 0xf6f3ea, false)
    solid.cylinder(x, y + 0.58, z, 2.05, 1.95, 0.14, 24, 0xbccacb)
    return
  }
  if (isCalle10(p)) return deck(solid, calle10Setback(v, solid), y + v.floor, 0xbcbab3)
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

// Terrace caps only run along the portions of the lower perimeter left
// uncovered by the next storey. A continuous slab seals the whole joint.
function surveyedTerrace(v: Villa, solid: Batch, p: number[], exposed: Side[], y: number) {
  deck(solid, p, y, v.modern ? 0xd9cbb9 : 0xb9866b)
  const cap = v.modern ? 0xeee9dc : v.clay
  for (const s of exposed) {
    const lip = v.modern ? 0.23 : 0.13
    const a = at(s, -0.055, y - 0.13, lip),
      b = at(s, s.w + 0.055, y - 0.13, lip)
    const c = at(s, s.w + 0.055, y + 0.06, -0.17),
      d = at(s, -0.055, y + 0.06, -0.17)
    solid.quad(a, b, raised(b, 0.19), raised(a, 0.19), v.lime, 1, 1, 0, 0, 0.67, 1)
    solid.quad(raised(a, 0.19), raised(b, 0.19), c, d, cap)
    if (v.fork === 'oculus') {
      const [x, , z] = at(s, s.w / 2, y, 0)
      solid.box(x, y + 0.19, z, s.w + 0.06, 0.26, 0.15, v.lime, s.ux, s.uz)
      continue
    }
    if (s.w < 1.1) continue
    // Split the longer whitewashed balustrades with stone-capped pilasters.
    const half = s.w * 0.5
    const [x, , z] = at(s, half, y, -0.066)
    const high = v.modern ? 0.69 : 0.85
    solid.box(x, y + high * 0.5, z, s.w + 0.08, high, 0.17, v.lime, s.ux, s.uz)
    solid.box(x, y + high + 0.031, z, s.w + 0.13, 0.075, 0.23, cap, s.ux, s.uz)
    if (!v.modern && s.w > 4.1) {
      const n = Math.ceil(s.w / 4.3)
      for (let j = 1; j < n; j++) {
        const [px, , pz] = at(s, (j * s.w) / n, y, -0.07)
        solid.box(px, y + 0.46, pz, 0.31, 0.92, 0.29, v.lime, s.ux, s.uz)
        solid.box(px, y + 0.96, pz, 0.37, 0.08, 0.35, cap, s.ux, s.uz)
      }
    }
  }
}

// The squared ends rise above the old tile. Split only the roof at the
// return of the projecting room, leaving its walls and collision untouched.
function splitWing(v: Villa, solid: Batch, tiles: Tiles, y: number, rim?: Side[]) {
  const small = v.fork === 'ironwork'
  const s = v.sides[small ? 8 : 7]
  const [x, , z] = at(s, small ? 2.65 : 2.15, 0, 0)
  const from = small ? 12 : 6,
    end = s.id + 2
  const cap = [...v.p.slice(from, end), x, z]
  const rear = [...v.p.slice(0, from + 2), x, z, ...v.p.slice(end)]
  const form = hip(rear, 4.15)
  if (!form) return false
  const sides = walls(rear, 4)
  // Retain the break at the inset upstairs room. Do not run a second
  // fascia through the side of the flat wing.
  const eaves = rim ? [...rim.filter((q) => q.id < 24 || q.id > 32), sides[7]] : sides.filter((q) => q.id !== from)
  tiled(v, sides, form, solid, tiles, y, eaves)
  const h = y + (small ? 0.47 : 0.82)
  deck(solid, cap, h, 0xd8d0be)
  const edges = walls(cap, 4)
  const top = offsets(edges, 0.058, h + 0.075)
  for (const [i, side] of edges.entries()) {
    const j = (i + 1) % edges.length
    const a = at(side, 0, y, 0),
      b = at(side, side.w, y, 0)
    const c = at(side, side.w, h, 0),
      d = at(side, 0, h, 0)
    solid.quad(a, b, c, d, v.lime)
    solid.quad(d, c, raised(top[j], -0.075), raised(top[i], -0.075), v.stone)
    const coping = small ? v.stone : v.lime
    solid.quad(raised(top[i], -0.075), raised(top[j], -0.075), top[j], top[i], coping)
    solid.quad(top[i], top[j], raised(c, 0.075), raised(d, 0.075), coping)
    solid.quad(c, d, raised(d, 0.075), raised(c, 0.075), coping)
  }
  return true
}

export function roof(v: Villa, solid: Batch, tiles: Tiles) {
  if (v.tiers) {
    const calle4c = isCalle4C(v)
    for (const t of calle4c ? calle4cRoofs(v.tiers) : v.tiers) {
      const y = v.base + (t.start + t.count) * v.floor
      if (t.rim) {
        if (v.fork === 'ironwork' && splitWing(v, solid, tiles, y, t.rim)) continue
        const wing = (t.tiled || v.neighbour || v.fork === 'ceramic') && hip(t.p, 3.85)
        if (wing) tiled(v, t.sides, wing, solid, tiles, y, t.rim)
        else surveyedTerrace(v, solid, t.p, t.rim, y)
      } else {
        const form =
          v.neighbour === 'cream' && !v.annex
            ? albercaHip(t.sides)
            : !v.modern && hip(t.p, calle4c ? 6.1 : 4.8 + (v.seed % 9) * 0.24)
        if (form) tiled(v, t.sides, form, solid, tiles, y)
        else flat(v, t.p, t.sides, solid, y)
      }
    }
    return
  }
  if (v.fork === 'plinth' && splitWing(v, solid, tiles, v.top)) return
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
