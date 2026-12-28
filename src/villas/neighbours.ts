import { albercaVents, albercaWall } from './alberca.ts'
import type { Batch } from '../world/batch.ts'
import { at, roofPitch, overhang } from './plan.ts'
import type { Side, Villa } from './plan.ts'

// All offsets are in the local frame of a surveyed wall, including the
// uphill run of the roof above it. The stacks have actual open throats.
function stack(v: Villa, b: Batch, s: Side, u: number, top: number, height: number, run: number) {
  const [x, , z] = at(s, u, top, -run)
  const box = (y: number, w: number, h: number, color: number) =>
    b.box(x, top + y, z, w, h, w, color, s.ux, s.uz, true)
  const white = v.neighbour === 'court'
  const cap = white ? v.lime : v.clay
  box(height / 2, 0.64, height, v.lime)
  box(height - 0.045, 0.74, 0.095, v.stone)
  const posts = white ? [-0.26, 0, 0.26] : [-0.25, 0.25]
  for (const a of posts)
    for (const d of posts) {
      if (!a && !d) continue
      const [px, , pz] = at(s, u + a, 0, d - run)
      b.box(px, top + height + 0.145, pz, 0.13, 0.29, 0.13, v.lime, s.ux, s.uz)
    }
  box(height + 0.33, 0.8, 0.1, cap)
  if (white) return
  const corner = (a: number, d: number) => at(s, u + a, top + height + 0.38, d - run)
  const ridge = at(s, u, top + height + 0.63, -run)
  const points = [corner(-0.4, 0.4), corner(0.4, 0.4), corner(0.4, -0.4), corner(-0.4, -0.4)]
  for (const [i, a] of points.entries())
    b.triangle(b.vertex(a, cap), b.vertex(points[(i + 1) % 4], cap), b.vertex(ridge, cap))
}

function collectors(b: Batch, s: Side, top: number, pitch: number) {
  // Keep the framed modules parallel to the two long sunward planes.
  const point = (u: number, run: number, h: number) => at(s, u, top + pitch * run + h, -run)
  const array = (left: number, count: number, start: number) => {
    const right = left + count * 1.02
    const end = start + 1.72
    b.quad(
      point(left, start, 0.09),
      point(right, start, 0.09),
      point(right, end, 0.09),
      point(left, end, 0.09),
      0x989995,
    )
    b.quad(
      point(left, start, 0),
      point(right, start, 0),
      point(right, start, 0.09),
      point(left, start, 0.09),
      0x454341,
    )
    for (const x of [left, right])
      b.quad(point(x, start, 0), point(x, start, 0.09), point(x, end, 0.09), point(x, end, 0), 0x5b5654)
    for (let i = 0; i < count; i++) {
      const a = left + i * 1.02 + 0.024,
        c = a + 0.972
      for (const r of [start + 0.03, start + 0.87])
        b.quad(
          point(a, r, 0.104),
          point(c, r, 0.104),
          point(c, r + 0.817, 0.104),
          point(a, r + 0.817, 0.104),
          i % 3 === 0 ? 0x364552 : 0x283948,
        )
    }
  }
  if (s.id === 6) array(17.41, 3, 0.42)
  else if (s.id === 4) {
    array(0.48, 6, 0.31)
    array(0.48, 6, 2.1)
  } else array(2.52, 7, 0.65)
}

export function roofDetails(v: Villa, b: Batch, sides: Side[], top: number, pitch: number, lower: boolean) {
  if (v.annex) return
  for (const s of sides) {
    if (lower) {
      if (v.neighbour === 'court' && s.id === 10) stack(v, b, s, 8.8, top, 2.42, 2.3)
      if (v.neighbour === 'walnut' && s.id === 48) stack(v, b, s, 6.1, top, 1.85, 2.1)
      continue
    }
    switch (v.neighbour) {
      case 'cream':
        if (s.id === 6) {
          collectors(b, s, top, pitch)
          albercaVents(v, b, s, top)
        }
        break
      case 'apricot':
        if (s.id === 28) stack(v, b, s, 3.8, top, 1.91, 2.06)
        break
      case 'ochre':
        if (s.id === 50) stack(v, b, s, 2.4, top, 1.72, 1.72)
        break
      case 'court':
        if (s.id === 0) stack(v, b, s, 3.98, top, 1.88, 0.58)
        break
      case 'solar':
        if (s.id === 4 || s.id === 14) collectors(b, s, top, pitch)
        break
    }
  }
}

