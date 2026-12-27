import type { Batch } from '../world/batch.ts'
import { at } from './plan.ts'
import type { Side, Villa } from './plan.ts'
import { face, moulding, tileEnds } from './neighbours.ts'

// Opening centres in metres from the start of each exposed wall. Short
// returns without a schedule keep the same plaster as the main facade.
type Opening = [u: number, width: number, sill: number, height: number]
function windows(v: Villa, s: Side, upper: boolean): Opening[] | undefined {
  const mid = s.w / 2
  switch (v.fork) {
    case 'ironwork':
      if (upper) return [[mid, 1.47, 1.15, 1.11]]
      switch (s.id) {
        case 10:
          return [
            [1.55, 1.08, 1.35, 0.79],
            [4.68, 0.94, 1.35, 0.79],
            [7.39, 0.85, 1.03, 1.25],
          ]
        case 12:
          return [[mid, 0.78, 1.32, 0.9]]
        case 14:
          return [[mid, 1.62, 1.43, 0.78]]
        case 16:
          return [
            [1.33, 1.51, 1.36, 0.83],
            [3.95, 0.72, 1.08, 1.21],
            [8.02, 0.89, 1.4, 0.8],
            [10.59, 0.95, 1.4, 0.8],
          ]
        case 18:
          return [[mid, 1.56, 1.12, 1.04]]
      }
      break
    case 'plinth':
      switch (s.id) {
        case 4:
          return [
            [1.62, 1.81, 1, 1.23],
            [5.17, 1.1, 1, 1.23],
          ]
        case 8:
          return [[5.88, 1.52, 0.92, 1.39]]
        case 10:
          return [[mid, 1.44, 0.98, 1.28]]
        case 14:
          return [
            [3.7, 1.29, 1.03, 1.19],
            [6.84, 1.43, 1.03, 1.19],
          ]
      }
      break
    case 'ceramic':
      if (upper) {
        if (s.id === 10)
          return [
            [2.55, 1.55, 1.06, 1.16],
            [7.89, 1.58, 1.06, 1.16],
          ]
        return s.w > 3 ? [[mid, 1.54, 1.06, 1.16]] : []
      }
      if (s.id === 32)
        return [
          [1.88, 2.03, 0.96, 1.22],
          [8.93, 1.94, 0.96, 1.22],
        ]
      if ([0, 2, 30, 34].includes(s.id)) return [[mid, 1.86, 1.02, 1.14]]
      break
    case 'oculus':
      if (upper) {
        if (s.id === 8)
          return [
            [2.35, 2.65, 1.18, 1.18],
            [9.91, 2.55, 1.18, 1.18],
          ]
        if (s.id === 10) return [[3.64, 0.76, 1.04, 1.46]]
        if (s.id === 14)
          return [
            [2.37, 2.85, 0.39, 2.2],
            [6.27, 2.84, 0.39, 2.2],
          ]
      } else {
        if (s.id === 26)
          return [
            [2.56, 2.93, 0.39, 2.12],
            [10.39, 1.37, 1.25, 0.93],
          ]
        if (s.id === 22) return [[mid, 4.68, 0.88, 1.42]]
      }
  }
}

// Slender scrolls on the broad end grille. Keep the back of the opening
// in the reflective room batch even beyond the ironwork's draw distance.
function grille(b: Batch, s: Side, u: number, y: number, w: number, h: number, colour: number, scrolls: boolean) {
  const n = scrolls ? 8 : Math.ceil(w / 0.153)
  for (const level of [y + 0.075, y + h - 0.075]) face(b, s, u, level, -0.023, w, 0.027, colour)
  for (let i = 0; i <= n; i++) {
    const x = u + w * (i / n - 0.5)
    face(b, s, x, y, -0.016, 0.023, h, colour)
    if (scrolls && i % 2) {
      for (const sign of [-1, 1]) {
        const point = (j: number, edge: number) => {
          const a = j * 0.62
          const r = 0.091 - j * 0.006 + edge
          return at(s, x + sign * r * Math.sin(a), y + h / 2 + sign * (0.16 - r * Math.cos(a)), -0.008)
        }
        for (let j = 0; j < 9; j++)
          b.quad(point(j, 0), point(j + 1, 0), point(j + 1, 0.016), point(j, 0.016), colour)
      }
    }
  }
}

// Cut the street windows into the whitewash. Carry the same vertical
// colour ramp over the piers and the narrow strips above and below glass.
function plaster(v: Villa, s: Side, b: Batch, row: Opening[]) {
  let start = 0
  const point = (u: number, h: number, d = 0) => at(s, u, v.base + h, d)
  const light = (h: number) => 0.74 + (0.25 * h) / v.floor
  function panel(l: number, r: number, lo: number, hi: number) {
    b.quad(point(l, lo), point(r, lo), point(r, hi), point(l, hi), v.lime, 1, 1, 0, 0, light(lo), light(hi))
  }
  for (const [u, width, low, h] of row) {
    const l = u - width / 2,
      r = u + width / 2,
      high = low + h
    panel(start, l, 0, v.floor)
    panel(l, r, 0, low)
    panel(l, r, high, v.floor)
    const edge = (x: number, y: number, end: number, top: number) => {
      b.quad(
        point(x, y),
        point(end, top),
        point(end, top, -0.13),
        point(x, y, -0.13),
        v.lime,
        1,
        1,
        0,
        0,
        0.86,
        0.42,
      )
    }
    edge(l, low, l, high)
    edge(r, high, r, low)
    edge(l, high, r, high)
    edge(r, low, l, low)
    start = r
  }
  panel(start, s.w, 0, v.floor)
}

