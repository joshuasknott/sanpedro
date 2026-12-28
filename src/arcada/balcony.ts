import { at, type Side } from '../villas/plan.ts'
import { face, moulding } from '../villas/neighbours.ts'
import { type Model, storey, windowBay, coping, dark, lime } from './model.ts'

import type { Doorstep } from './steps.ts'

// The pedestrian spurs enter the projecting stair returns. Positions
// are measured along the cadastral ring from east to west, from PNOA.
export function gardenDoor(s: Side) {
  if (s.id === 92 || s.id === 104 || s.id === 116) return 0.5 * s.w
  if (s.id === 124) return 0.6 * s.w
  if (s.id === 136 || s.id === 148 || s.id === 160 || s.id === 168) return 0.8 * s.w
}

// The south turns a corner in the middle of the double-width frontage.
// The two flanks step back by ~2.5 m at every party wall.
export function podium(m: Model, sides: Side[], base: number, landing: Doorstep) {
  const terrace = base + 2 * storey
  let bay = 0
  for (const s of sides) {
    const mid = s.w / 2
    m.shell.quad(
      at(s, 0, base - 1.65, 0),
      at(s, s.w, base - 1.65, 0),
      at(s, s.w, base, 0),
      at(s, 0, base, 0),
      0xcecabd,
      1,
      1.65,
      -2,
      -1.65,
      0.47,
      0.78,
    )
    if (s.id >= 8 && s.id <= 64 && s.id % 4 === 0) {
      const n = s.id === 36 ? 2 : 1
      for (let j = 0; j < n; j++) balcony(m, s, base, bay++, (j * s.w) / n, s.w / n)
      continue
    }
    face(m.shell, s, mid, base, 0, s.w, 2 * storey, lime, 0.76, 0.99)
    if (s.id <= 70 && s.id >= 4) {
      // Solid terrace returns keep the silhouette of each step.
      moulding(m.shell, s, mid, terrace + 0.406, -0.069, s.w, 0.812, 0.16, lime)
      moulding(m.fine, s, mid, terrace + 0.83, -0.069, s.w, 0.052, 0.2, coping)
      rail(m, s, 0, s.w, terrace)
    } else {
      // Garden-side access and bedroom windows between the stair returns.
      const garden = s.uz > 0.45 && s.ux < -0.45
      if (s.w < 2.72 || (!garden && s.w < 4.5)) continue
      const entry = gardenDoor(s)
      const n = s.w > 5.6 ? 2 : 1
      for (let j = 0; j < n; j++) {
        const entrance = entry !== undefined && j === n - 1
        const u = entrance ? entry : entry !== undefined && n === 2 ? 0.22 * s.w : (s.w * (j + 0.5)) / n
        for (let level = 0; level < 2; level++) {
          const door = entrance && !level
          windowBay(
            m,
            s,
            u,
            base + level * storey + (door ? 0.1 : 0.94),
            0.025,
            door ? 1.86 : 1.49,
            door ? 2.29 : 1.42,
            s.id / 2 + j + level,
            door,
          )
        }
        if (entrance) {
          moulding(m.shell, s, u, base + 2.67, 0.37, 2.5, 0.16, 0.8, lime)
          landing(s, u, base + 0.1, base + 2.67 - 0.16 / 2)
        }
      }
    }
  }
}

// The lowest slab sits inside the collision ring. Give its edge a
// low garden wall and a light rail without obscuring the sliding doors.
export function groundGuard(m: Model, s: Side, l: number, r: number, y: number) {
  const w = r - l,
    mid = (l + r) / 2
  face(m.shell, s, mid, y, -0.012, w, 0.54, lime, 0.7, 0.95)
  m.shell.quad(
    at(s, l, y + 0.54, -0.012),
    at(s, r, y + 0.54, -0.012),
    at(s, r, y + 0.54, -0.16),
    at(s, l, y + 0.54, -0.16),
    coping,
  )
  face(m.shell, s, mid, y + 0.755, -0.071, w, 0.046, dark)
  face(m.fine, s, mid, y + 0.641, -0.071, w, 0.018, dark)
  const n = Math.ceil(w / 1.67)
  for (let j = 0; j <= n; j++)
    face(m.fine, s, l + 0.039 + ((w - 0.078) * j) / n, y + 0.54, -0.071, 0.039, 0.221, dark)
}