// Each string describes a single visible bay in order along the wall.
// Leave the generic entrance and its threshold on the original entry edge.
type Bay = 'arch' | 'window' | 'rail' | 'blind' | 'open' | 'grille' | 'shade'
function openings(v: Villa, s: Side, ground: boolean): Bay[] | undefined {
  if (ground) {
    if (s === v.entry) return
    if (v.neighbour === 'court') {
      if (s.id === 18) return ['blind', 'blind', 'open']
      if (s.id === 16) return ['blind', 'blind']
      if (s.id === 20) return ['grille', 'blind', 'grille']
    }
    if (v.neighbour === 'walnut' && s.id === 38) return ['grille']
    return
  }
  switch (v.neighbour) {
    case 'cream':
      if (s.id === 8) return ['window', 'arch']
      if (s.id === 22 || s.id === 14) return ['arch']
      break
    case 'apricot':
      if (s.id === 32) return ['window', 'window']
      break
    case 'walnut':
      if (s.id === 16) return ['window', 'window', 'rail']
      if (s.id === 20) return ['window', 'window']
      break
    case 'ochre':
      if (s.id === 38 || s.id === 50) return ['window', 'window']
      if (s.id === 34) return ['arch']
      break
    case 'court':
      if (s.id === 0) return ['window', 'rail', 'window']
      break
    case 'cypress':
      if (s.id === 24) return ['window', 'shade']
      break
    case 'ivy':
      if (s.id === 8) return ['shade', 'shade']
      break
  }
}

export function face(
  b: Batch,
  s: Side,
  u: number,
  y: number,
  d: number,
  w: number,
  h: number,
  color: number,
  light = 1,
  top = 1,
) {
  const l = u - w / 2,
    r = u + w / 2
  b.quad(at(s, l, y, d), at(s, r, y, d), at(s, r, y + h, d), at(s, l, y + h, d), color, 1, 1, 0, 0, light, top)
}

export function moulding(
  b: Batch,
  s: Side,
  u: number,
  y: number,
  d: number,
  w: number,
  h: number,
  depth: number,
  color: number,
) {
  const [x, , z] = at(s, u, y, d)
  b.box(x, y, z, w, h, depth, color, s.ux, s.uz, true)
}

function fanlight(v: Villa, b: Batch, s: Side, u: number, y: number, w: number) {
  const point = (i: number, edge: number, d: number) => {
    const a = (Math.PI * i) / 12
    return at(s, u + (w / 2 + edge) * Math.cos(a), y + (0.48 + edge) * Math.sin(a), d)
  }
  const center = b.vertex(at(s, u, y, 0.035), 0x798785)
  for (let i = 0; i < 12; i++) {
    b.triangle(center, b.vertex(point(i, 0, 0.035), 0x495859), b.vertex(point(i + 1, 0, 0.035), 0x495859))
    b.quad(point(i, 0.11, 0.144), point(i + 1, 0.11, 0.144), point(i + 1, 0, 0.144), point(i, 0, 0.144), v.stone)
    b.quad(
      point(i, 0, 0.144),
      point(i + 1, 0, 0.144),
      point(i + 1, 0, 0.034),
      point(i, 0, 0.034),
      v.stone,
      1,
      1,
      0,
      0,
      1,
      0.43,
    )
    b.quad(point(i, 0.11, 0), point(i + 1, 0.11, 0), point(i + 1, 0.11, 0.144), point(i, 0.11, 0.144), v.stone)
  }
}

function lattice(b: Batch, s: Side, u: number, y: number, w: number, h: number, balcony: boolean) {
  const iron = 0x323738
  const d = balcony ? 0.32 : 0.156
  const n = Math.ceil(w / 0.153)
  for (let i = 0; i <= n; i++)
    face(b, s, u - w / 2 + (w * i) / n, y, d, i === 0 || i === n ? 0.043 : 0.021, h, iron)
  for (const level of [y + 0.06, y + h - 0.035]) {
    face(b, s, u, level, d + 0.008, w + 0.04, 0.034, iron)
    for (const x of [u - w / 2, u + w / 2])
      b.quad(at(s, x, level, 0), at(s, x, level, d), at(s, x, level + 0.035, d), at(s, x, level + 0.035, 0), iron)
  }
  if (balcony) moulding(b, s, u, y + h + 0.028, d, w + 0.084, 0.042, 0.062, iron)
}

