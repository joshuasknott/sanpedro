import type { Batch } from '../world/batch.ts'
import { apartmentFront, lobby } from './lobbies.ts'
import { palacio } from '../estates/palacio.ts'
import { forkWall } from './golfFork.ts'
import { fittedWindows } from './neighbours.ts'
import { at, houseSurvey } from './plan.ts'
import type { Side, Villa } from './plan.ts'

export function beam(
  batch: Batch,
  s: Side,
  u: number,
  y: number,
  out: number,
  width: number,
  height: number,
  depth: number,
  color: number,
  bottom = false,
) {
  const [x, , z] = at(s, u, y, out)
  batch.box(x, y, z, width, height, depth, color, s.ux, s.uz, bottom)
}

function panel(
  batch: Batch,
  s: Side,
  u: number,
  y: number,
  out: number,
  width: number,
  height: number,
  color: number,
  shade = 1,
  light = 1,
  footing = false,
) {
  const a = u - width / 2,
    b = u + width / 2
  batch.quad(
    at(s, a, y, out),
    at(s, b, y, out),
    at(s, b, y + height, out),
    at(s, a, y + height, out),
    color,
    1,
    footing ? height : 1,
    footing ? -2 : 0,
    footing ? -height : 0,
    shade,
    light,
  )
}

const garage = (v: Villa) => v.annex && v.entry.w > 3.7 && v.seed % 4 !== 1
const entryBay = (s: Side) => Math.floor((s.bays - 1) / 2)
const plain = (v: Villa, s: Side) => s.w < 2.35 || (s !== v.entry && s.w < 3.65 && (s.id + v.seed) % 5 < 2)
const style = (v: Villa, s: Side) => (s.id * 11 + v.seed) % 16

// Keep paired openings and stair lights in register with their timber and
// stone trim. On the surveyed red-tile wings the sill must clear the hip.
function windowRow(v: Villa, y: number) {
  if (v.annex || v.complex || v.neighbour || v.fork || v.modern || (!v.tiers && !houseSurvey(v.p))) return
  const level = Math.round((y - v.base) / v.floor)
  const overTiles = v.tiers?.some((t) => t.tiled && t.start + t.count === level)
  const paint = (v.seed >>> 9) % 4
  const family = (v.seed >>> 12) % 6
  const principal = [0, 1, 2, 3, 3, 1][family]
  const secondary = [3, 2, 3, 2, 1, 3][family]
  return (s: Side, i: number) => {
    const pair = (v.seed + s.id) % 3
    const setback = pair === 0 ? i === 0 || i === s.bays - 1 : pair === 1 ? i === entryBay(s) : i % 3 === 2
    const kind = (s.bays > 2 ? setback : s.w < 4.25) ? secondary : principal
    return 4 * paint + (overTiles && kind < 2 ? 3 - kind : kind)
  }
}

function sliding(v: Villa, s: Side) {
  if (v.porches.some((t) => t.side === s)) return true
  if (v.upper) {
    const shared = v.upper.rim[(v.upper.cut + 1) % v.upper.rim.length]
    if (s.x === shared.x && s.z === shared.z && s.w > 3.8) return true
  }
  if (v.annex || !v.modern) return false
  return s.w > 5 && (s.ux > 0.16 || s === v.entry || (s.id + v.seed) % 3 === 1)
}

// Alternate long runs of sliding glass with a stair or service bay. Keep
// the solid pier in the same position from the ground up.
function narrow(v: Villa, s: Side, i: number) {
  const period = v.modern ? 3 : 4
  return s.bays >= period && (i + v.seed + s.id) % period === 0 && !(s === v.entry && i === entryBay(s))
}