function bay(v: Villa, s: Side, b: Batch, y: number, [u, w, sill, h]: Opening, atlas?: Batch) {
  const low = y + sill,
    l = u - w / 2,
    r = u + w / 2
  const ground = y === v.base
  const frame = v.modern ? v.timber : 0xf2eee2
  const depth = ground ? -0.13 : 0.012
  const inset = ground ? 0.047 : 0
  if (atlas) {
    if (ground) face(b, s, u, low, depth, w, h, frame, 0.72, 0.89)
    else face(b, s, u, low - 0.06, depth, w + 0.14, h + 0.12, frame, 0.74, 0.9)
    const glass = (x: number, level: number) => at(s, x, level, depth + 0.016)
    atlas.quad(
      glass(l + inset, low + inset),
      glass(r - inset, low + inset),
      glass(r - inset, low + h - inset),
      glass(l + inset, low + h - inset),
      0xffffff,
      1,
      1,
      0,
      16 * (v.modern ? 34 : 32),
    )
    return
  }
  face(b, s, u, low, depth + 0.033, 0.054, h, frame)
  if (v.modern) return
  moulding(b, s, u, low - 0.04, 0.065, w + 0.21, 0.071, 0.207, v.stone)
  if (ground) {
    const dark = v.fork === 'ironwork'
    grille(b, s, u, low, w, h, dark ? 0x403630 : 0xe2e2db, dark && s.id === 14)
  }
  if ((v.fork === 'plinth' && (s.id === 10 || s.id === 14)) || (v.fork === 'ceramic' && !ground)) {
    for (const sign of [-1, 1]) {
      const x = u + sign * (w * 0.5 + 0.34)
      face(b, s, x, low, 0.062, 0.51, h, v.shutter, 0.75, 0.9)
      for (let k = 1; k < 9; k++) face(b, s, x, low + (h * k) / 9, 0.075, 0.455, 0.041, v.shutter, 0.33, 0.83)
    }
  }
}

function door(v: Villa, s: Side, b: Batch, atlas?: Batch) {
  const u = ((Math.floor((s.bays - 1) / 2) + 0.5) * s.w) / s.bays
  const y = v.base,
    w = v.modern ? 1.43 : 1.04
  if (atlas) {
    face(b, s, u, y, 0.02, w + 0.12, 2.27, 0x42352f)
    face(b, s, u, y + 0.05, 0.04, w, 2.16, v.timber, 0.8, 1)
    moulding(b, s, u, y + 0.06 - v.threshold / 2, 0.18, w + 0.25, v.threshold, 0.42, v.stone)
    const depth = v.modern ? 1.25 : 0.52
    moulding(b, s, u, y + 2.45, depth / 2, w + 0.78, v.modern ? 0.24 : 0.105, depth, v.lime)
    return
  }
  for (let i = 1; i < 8; i++) face(b, s, u + w * (i / 8 - 0.5), y + 0.07, 0.051, 0.018, 2.12, 0x362a24)
  moulding(b, s, u + w * 0.34, y + 1.05, 0.092, 0.04, v.modern ? 0.79 : 0.23, 0.085, 0xb99a6d)
  if (!v.modern) {
    moulding(b, s, u, y + 2.31, 0.16, 0.125, 0.16, 0.125, 0x423831)
    face(b, s, u, y + 2.26, 0.229, 0.086, 0.098, 0xffdfab)
  }
}

// A continuous cobalt and white border wraps the setback room. Reserve the
// individual lozenges for the long face visible over the tiled street wing.
function ceramic(v: Villa, s: Side, b: Batch, atlas?: Batch) {
  const y = v.top - 0.625
  if (atlas) {
    face(b, s, s.w / 2, y, 0.014, s.w, 0.27, 0x59789a)
    return
  }
  for (const edge of [y + 0.02, y + 0.226]) face(b, s, s.w / 2, edge, 0.024, s.w, 0.022, 0xeeeadd)
  if (s.id !== 10) return
  const count = Math.round(s.w / 0.23)
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.5) * s.w) / count
    const point = (u: number, h: number) => at(s, x + u, y + 0.135 + h, 0.026)
    b.quad(point(-0.097, 0), point(0, -0.078), point(0.097, 0), point(0, 0.078), 0xe4e8e8)
    face(b, s, x, y + 0.112, 0.035, 0.047, 0.046, 0x385274)
  }
}