function shutters(v: Villa, b: Batch, s: Side, u: number, y: number, w: number, h: number, open: boolean) {
  // Run the blades across a whole closed set, behind the upright stiles.
  // Open pairs fold back against the wall, leaving the night-lit pane clear.
  const leaf = w / 4
  for (const sign of open ? [-1, 1] : [0]) {
    const x = u + sign * (w / 2 + leaf * 0.65),
      d = open ? 0.19 : 0.11
    const width = open ? leaf : w,
      panes = open ? 1 : 4
    if (open) face(b, s, x - sign * 0.09, y, 0.115, leaf, h, 0xd4d0c2)
    face(b, s, x, y, d, width, h, 0xadae9e, 0.8)
    for (let i = 0; i <= panes; i++)
      face(b, s, x + (width - 0.06) * (i / panes - 0.5), y, d + 0.033, 0.06, h, v.shutter)
    for (let i = 0; i <= 4; i++) face(b, s, x, y + ((h - 0.068) * i) / 4, d + 0.038, width, 0.068, v.shutter)
    for (let i = 0; i < 4; i++)
      for (let k = 1; k <= 7; k++) {
        const a = y + ((h - 0.068) * i) / 4 + (k * (h - 0.068)) / 32 + 0.027
        const left = x - width / 2 + 0.056,
          right = x + width / 2 - 0.056
        b.quad(
          at(s, left, a, d + 0.025),
          at(s, right, a, d + 0.025),
          at(s, right, a + 0.046, d + 0.005),
          at(s, left, a + 0.046, d + 0.005),
          v.shutter,
          1,
          1,
          0,
          0,
          0.56,
          1,
        )
      }
  }
}

function condenser(b: Batch, s: Side, y: number) {
  const u = s.w / 2
  moulding(b, s, u, y + 1.87, 0.2, 0.82, 0.55, 0.34, 0xded8c8)
  face(b, s, u - 0.076, y + 1.65, 0.378, 0.51, 0.44, 0x69645a)
  for (let j = 0; j < 8; j++) face(b, s, u - 0.076, y + 1.68 + j * 0.05, 0.386, 0.51, 0.018, 0xb8b2a5)
  for (const x of [u - 0.29, u + 0.29]) moulding(b, s, x, y + 1.57, 0.2, 0.046, 0.055, 0.41, 0x706659)
}

// Roll the first course of fired clay out past the shadowed fascia. The
// undersides are visible from ground level along the projecting cornice.
export function tileEnds(v: Villa, b: Batch, s: Side, top = v.top, pitch = roofPitch(v)) {
  const d = overhang(v)
  const count = Math.floor((s.w - 0.98) / 0.235)
  for (let i = 0; i < count; i++) {
    const u = s.w / 2 + (i - (count - 1) / 2) * 0.235
    const point = (x: number, z: number) => at(s, u + x, top - z * pitch + (x === 0 ? 0.067 : -0.009), z)
    const lip = d + 0.048 + 0.008 * (i % 3)
    const ridge = point(0, lip)
    for (const x of [-0.084, 0.084])
      b.quad(point(x, lip), ridge, point(0, d - 0.21), point(x, d - 0.21), v.clay, 1, 1, 0, 0, 0.76, 1)
    b.triangle(
      b.vertex(point(-0.084, lip), 0x604432),
      b.vertex(point(0.084, lip), 0x604432),
      b.vertex(ridge, 0x372a23),
    )
  }
}

function awning(v: Villa, b: Batch, s: Side, u: number, y: number, w: number) {
  const a = u - w / 2,
    c = u + w / 2
  b.quad(at(s, a, y - 0.43, 0.87), at(s, c, y - 0.43, 0.87), at(s, c, y, 0), at(s, a, y, 0), v.shutter)
  face(b, s, u, y - 0.55, 0.87, w, 0.12, v.shutter, 0.58)
  for (const x of [a + 0.036, c - 0.036])
    b.quad(
      at(s, x, y - 0.69, 0),
      at(s, x, y - 0.46, 0.86),
      at(s, x, y - 0.42, 0.86),
      at(s, x, y - 0.65, 0),
      0x504439,
    )
}