// Glazing styles 32–35 share the façade material with the ordinary bays.
function sliders(v: Villa, s: Side, i: number, y: number, atlas: Batch, solid: Batch) {
  const span = s.w / s.bays,
    u = span * (i + 0.5),
    w = span * (v.modern ? 0.89 : 0.76)
  const wood = v.modern ? 0x373e40 : v.timber
  if (narrow(v, s, i)) {
    const stone = v.modern && (v.seed + i) % 3 !== 0
    if (stone) panel(solid, s, u, y, 0.012, span * 0.88, v.floor, v.stone, 0.79, 1)
    const width = span * (v.modern ? 0.54 : 0.4)
    const low = y + v.floor * (v.modern ? 0.46 : 0.32)
    const height = y + v.floor * 0.79 - low
    panel(solid, s, u, low - 0.067, 0.03, width + 0.14, height + 0.14, wood)
    panel(solid, s, u, low, 0.042, width, height, 0x85989a, 0.19, 0.68)
    panel(solid, s, u, low, 0.054, 0.061, height, wood)
    return
  }
  const a = u - w / 2,
    b = u + w / 2,
    low = y + 0.13,
    high = y + v.floor * 0.824
  panel(solid, s, u, low - 0.06, 0.018, w + 0.16, high - low + 0.14, wood, 0.8, 0.57)
  const cell = (v.modern ? 34 : 32) + ((v.seed + i + s.id + Math.floor(y)) & 1)
  // The shader can mirror the decor after projecting the view ray.
  // U must increase along the wall for the perspective to track the eye.
  atlas.quad(
    at(s, a, low, 0.031),
    at(s, b, low, 0.031),
    at(s, b, high, 0.031),
    at(s, a, high, 0.031),
    0xffffff,
    1,
    1,
    0,
    16 * cell,
  )
}

// One inferred high window on the southwest return. The ground-floor
// edge and the other narrow returns keep their original treatment.
function highReturn(v: Villa, s: Side) {
  return (
    s.id === 2 &&
    v.p[0] === -1274.9 &&
    v.p[1] === 1107.7 &&
    s === v.tiers?.[1]?.sides[1] &&
    Math.abs(s.w - 3.61) < 0.02 &&
    s.ux > 0.7 &&
    s.uz > 0.6
  )
}

function returnWindow(v: Villa, s: Side, y: number, solid: Batch, atlas?: Batch) {
  const mid = s.w / 2,
    half = 0.65,
    sill = y + 1.21,
    head = y + 2.66
  const point = (x: number, level: number, depth: number) => at(s, mid + x, level, depth)
  if (!atlas) {
    // Close-range slats and a shallow iron guard set into the jambs.
    for (let i = 1; i < 6; i++) panel(solid, s, mid, head - i * 0.047, -0.049, 2 * half, 0.011, 0x9c9789)
    const iron = 0x312e2a
    for (const h of [0.065, 0.49]) beam(solid, s, mid, sill + h, -0.021, 2 * half + 0.03, 0.035, 0.034, iron, true)
    for (let i = 1; i < 10; i++) panel(solid, s, mid + half * (i / 5 - 1), sill + 0.08, -0.012, 0.027, 0.395, iron)
    return
  }

  // Cut the aperture in the plaster. A shallow reveal keeps the pane
  // visible from the acute approach along the street.
  const width = mid - half
  const reveal = (a: number, low: number, b: number, high: number) => {
    const near = (x: number, y: number) => point(x, y, 0)
    const back = (x: number, y: number) => point(x, y, -0.13)
    solid.quad(near(a, low), near(b, high), back(b, high), back(a, low), v.lime, 1, 1, 0, 0, 0.88, 0.42)
  }
  for (const sign of [-1, 1]) {
    panel(solid, s, mid + sign * (half + width / 2), y, 0, width, v.floor, v.lime, 0.87, 0.99)
    const x = sign * half
    reveal(x, sill, x, head)
  }
  panel(solid, s, mid, y, 0, 2 * half, sill - y, v.lime, 0.87, 0.915)
  panel(solid, s, mid, head, 0, 2 * half, y + v.floor - head, v.lime, 0.968, 0.99)
  reveal(-half, head, half, head)
  beam(solid, s, mid, sill - 0.046, -0.01, 1.48, 0.092, 0.26, v.stone, true)
  panel(solid, s, mid, sill, -0.13, 2 * half, head - sill, v.timber, 0.64, 0.84)
  const pane = (x: number, h: number) => point(x, h, -0.112)
  atlas.quad(
    pane(-0.59, sill + 0.061),
    pane(0.59, sill + 0.061),
    pane(0.59, head - 0.27),
    pane(-0.59, head - 0.27),
    0xffffff,
    1,
    1,
    0,
    32 * 16,
  )
  panel(solid, s, mid, sill + 0.06, -0.093, 0.048, head - sill - 0.33, v.timber)
  panel(solid, s, mid, head - 0.28, -0.062, 2 * half, 0.28, v.shutter, 0.89, 0.62)
}