// Shallow iron rails on top of the solid white terrace fronts. The top
// rail stays with the shell, the thinner work stops at the detail radius.
export function rail(m: Model, s: Side, l: number, r: number, y: number) {
  const mid = (l + r) / 2
  face(m.shell, s, mid, y + 1.041, -0.064, r - l, 0.049, dark)
  face(m.fine, s, mid, y + 0.952, -0.064, r - l, 0.021, dark)
  const count = Math.ceil((r - l) / 1.44)
  for (let i = 0; i <= count; i++)
    face(
      i === 0 || i === count ? m.shell : m.fine,
      s,
      l + 0.03 + ((r - l - 0.06) * i) / count,
      y + 0.8,
      -0.067,
      0.035,
      0.258,
      dark,
    )
}

// Width of deployed canvas in metres perpendicular to the wall. The
// flat overhead view constrains the upper outlines, lower stops are inferred.
const sun = [0.28, 1.91, 1.52, 0.17, 1.82, 1.48, 0.28, 1.71, 1.86, 0.24, 1.22, 1.92, 0.3, 1.49, 1.85, 0.65]

export function shade(
  m: Model,
  s: Side,
  l: number,
  r: number,
  y: number,
  reach: number,
  id: number,
  start = -1.77,
  rear = start > 0 ? -0.02 : -2.12,
  stripes = 17,
) {
  const mid = (l + r) / 2
  const top = y + 2.66,
    end = top - (0.265 + 0.052 * (id % 3)) * reach
  const lip = start + reach
  const cloth = id % 3 === 0 ? 0xa7b59c : 0xa2b7b1
  const point = (x: number, front: boolean, raise = 0) => at(s, x, (front ? end : top) + raise, front ? lip : start)
  // Adjacent strips show on both sides of the canvas without z-fighting.
  // A pedestrian sees mostly the underside, including the hanging hem.
  const strips = reach < 0.4 ? 1 : stripes
  const plainHem = strips > 1 && id % 4 !== 1
  if (plainHem) {
    face(m.shell, s, mid, end - 0.15, lip, r - l, 0.15, 0xe7e5d3, 0.76, 0.97)
    face(m.fine, s, mid, end - 0.136, lip + 0.006, r - l, 0.021, cloth)
  }
  for (let i = 0; i < strips; i++) {
    const a = l + ((r - l) * i) / strips,
      b = l + ((r - l) * (i + 1)) / strips
    const color = i % 2 ? 0xe7e5d3 : cloth
    m.shell.quad(point(a, true), point(b, true), point(b, false), point(a, false), color, 1, 1, 0, 0, 0.98, 0.65)
    if (!plainHem) face(m.shell, s, (a + b) / 2, end - 0.15, lip, b - a, 0.15, color, 0.76, 0.97)
  }
  // Carry the cassette back to the wall, even when the arms stream out.
  const size = start - rear + 0.05
  moulding(m.shell, s, mid, top + 0.022, rear + size / 2, r - l + 0.12, 0.126, size, coping)
  if (reach < 0.4) return
  for (const x of [l + 0.09, r - 0.09]) {
    m.fine.quad(point(x, true), point(x, false), point(x, false, -0.065), point(x, true, -0.065), 0x786e60)
  }
  face(m.fine, s, mid, end - 0.038, lip + 0.02, r - l, 0.042, coping)
}