function canopy(v: Villa, b: Batch, s: Side) {
  const y = v.base + 2.76
  const start = 1.15,
    end = s.w - 0.5
  moulding(b, s, (start + end) / 2, y, 1.41, end - start, 0.056, 0.054, v.shutter)
  for (let i = 0; i < 4; i++) {
    const a = start + ((end - start) * i) / 3
    moulding(b, s, a, y, 0.7, 0.046, 0.044, 1.42, v.shutter)
    moulding(b, s, a, v.base + 1.26, 1.41, 0.051, 3, 0.051, v.shutter)
    const curve = (k: number, r: number) =>
      at(s, a, y - 0.48 + r * Math.cos((k * Math.PI) / 10), 1.41 - 0.48 + r * Math.sin((k * Math.PI) / 10))
    for (let j = 0; j < 5; j++)
      b.quad(curve(j, 0.48), curve(j + 1, 0.48), curve(j + 1, 0.45), curve(j, 0.45), v.shutter)
  }
}

// The stepped street side of the house with the two collector arrays.
// Keep the seven existing bay centres. The persiana stops are inferred,
// in courses from the head of each opening, left to right along the wall.
const solarBlinds: Partial<Record<number, number[]>> = {
  16: [3, 0],
  20: [1, 6],
  24: [14],
  28: [8, 0],
}

function solarWindows(v: Villa, s: Side, y: number, stops: number[], b: Batch, atlas?: Batch) {
  const span = s.w / stops.length
  const width = Math.min(2.06, span * 0.54)
  const sill = y + 1.03,
    head = y + 2.58
  const pitch = 0.062
  const frame = v.timber,
    linen = 0xe4dccc
  for (const [i, courses] of stops.entries()) {
    const u = (i + 0.5) * span
    const l = u - width / 2,
      r = u + width / 2
    const stop = head - courses * pitch
    if (!atlas) {
      // Raised lips catch the sun. The backing stays in the distant shell,
      // so the amount of visible glass and room light never changes at LOD.
      for (let j = 0; j < courses; j++) {
        const low = stop + j * pitch + 0.009
        b.quad(
          at(s, l, low, -0.038),
          at(s, r, low, -0.038),
          at(s, r, low + 0.053, -0.064),
          at(s, l, low + 0.053, -0.064),
          linen,
          1,
          1,
          0,
          0,
          0.58,
          0.98,
        )
      }
      if (courses) face(b, s, u, stop, -0.029, width, 0.035, 0x9b8e78)
      continue
    }

    // Split the plaster around the actual hole. Keep full-storey UVs on
    // each piece so coping shade doesn't restart above each window.
    const plaster = (a: number, c: number, low: number, high: number, shade = 1) => {
      b.quad(
        at(s, a, low, 0),
        at(s, c, low, 0),
        at(s, c, high, 0),
        at(s, a, high, 0),
        v.lime,
        1,
        (high - low) / v.floor,
        0,
        (low - y) / v.floor,
        0.94 + 0.04 * ((low - y) / v.floor),
        (0.94 + 0.04 * ((high - y) / v.floor)) * shade,
      )
    }
    plaster(i * span, l, y, y + v.floor)
    plaster(r, (i + 1) * span, y, y + v.floor)
    plaster(l, r, y, sill - 0.27)
    plaster(l, r, sill - 0.27, sill - 0.1, 0.53)
    plaster(l, r, head, y + v.floor)
    const reveal = (a: number, low: number, c: number, high: number) =>
      b.quad(
        at(s, a, low, 0),
        at(s, c, high, 0),
        at(s, c, high, -0.2),
        at(s, a, low, -0.2),
        v.lime,
        1,
        1,
        0,
        0,
        0.84,
        0.38,
      )
    reveal(l, head, l, sill)
    reveal(r, sill, r, head)
    reveal(r, head, l, head)
    moulding(b, s, u, sill - 0.05, -0.025, width + 0.22, 0.1, 0.35, v.stone)

    face(b, s, u, sill, -0.2, width, head - sill, frame, 0.85, 0.55)
    atlas.quad(
      at(s, l + 0.066, sill + 0.067, -0.18),
      at(s, r - 0.066, sill + 0.067, -0.18),
      at(s, r - 0.066, head - 0.067, -0.18),
      at(s, l + 0.066, head - 0.067, -0.18),
      0xffffff,
      1,
      1,
      0,
      16 * (32 + ((i + s.id / 2) % 4)),
    )
    face(b, s, u, sill + 0.06, -0.145, 0.052, head - sill - 0.12, frame)
    if (courses) face(b, s, u, stop, -0.08, width, head - stop, 0xb1a591, 0.93, 0.58)
  }
}