function elevation(v: Villa, sides: Side[], y: number, count: number, ground: boolean, atlas: Batch, solid: Batch) {
  const height = v.floor * count
  const front = ground ? apartmentFront(v) : undefined
  const rowStyle = windowRow(v, y)
  for (const s of sides) {
    if (ground) panel(solid, s, s.w / 2, y - 4.9, 0, s.w, 4.9, v.stone, 0.38, 0.82, true)
    if (ground && palacio(v, s, solid, atlas)) continue
    if (v.fork && forkWall(v, s, y, solid, atlas)) continue
    if (v.neighbour && fittedWindows(v, s, y, solid, atlas)) continue
    if (garage(v)) {
      panel(solid, s, s.w / 2, y, 0, s.w, height, v.lime, 0.64, 0.96)
      if (s === v.entry) {
        const w = Math.min(5.4, s.w - 0.71)
        panel(solid, s, s.w / 2, y, 0.026, w + 0.13, 2.43, 0x413e39)
        panel(solid, s, s.w / 2, y, 0.039, w, 2.34, v.modern ? 0x636b6e : v.timber, 0.61, 0.9)
      } else if (s.w > 4.2 && s.id % 4 === 0) panel(solid, s, s.w / 2, y + 1.82, 0.03, 1.83, 0.49, 0x455053)
      continue
    }
    if (plain(v, s)) {
      if (highReturn(v, s)) {
        returnWindow(v, s, y, solid, atlas)
        continue
      }
      const color = v.modern && s.w > 1 && (v.seed + s.id) % 3 === 0 ? v.stone : v.lime
      panel(solid, s, s.w / 2, y, 0, s.w, height, color, ground ? 0.71 : 0.87, 0.99)
      continue
    }
    const span = s.w / s.bays,
      glazed = sliding(v, s)
    const portal = front?.[s.id]
    if (portal) lobby(v, s, portal, solid, atlas)
    // Atlas row zero is an entrance. Start the ordinary bays one floor up
    // in texture space to avoid a row of front doors all round the building.
    const windows = (first: number, last: number, bottom: number, levels: number, door = false) => {
      if (first >= last || levels === 0) return
      if (rowStyle && !door) {
        // The room atlas advances the opening after three columns or two
        // storeys. Restart its coordinates at the next group of matching bays.
        for (let i = first; i < last;) {
          const finish = rowStyle(s, i)
          let j = i + 1
          while (j < last && j - i < 3 && rowStyle(s, j) === finish) j++
          for (let k = 0; k < levels; k += 2) {
            const n = Math.min(2, levels - k),
              foot = bottom + k * v.floor,
              top = foot + n * v.floor
            atlas.quad(
              at(s, i * span, foot, 0),
              at(s, j * span, foot, 0),
              at(s, j * span, top, 0),
              at(s, i * span, top, 0),
              v.lime,
              j - i,
              n,
              0,
              16 * finish + 1,
              foot === v.base ? 0.75 : 0.94,
              1,
            )
          }
          i = j
        }
        return
      }
      const l = first * span,
        r = last * span,
        h = bottom + levels * v.floor
      const row = portal && s !== v.entry && bottom > y ? 2 : 1
      const t = door ? (v.seed % 8) * 2 * 16 : 16 * style(v, s) + row
      atlas.quad(
        at(s, l, bottom, 0),
        at(s, r, bottom, 0),
        at(s, r, h, 0),
        at(s, l, h, 0),
        v.lime,
        last - first,
        levels,
        first,
        t,
        bottom === v.base ? 0.75 : 0.94,
        1,
      )
    }
    if (glazed) {
      if (portal) {
        // Leave the entire entrance bay open behind the stone returns.
        const left = span * portal[0],
          right = span * (s.bays - portal[0] - 1)
        if (left) panel(solid, s, left / 2, y, 0, left, v.floor, v.lime, 0.73, 1)
        if (right) panel(solid, s, s.w - right / 2, y, 0, right, v.floor, v.lime, 0.73, 1)
        if (count > 1) panel(solid, s, s.w / 2, y + v.floor, 0, s.w, height - v.floor, v.lime, 0.86, 1)
      } else panel(solid, s, s.w / 2, y, 0, s.w, height, v.lime, 0.73, 1)
      for (let f = 0; f < count; f++) {
        for (let i = 0; i < s.bays; i++) {
          if (!f && portal?.[0] === i) continue
          if (ground && f === 0 && s === v.entry && i === entryBay(s)) {
            // A timber entrance on the glazed façade is a separate bay.
            panel(solid, s, span * (i + 0.5), y + 0.06, 0.026, span * 0.52, v.floor * 0.77, v.timber, 0.65, 0.94)
          } else sliders(v, s, i, y + f * v.floor, atlas, solid)
        }
      }
    } else if (ground && (portal || s === v.entry)) {
      const i = portal?.[0] ?? entryBay(s)
      windows(0, i, y, 1)
      if (!portal) windows(i, i + 1, y, 1, true)
      windows(i + 1, s.bays, y, 1)
      windows(0, s.bays, y + v.floor, count - 1)
    } else windows(0, s.bays, y, count)
  }
}