export function planter(m: Model, s: Side, u: number, y: number, id: number, d = -0.49) {
  moulding(m.fine, s, u, y + 0.186, d, 0.76, 0.37, 0.39, id % 2 ? 0xb57a56 : 0xd7cabc)
  moulding(m.fine, s, u, y + 0.376, d, 0.81, 0.066, 0.43, id % 2 ? 0xd39c76 : 0xeee6d2)
  // Tapered blades in a fan, all based inside the trough.
  for (let i = 0; i < 13; i++) {
    const x = u + 0.3 * Math.sin(7 * i),
      a = 2.4 * i + id
    const tip = at(s, x + 0.32 * Math.sin(a), y + 1.07 + 0.32 * Math.sin(i * 4), d + 0.29 * Math.cos(a))
    const b = m.fine
    b.triangle(
      b.vertex(at(s, x - 0.045, y + 0.4, d), 0x414f24),
      b.vertex(at(s, x + 0.045, y + 0.4, d), 0x576835),
      b.vertex(tip, i % 3 ? 0x91a866 : 0x617838),
    )
  }
}

function balcony(m: Model, s: Side, base: number, id: number, l: number, w: number) {
  const r = l + w,
    mid = l + w / 2,
    a = l + 0.225,
    b = r - 0.225
  const depth = -2.1
  for (let floor = 0; floor < 2; floor++) {
    const y = base + floor * storey
    if (!floor) groundGuard(m, s, a, b, y)
    const slab = y + storey,
      head = slab - 0.26
    const p = (u: number, h: number, d = 0) => at(s, u, h, d)
    // Real open loggias inside the collision ring. Shaded returns and
    // soffits keep the glazing in shadow even without a dynamic sun.
    for (const u of [a, b]) {
      const outer = u === a ? l : r
      const foot = floor ? y + 0.812 : y
      face(m.shell, s, (u + outer) / 2, foot, 0, 0.225, head - foot, lime, 0.86, 1)
      const from = u === a ? head : y,
        to = u === a ? y : head
      m.shell.quad(p(u, from), p(u, to), p(u, to, depth), p(u, from, depth), lime, 1, 1, 0, 0, 0.88, 0.41)
    }
    m.shell.quad(p(a, y), p(b, y), p(b, y, depth), p(a, y, depth), 0xcc9d80, 1, 1, 0, 0, 0.89, 0.41)
    m.shell.quad(p(b, head), p(a, head), p(a, head, depth), p(b, head, depth), lime, 1, 1, 0, 0, 0.78, 0.36)
    face(m.shell, s, mid, y, depth, b - a, head - y, lime, 0.61, 0.34)
    const swap = id % 2 ? 1 : -1
    windowBay(m, s, mid + 0.99 * swap, y + 0.07, depth + 0.019, 3.45, 2.31, id + floor)
    windowBay(m, s, mid - 2.03 * swap, y + 0.79, depth + 0.019, 1.41, 1.59, id + floor + 2)
    // Rendered slab edge continues seamlessly into the balcony parapet.
    face(m.shell, s, mid, head, 0, w, slab + 0.812 - head, lime, 0.91, 1)
    m.shell.quad(
      p(r, slab, -0.15),
      p(l, slab, -0.15),
      p(l, slab + 0.812, -0.15),
      p(r, slab + 0.812, -0.15),
      0xe9e5da,
    )
    m.shell.quad(
      p(l, slab + 0.812),
      p(r, slab + 0.812),
      p(r, slab + 0.812, -0.15),
      p(l, slab + 0.812, -0.15),
      coping,
    )
    face(m.fine, s, mid, slab + 0.767, 0.014, w, 0.045, coping)
    face(m.fine, s, mid, head + 0.065, 0.015, w, 0.025, 0xa39d8e)
    rail(m, s, l, r, slab)
    const reach = sun[(id + floor * 7) % 16]
    shade(m, s, a + 0.09, b - 0.09, y, reach, id + floor)
    if ((id + floor * 2) % 3 === 0) planter(m, s, mid + 2.35 * swap, y, id)
  }
}