// A single description drives both streaming distances. Reflective panes
// stay in the ordinary night-lit room atlas. Slats, reveals and ironwork
// share the existing opaque close-detail batch.
export function fittedWindows(v: Villa, s: Side, y: number, b: Batch, atlas?: Batch) {
  if (v.neighbour === 'cream' && albercaWall(v, s, y, b, atlas)) return true
  const ground = y === v.base
  const stops = !ground && v.neighbour === 'solar' && solarBlinds[s.id]
  if (stops) {
    solarWindows(v, s, y, stops, b, atlas)
    return true
  }
  const row = openings(v, s, ground)
  if (!row) {
    if (ground) return false
    if (s.w < 2.85) {
      if (atlas) face(b, s, s.w / 2, y, 0, s.w, v.floor, v.lime, 0.89)
      return true
    }
    // Windows over the low hips need a high sill, even at a setback.
    if (atlas)
      for (let i = 0; i < s.bays; i++) {
        const l = (i * s.w) / s.bays,
          r = ((i + 1) * s.w) / s.bays
        atlas.quad(
          at(s, l, y, 0),
          at(s, r, y, 0),
          at(s, r, y + v.floor, 0),
          at(s, l, y + v.floor, 0),
          v.lime,
          1,
          1,
          0,
          16 * 3 + 1,
          0.94,
          1,
        )
      }
    return true
  }
  if (atlas) face(b, s, s.w / 2, y, 0, s.w, v.floor, v.lime, ground ? 0.71 : 0.91)
  else {
    if (v.neighbour === 'court' && ground && s.id === 20) canopy(v, b, s)
    if (!ground) {
      if (v.neighbour === 'cream' && s.id === 8) condenser(b, s, y)
      if (s.id === 38 || (s.id === 8 && v.neighbour === 'cream') || (s.id === 16 && v.neighbour === 'walnut'))
        tileEnds(v, b, s)
      moulding(
        b,
        s,
        s.w / 2,
        y + v.floor - 0.385,
        0.046,
        s.w,
        0.087,
        0.122,
        v.neighbour === 'apricot' ? v.lime : v.stone,
      )
      if (v.neighbour === 'apricot') moulding(b, s, s.w / 2, y + v.floor - 0.29, 0.094, s.w, 0.103, 0.2, v.stone)
    }
  }
  const span = s.w / row.length
  for (const [i, kind] of row.entries()) {
    const u = (i + 0.5) * span
    const folding = kind === 'blind' || kind === 'open'
    const balcony = kind === 'rail'
    const arch = kind === 'arch'
    const w = Math.min(0.62 * span, folding ? 2.36 : kind === 'grille' ? 1.05 : arch ? 1.66 : 1.42)
    const low = y + (folding ? 0.09 : balcony ? 0.23 : 1.02)
    const high = y + (arch ? 2.04 : 2.56)
    const h = high - low
    if (atlas) {
      face(b, s, u, low - 0.064, 0.014, w + 0.16, h + 0.128, 0x514c42, 0.62)
      const l = u - w / 2,
        r = u + w / 2
      atlas.quad(
        at(s, l, low, 0.03),
        at(s, r, low, 0.03),
        at(s, r, high, 0.03),
        at(s, l, high, 0.03),
        0xffffff,
        1,
        1,
        0,
        (32 + (i % 2)) * 16,
      )
      if (arch) fanlight(v, b, s, u, high, w)
      continue
    }
    const frame = v.neighbour === 'court' ? v.shutter : v.timber
    for (const x of [u - w / 2 - 0.04, u + w / 2 + 0.04])
      moulding(b, s, x, (high + low) / 2, 0.065, 0.08, h, 0.15, arch ? v.stone : frame)
    moulding(
      b,
      s,
      u,
      low - 0.055,
      balcony ? 0.16 : 0.09,
      w + 0.27,
      0.108,
      balcony ? 0.39 : 0.22,
      folding ? v.stone : v.lime,
    )
    face(b, s, u, high - 0.034, 0.061, w + 0.01, 0.068, frame)
    face(b, s, u, low, 0.056, 0.056, h, frame)
    if (folding) shutters(v, b, s, u, low, w, h, kind === 'open')
    if (balcony || kind === 'grille') lattice(b, s, u, low, w + 0.085, balcony ? 0.9 : h, balcony)
    if (kind === 'shade') awning(v, b, s, u, high + 0.13, w + 0.36)
  }
  return true
}