export function elevations(v: Villa, atlas: Batch, solid: Batch) {
  if (v.pueblo) return townhouses(v, solid, atlas)
  if (v.tiers) {
    for (const t of v.tiers) elevation(v, t.sides, v.base + v.floor * t.start, t.count, !t.start, atlas, solid)
    return
  }
  elevation(v, v.sides, v.base, v.upper ? 1 : v.floors, true, atlas, solid)
  if (v.upper) elevation(v, v.upper.sides, v.base + v.floor, 1, false, atlas, solid)
}

function entrance(v: Villa, solid: Batch) {
  const s = v.entry
  if (garage(v)) {
    const w = Math.min(5.4, s.w - 0.71)
    beam(solid, s, s.w / 2, v.base + 2.51, 0.13, w + 0.4, 0.17, 0.34, v.stone, true)
    for (let i = 1; i < 8; i++) panel(solid, s, s.w / 2, v.base + (2.34 * i) / 8, 0.056, w, 0.027, 0x342a23)
    if (!v.modern) panel(solid, s, s.w / 2, v.base, 0.062, 0.057, 2.33, 0x362b23)
    return
  }
  if (plain(v, s)) return
  const span = s.w / s.bays,
    u = span * (entryBay(s) + 0.5)
  const w = span * (sliding(v, s) ? 0.52 : 0.43),
    h = v.floor * 0.77
  const trim = v.modern ? v.stone : 0xf6e6cb
  const foot = v.base + 0.045
  // A deep ashlar surround, bronze pull and vertical board joints.
  panel(solid, s, u, foot, 0.049, w, h, v.timber, 0.72, 0.94)
  const boards = Math.min(12, Math.max(5, Math.round(w / 0.17)))
  for (let j = 1; j < boards; j++) {
    const pos = u - w / 2 + (j * w) / boards
    panel(solid, s, pos, foot, 0.054, 0.027, h, 0x3b2b22)
  }
  if (v.seed % 3) {
    panel(solid, s, u, foot + h - 0.49, 0.067, w - 0.18, 0.36, 0x233038)
    panel(solid, s, u, foot + h - 0.45, 0.077, w - 0.27, 0.27, 0x8fa6aa, 0.19, 0.91)
    for (const t of [-1, 0, 1]) panel(solid, s, u + w * 0.21 * t, foot + h - 0.46, 0.087, 0.038, 0.32, v.timber)
  }
  for (const dir of [-1, 1]) beam(solid, s, u + dir * (w / 2 + 0.1), foot + h / 2, 0.09, 0.2, h, 0.22, trim)
  beam(solid, s, u, foot + h + 0.105, 0.115, w + 0.56, 0.21, 0.29, trim, true)
  beam(solid, s, u + w * 0.34, foot + 1.12, 0.1, 0.052, v.modern ? 0.86 : 0.31, 0.078, 0xc4a367)
  beam(solid, s, u, foot + 0.035 - v.threshold / 2, 0.21, w + 0.46, v.threshold, 0.48, v.stone)
  if (v.threshold > 0.47 && !v.porches.some((p) => p.side === s)) {
    const n = Math.min(3, Math.floor((v.threshold - 0.21) / 0.17))
    for (let j = 0; j < n; j++) {
      const rise = 0.17 * (j + 1)
      const h = v.threshold - rise + 0.25
      beam(solid, s, u, foot + 0.035 - rise - h / 2, 0.53 + 0.16 * j, w + 0.46, h, 0.16, v.stone)
    }
  }
  if (!v.annex && span > 3.3) {
    const lamp = u + w / 2 + 0.47
    beam(solid, s, lamp, foot + 1.89, 0.064, 0.16, 0.37, 0.16, 0x403b36)
    panel(solid, s, lamp, foot + 1.79, 0.149, 0.116, 0.2, 0xffe4a9, 0.51, 0.98)
  }
  if (!v.annex && !v.porches.some((t) => t.side === s) && s.w > 3.6) {
    const width = Math.min(s.w - 0.4, w + 1.35)
    beam(solid, s, u, foot + h + 0.255, 0.32, width, 0.14, 0.71, v.modern ? v.lime : v.timber, true)
    if (v.modern) {
      const pos = u - w / 2 - 0.32
      for (let i = 0; i < 4; i++) beam(solid, s, pos - 0.122 * i, foot + h / 2, 0.072, 0.065, h, 0.15, v.timber)
    }
  }
}