function screen(b: Batch, s: Side, u: number, y: number, w: number, h: number, paint: number) {
  const n = Math.floor(w / 0.142)
  for (const level of [y + 0.02, y + h - 0.02]) moulding(b, s, u, level, 0.072, w, 0.04, 0.15, paint)
  for (let i = 0; i < n; i++) {
    const x = u + w * ((i + 0.5) / n - 0.5)
    face(b, s, x, y, 0.155, 0.081, h, paint, 0.77, 0.97)
    b.quad(
      at(s, x - 0.04, y, 0.155),
      at(s, x - 0.04, y + h, 0.155),
      at(s, x - 0.04, y + h, 0.028),
      at(s, x - 0.04, y, 0.028),
      paint,
      1,
      1,
      0,
      0,
      0.83,
      0.47,
    )
  }
}

// Short shaded passage at the end of the white wing. Keep its back inside
// the mapped building and the cantilever entirely above head height.
function canopy(v: Villa, s: Side, b: Batch, atlas?: Batch) {
  const u = s.w / 2,
    y = v.base
  if (atlas) {
    const height = 2.55,
      depth = 0.83
    for (const sign of [-1, 1]) {
      const x = u + sign * (u - 0.29)
      moulding(b, s, x, y + height / 2, -depth / 2, 0.58, height, depth, v.lime)
    }
    moulding(b, s, u, y + (v.floor + height - 0.015) / 2, -0.17, s.w, v.floor - height - 0.015, 1.32, v.lime)
    face(b, s, u, y, -depth, s.w - 1.16, height, 0x595c59, 0.38, 0.85)
    moulding(b, s, u, y - 0.04, -depth / 2, s.w - 1.16, 0.08, depth, 0xbab4a4)
    const a = u - 1.42,
      c = u + 0.72
    atlas.quad(
      at(s, a, y + 0.09, -0.81),
      at(s, c, y + 0.09, -0.81),
      at(s, c, y + 2.45, -0.81),
      at(s, a, y + 2.45, -0.81),
      0xffffff,
      1,
      1,
      0,
      35 * 16,
    )
    return
  }
  screen(b, s, u + 1.38, y, 1.06, 2.55, v.shutter)
  moulding(b, s, u, y + 2.77, 0.51, 0.12, 0.081, 0.09, v.timber)
}

export function forkWall(v: Villa, s: Side, y: number, b: Batch, atlas?: Batch) {
  const upper = y !== v.base
  if (v.fork === 'oculus' && !upper && s.id === 28) {
    canopy(v, s, b, atlas)
    return true
  }
  const row = windows(v, s, upper)
  if (v.fork === 'ceramic' && upper) ceramic(v, s, b, atlas)
  if (!row) return false
  if (atlas) {
    if (upper) face(b, s, s.w / 2, y, 0, s.w, v.floor, v.lime, 0.91, 0.99)
    else plaster(v, s, b, row)
  }
  if (s === v.entry) door(v, s, b, atlas)
  for (const opening of row) bay(v, s, b, y, opening, atlas)
  if (!atlas) {
    if (v.fork === 'plinth') {
      face(b, s, s.w / 2, y - 0.05, 0.008, s.w, 0.18, v.stone)
      if (s.id === 8) {
        // The thin green rail on the raised street roof sits just
        // inside the coping. Wire mesh is too fine at this distance.
        const rail = 0x526655
        for (let j = 0; j <= 3; j++)
          moulding(b, s, 0.25 + ((s.w - 0.5) * j) / 3, v.top + 1.18, -0.13, 0.04, 0.72, 0.04, rail)
        for (const level of [1.12, 1.48]) face(b, s, s.w / 2, v.top + level, -0.104, s.w - 0.5, 0.019, rail)
        const x = s.w - 0.42
        moulding(b, s, x, y + 1.82, 0.1, 0.091, 3.64, 0.095, 0xa19d89)
        moulding(b, s, x, y + 3.63, 0.1, 0.23, 0.16, 0.21, 0xbcb9a8)
      }
    }
    // The side along the lane starts on the squared end. Stop the
    // exposed barrel tiles at the same junction as the low hip.
    if (v.fork === 'ironwork' && !upper && s.id === 16) {
      const [x, , z] = at(s, 2.65, y, 0)
      tileEnds(v, b, { ...s, x, z, w: s.w - 2.65 }, y + v.floor, 0.215)
    }
    if (v.fork === 'oculus' && s.id === 8 && upper) screen(b, s, s.w / 2, y + 0.8, 2.04, 2.07, v.shutter)
    if (v.fork === 'oculus' && s.id === 22 && !upper) screen(b, s, s.w * 0.32, y + 0.81, 1.45, 1.56, v.shutter)
    if (
      !upper &&
      ((v.fork === 'ceramic' && s.id === 32) ||
        (v.fork === 'ironwork' && s.id === 10) ||
        (v.fork === 'plinth' && s.id === 4))
    )
      tileEnds(v, b, s, y + v.floor, 0.215)
  }
  return true
}