function leaves(v: Villa, solid: Batch, s: Side, u: number, y: number, span: number, floor = v.floor) {
  const h = floor * 0.463,
    w = span * 0.174
  for (const dir of [-1, 1]) {
    const a = u + dir * 0.19 * span,
      b = a + dir * w
    const edge = v.seed % 5 === 0 ? 0.18 : 0.085
    solid.quad(
      at(s, a, y, 0.046),
      at(s, b, y, edge),
      at(s, b, y + h, edge),
      at(s, a, y + h, 0.046),
      v.shutter,
      1,
      1,
      0,
      0,
      0.81,
      1,
    )
    for (let k = 1; k <= 7; k++) {
      const l = y + (h * k) / 8
      solid.quad(
        at(s, a, l, 0.059),
        at(s, b, l, edge + 0.013),
        at(s, b, l + 0.04, edge + 0.009),
        at(s, a, l + 0.04, 0.055),
        v.shutter,
        1,
        1,
        0,
        0,
        0.33,
        0.88,
      )
    }
  }
}

// Open-backed reveals. Only the three exposed faces need to be batched.
function jambs(v: Villa, s: Side, solid: Batch, u: number, w: number, foot: number) {
  const h = v.floor * 0.824,
    top = foot + h
  const frame = v.modern ? 0x454946 : v.timber
  for (const a of [u - w / 2, u + w / 2]) {
    panel(solid, s, a, foot, 0.15, 0.088, h, frame, 0.81, 0.97)
    for (const x of [a - 0.044, a + 0.044]) {
      solid.quad(at(s, x, foot, 0), at(s, x, foot, 0.15), at(s, x, top, 0.15), at(s, x, top, 0), frame)
    }
  }
  const left = u - w / 2 - 0.088,
    right = u + w / 2 + 0.088
  const lintel = v.modern ? v.stone : v.timber
  panel(solid, s, u, top, 0.185, right - left, 0.14, lintel)
  for (const y of [top, top + 0.14]) {
    solid.quad(at(s, left, y, 0), at(s, right, y, 0), at(s, right, y, 0.185), at(s, left, y, 0.185), lintel)
  }
}

function* trim(v: Villa, sides: Side[], y: number, count: number, solid: Batch, limit: number) {
  const front = y === v.base ? apartmentFront(v) : undefined
  const rowStyle = windowRow(v, y)
  for (const s of sides) {
    if (solid.count >= limit) yield solid.build()
    if (y === v.base && palacio(v, s, solid)) continue
    if (v.fork && forkWall(v, s, y, solid)) continue
    if (v.neighbour && fittedWindows(v, s, y, solid)) continue
    if (plain(v, s)) {
      if (highReturn(v, s)) returnWindow(v, s, y, solid)
      else if (v.modern && s.w > 1 && (v.seed + s.id) % 3 === 0) {
        const courses = Math.ceil((v.floor * count) / 0.54)
        for (let j = 1; j < courses; j++) {
          const h = y + (j * v.floor * count) / courses
          panel(solid, s, s.w / 2, h, 0.013, s.w, 0.018, 0x978675)
          panel(solid, s, s.w * (j % 2 ? 0.34 : 0.72), h, 0.014, 0.015, (v.floor * count) / courses, 0x978675)
        }
      }
      continue
    }
    const span = s.w / s.bays
    const glass = sliding(v, s)
    const portal = front?.[s.id]
    if (portal) lobby(v, s, portal, solid)
    for (let i = 0; i < s.bays; i++) {
      const u = (i + 0.5) * span
      for (let f = 0; f < count; f++) {
        if (!f && (portal?.[0] === i || (y === v.base && s === v.entry && i === entryBay(s)))) continue
        // Jambs, shutters and sills never share vertices across openings.
        if (solid.count >= limit) yield solid.build()
        const foot = y + f * v.floor
        if (glass) {
          if (v.complex && f > 1) continue
          if (narrow(v, s, i)) {
            const low = foot + v.floor * (v.modern ? 0.46 : 0.32)
            const width = span * (v.modern ? 0.54 : 0.4)
            beam(solid, s, u, low - 0.073, 0.11, width + 0.31, 0.095, 0.25, v.lime, true)
            if (!v.modern) leaves(v, solid, s, u, low, span)
            continue
          }
          const w = span * (v.modern ? 0.89 : 0.76)
          jambs(v, s, solid, u, w, foot)
          if (v.modern && !v.complex && (v.seed + s.id + i + f) % 4 === 0) {
            // Sliding timber privacy screen in front of part of the glass.
            const h = v.floor * 0.824
            for (let j = 0; j < 6; j++) {
              const x = u - w / 2 + 0.09 + j * 0.168
              beam(solid, s, x, foot + h / 2, 0.155, 0.081, h, 0.146, v.timber)
            }
          }
          continue
        }
        const storey = s === v.entry && y === v.base ? Math.max(f, 1) : f + 1
        const id = rowStyle
          ? rowStyle(s, i) % 4
          : (style(v, s) * 5 + Math.floor(i * 0.473) + Math.floor(storey * 0.35)) % 4
        if (id < 2) continue
        const sill = foot + v.floor * 0.323
        const width = (id === 2 ? 0.43 : 0.55) * span
        beam(solid, s, u, sill, 0.068, width, 0.1, 0.208, v.stone, true)
        if (id === 2 && !v.modern && !v.complex && span > 2.85) leaves(v, solid, s, u, foot + v.floor * 0.362, span)
      }
    }
  }
}

export function* revealRuns(v: Villa, solid: Batch, limit: number) {
  if (v.pueblo) return townhouses(v, solid)
  if (!v.fork && !apartmentFront(v)?.[v.entry.id]) entrance(v, solid)
  if (v.annex) return
  if (v.tiers) {
    for (const t of v.tiers) yield* trim(v, t.sides, v.base + v.floor * t.start, t.count, solid, limit)
    return
  }
  yield* trim(v, v.sides, v.base, v.upper ? 1 : v.floors, solid, limit)
  if (v.upper) yield* trim(v, v.upper.sides, v.base + v.floor, 1, solid, limit)
}

export function reveals(v: Villa, solid: Batch) {
  // With no limit the full elevation is written into the caller's batch.
  revealRuns(v, solid, Infinity).next()
}

// Pueblo de Guadalmina. A mapped outline can contain a whole row of homes.
// Keep doors, shutters and ironwork registered to the same bays in both LODs.
function townhouses(v: Villa, solid: Batch, atlas?: Batch) {
  const { floor, base, pueblo } = v
  const upper = base + floor
  for (const s of v.sides) {
    const front = pueblo?.get(s)
    if (s.w < 2.65 && s !== v.entry) {
      if (atlas) panel(solid, s, s.w / 2, base - 4.9, 0, s.w, 4.9 + floor * 2, v.lime, 0.49, 1)
      continue
    }
    if (!front && !atlas) continue
    const span = s.w / s.bays
    const first = entryBay(s) % 3
    const row = s === v.entry || (front && s.bays >= 4)
    for (let i = 0; i < s.bays; i++) {
      const l = span * i,
        r = l + span,
        u = (l + r) / 2
      const key = v.seed + 13 * s.id + 7 * i
      const ground = front?.[i] ?? base,
        height = upper - ground
      const door = row && i % 3 === first && height >= 2.65
      const balcony = !door && span > 2.8 && key % 3 !== 1
      const lime = i >= 3 && key % 7 < 3 ? 0xfffaf1 : v.lime
      const sill = upper + floor * 0.144
      if (atlas) {
        panel(solid, s, u, ground - 4.9, 0, span, 4.9, 0xc7b59d, 0.42, 0.85, true)
        // Column zero: the wall shader selects (5 * style) % 16. Use the
        // louvred and French panels only, with independently lit rooms.
        const bay = (y: number, top: number, style: number, low: number) =>
          atlas.quad(
            at(s, l, y, 0),
            at(s, r, y, 0),
            at(s, r, top, 0),
            at(s, l, top, 0),
            lime,
            1,
            1,
            0,
            style * 16 + low,
            y === ground ? 0.72 : 0.94,
            1,
          )
        const shutters = 2 + 4 * (key % 3)
        bay(ground, upper, door ? (key % 4) * 2 : shutters, door ? 0 : 1)
        bay(upper, v.top, balcony ? 4 * (key % 4) : shutters, 2)
        if (!front) continue
        if (door) {
          panel(solid, s, u, ground, 0.015, span * 0.47, height * 0.77, v.timber, 0.55, 0.95)
          beam(solid, s, u, ground + height * 0.791, 0.08, span * 0.57, 0.14, 0.23, v.stone, true)
        }
        if (balcony) beam(solid, s, u, sill - 0.078, 0.235, span * 0.62, 0.15, 0.49, lime, true)
        continue
      }
      if (door) {
        const w = span * 0.47,
          h = height * 0.77
        for (const sign of [-1, 1]) {
          const a = u + sign * (w / 2 + 0.072)
          beam(solid, s, a, ground + h / 2, 0.054, 0.145, h, 0.138, v.stone)
          beam(solid, s, a, ground + h - 0.155, 0.085, 0.24, 0.107, 0.19, v.stone, true)
          panel(solid, s, u + sign * w * 0.25, ground + 0.2, 0.024, w * 0.38, h - 0.39, v.timber, 0.63, 0.75)
        }
        panel(solid, s, u, ground, 0.03, 0.024, h, 0x32251d)
        beam(solid, s, u + 0.11, ground + 1.1, 0.06, 0.046, 0.26, 0.08, 0xc29a58)
        beam(solid, s, u, ground - 0.045, 0.115, w + 0.25, 0.27, 0.26, 0xc3aa8c)
        if (key % 3 === 0) {
          // Painted arched hood over the patio entrance, below the next sill.
          const rise = Math.min(0.5, height * 0.135),
            spring = ground + h + 0.07
          const arch = (t: number, inset: number) =>
            at(s, u + (w / 2 + 0.14 - inset) * Math.cos(t), spring + (rise - inset) * Math.sin(t), 0.054)
          for (let j = 0; j < 10; j++) {
            const a = (Math.PI * j) / 10,
              b = (Math.PI * (j + 1)) / 10
            solid.quad(arch(a, 0), arch(b, 0), arch(b, 0.11), arch(a, 0.11), v.stone)
          }
        }
      } else if (key % 2 === 0) leaves(v, solid, s, u, ground + height * 0.362, span, height)
      else {
        // Alternating shallow rejas and timber shutters along the private courtyards.
        const y = ground + height * 0.355,
          w = span * 0.35,
          h = height * 0.46
        const bars = Math.ceil(w / 0.17)
        for (let j = 0; j <= bars; j++) panel(solid, s, u + w * (j / bars - 0.5), y, 0.09, 0.025, h, 0x393532)
        for (const level of [y + 0.09, y + h - 0.09])
          beam(solid, s, u, level, 0.047, w + 0.06, 0.032, 0.106, 0x393532)
      }
      if (!balcony) leaves(v, solid, s, u, upper + floor * 0.362, span)
      else balconyRail(v, solid, s, u, sill, span * 0.58, key)
    }
  }
}

function balconyRail(v: Villa, batch: Batch, s: Side, u: number, y: number, w: number, key: number) {
  const iron = 0x343334,
    d = 0.427,
    high = y + 0.91
  const count = Math.ceil(w / 0.147)
  for (let j = 0; j <= count; j++) {
    const p = u + w * (j / count - 0.5)
    panel(batch, s, p, y - 0.018, d, j === 0 || j === count ? 0.052 : 0.026, 0.95, iron)
  }
  panel(batch, s, u, y + 0.11, d + 0.006, w, 0.035, iron)
  beam(batch, s, u, high, d, w + 0.09, 0.051, 0.052, iron, true)
  for (const t of [u - w / 2, u + w / 2]) {
    beam(batch, s, t, high, d / 2, 0.05, 0.05, d, iron, true)
    for (const p of [0.14, 0.28])
      batch.quad(at(s, t, y, p), at(s, t, y, p + 0.03), at(s, t, high, p + 0.03), at(s, t, high, p), iron)
  }
  if (key % 5 > 2) return
  // Small hanging terracotta jardinière with trailing foliage. Folded
  // clusters use the existing opaque trim batch, no alpha cards or draw.
  const a = u + (key % 2 ? 0.19 : -0.19) * w,
    b = high - 0.13
  beam(batch, s, a, b, 0.55, 0.88, 0.21, 0.23, 0xad5b40, true)
  beam(batch, s, a, b + 0.094, 0.55, 0.94, 0.058, 0.27, 0xcf8864)
  for (let j = 0; j < 7; j++) {
    const t = a - 0.39 + j * 0.13,
      h = b + 0.24 + 0.061 * Math.sin(j * 4 + key)
    const end = b + 0.05 - 0.19 * ((key + j) % 3)
    batch.quad(
      at(s, t - 0.093, b + 0.1, 0.49),
      at(s, t + 0.093, b + 0.1, 0.51),
      at(s, t + 0.12, h, 0.71),
      at(s, t - 0.094, h - 0.04, 0.72),
      0x547439,
      1,
      1,
      0,
      0,
      0.4,
      1,
    )
    batch.quad(
      at(s, t + 0.03, end, 0.73),
      at(s, t + 0.06, end + 0.061, 0.74),
      at(s, t + 0.12, h, 0.71),
      at(s, t - 0.094, h - 0.04, 0.72),
      0x425d36,
      1,
      1,
      0,
      0,
      0.48,
      1,
    )
    if (j % 3 !== 1)
      batch.quad(
        at(s, t - 0.068, h - 0.05, 0.763),
        at(s, t + 0.015, h - 0.092, 0.76),
        at(s, t + 0.089, h + 0.035, 0.74),
        at(s, t - 0.036, h + 0.083, 0.64),
        v.seed % 2 ? 0xc72d6c : 0xe05358,
        1,
        1,
        0,
        0,
        0.49,
        1,
      )
  }
}
