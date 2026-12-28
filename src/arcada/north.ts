import { face, moulding } from '../villas/neighbours.ts'
import { at, walls, type Side } from '../villas/plan.ts'
import type { Doorstep } from './steps.ts'
import { rail, shade, planter, groundGuard } from './balcony.ts'
import { type Model, storey, windowBay, coping, lime } from './model.ts'
import { courts, third, fourth } from './plates.ts'
import { deck } from './roof.ts'

const parapet = 0.812
const lastTerrace = [112, 112, 100, 76]
const firstRearWall = [126, 126, 106, 80]
// The Calle 17 end has alternating extended and furled awnings.
const endShades = [
  [0.28, 1.71],
  [1.65, 0.3],
  [0.26, 1.46],
  [1.88, 1.64],
]

// The street view shows the end stacks with continuous dark balcony slots,
// white spandrels and green-striped roller shades. Widths follow the survey.
// Setbacks are measured at the slab, depths behind the piers are inferred.
function loggia(m: Model, s: Side, y: number, level: number, bay: number, id: number) {
  const w = s.w / s.bays,
    l = w * bay,
    r = l + w,
    mid = l + w / 2
  // One angled return at the elbow needs a broader pier to clear the recess.
  const inset = level === 2 && s.id === 44 ? 0.72 : 0.23
  const a = l + inset,
    b = r - inset
  const d = level < 2 ? -1.96 : -1.29
  const head = y + storey - 0.32
  const foot = level === 1 ? y + parapet : y
  const p = (u: number, h: number, z = 0) => at(s, u, h, z)
  for (const u of [a, b]) {
    face(m.shell, s, u + ((u === a ? -1 : 1) * inset) / 2, foot, 0, inset, head - foot, lime, 0.89, 1)
    const low = u === a ? head : y,
      high = u === a ? y : head
    m.shell.quad(p(u, low), p(u, high), p(u, high, d), p(u, low, d), lime, 1, 1, 0, 0, 0.79, 0.38)
  }
  if (!level) groundGuard(m, s, a, b, y)
  // The upper terraces share a full tiled floor with their outer walk.
  if (!level) m.shell.quad(p(a, y), p(b, y), p(b, y, d), p(a, y, d), 0xcd9f7e, 1, 1, 0, 0, 0.9, 0.53)
  m.shell.quad(p(b, head), p(a, head), p(a, head, d), p(b, head, d), lime, 1, 1, 0, 0, 0.76, 0.34)
  face(m.shell, s, mid, head, 0, w, 0.32, lime, 0.84, 1)
  face(m.fine, s, mid, head + 0.058, 0.015, w, 0.024, 0xa79d8b)
  face(m.shell, s, mid, y, d, b - a, head - y, 0xd4cfc1, 0.64, 0.37)
  const left = id % 2 ? 1 : -1
  const wide = b - a > 5.62
  const u = mid + (wide ? 0.93 * left : 0)
  windowBay(m, s, u, y + 0.078, d + 0.018, Math.min(3.38, b - a - 0.63), 2.28, id + level)
  face(m.fine, s, u, y + 0.08, d + 0.073, 0.047, 2.28, coping)
  if (wide) windowBay(m, s, mid - 1.86 * left, y + 0.83, d + 0.018, 1.32, 1.53, id + level + 1)

  const end = s.w > 15
  const reach =
    s.id === lastTerrace[level]
      ? endShades[level][bay]
      : level === 3
        ? [1.89, 1.56, 1.78, 0.23, 1.95, 1.24, 1.74][id % 7]
        : [0, 1.2, 0, 0.27, 0, 1.53, 0.74, 0, 0.18][(id + level * 5) % 9]
  if (end || reach)
    shade(m, s, a + 0.11, b - 0.11, y, reach || 0.25, id + level, -0.19, -0.36, end ? 17 : w < 6 ? 9 : 13)
  if ((end && (id + level) % 3 === 1) || (wide && (id + level) % 8 === 4))
    planter(m, s, mid - left * ((b - a) / 2 - 0.57), y, id, -0.63)
}

// Return lengths measured to the next wall. Negative means from the
// far end. This keeps the guard out of the solid wall where a step ends.
const secondReturns: Partial<Record<number, number>> = {
  0: -1.28,
  6: -0.97,
  10: 1.04,
  16: 0.95,
  22: 0.93,
  28: 1.06,
  34: 1.09,
  40: 1.07,
  44: -0.9,
  50: -1.06,
  56: -0.98,
  62: -0.88,
  68: -0.7,
  74: -0.86,
  80: -0.23,
  124: -1.2,
  136: 1.75,
  170: -2.44,
  178: 4.26,
  186: -2.47,
  192: 8.62,
  194: -10.65,
  196: -9.75,
  198: 0.99,
  206: -3.57,
  208: -12.36,
  210: 0.99,
}
const thirdReturns: Partial<Record<number, number>> = {
  8: 1.16,
  12: 1.46,
  16: 1.5,
  20: 1.43,
  24: 1.43,
  28: 1.4,
  32: -1.72,
  36: -1.6,
  40: -0.33,
  46: -0.4,
  54: 0,
  56: 0,
  64: 0,
  66: -0.98,
  74: -1.67,
  80: -0.76,
  84: -0.78,
  88: -1.1,
  92: -0.48,
  98: -1.42,
}

function rim(m: Model, s: Side, y: number, h: number, length = s.w) {
  if (!length) return
  const l = length < 0 ? s.w + length : 0,
    r = length < 0 ? s.w : length
  const mid = (l + r) / 2
  face(m.shell, s, mid, y, 0, r - l, h, lime, 0.94, 1)
  m.shell.quad(
    at(s, r, y, -0.14),
    at(s, l, y, -0.14),
    at(s, l, y + h, -0.14),
    at(s, r, y + h, -0.14),
    0xdad6c9,
    1,
    1,
    0,
    0,
    0.68,
    1,
  )
  m.shell.quad(at(s, l, y + h, 0), at(s, r, y + h, 0), at(s, r, y + h, -0.14), at(s, l, y + h, -0.14), coping)
  if (h === parapet) rail(m, s, l, r, y)
}

// Parking-side access lies between projecting bedroom stacks. No retail
// on the flats themselves. Group each stair with a shallow concrete visor.
function rearWall(m: Model, s: Side, y: number, level: number, landing: Doorstep) {
  if (s.w < 3.7) return
  const n = Math.round(s.w / 4)
  const entry = !level && s.ux < -0.45 && s.uz > 0 && s.w > 6
  for (let j = 0; j < n; j++) {
    const u = (s.w * (j + 0.5)) / n
    const door = entry && j === Math.floor(n / 2)
    windowBay(
      m,
      s,
      u,
      y + (door ? 0.09 : 1.02),
      0.016,
      door ? 1.89 : 1.46,
      door ? 2.32 : 1.36,
      s.id / 2 + level + j,
      door,
    )
    if (door) {
      moulding(m.shell, s, u, y + 2.61, 0.41, 2.55, 0.17, 0.86, lime)
      landing(s, u, y + 0.09, y + 2.61 - 0.17 / 2)
    }
  }
}

// Paired small flues in rows between the wells and the terrace edge,
// and one short collector bank beside the elbow (IGN PNOA July 2025).
function rooftop(m: Model, s: Side, y: number) {
  for (let i = 0; i < s.bays; i++) {
    const u = (s.w * (i + 0.5)) / s.bays
    for (const d of [-3.8, -7.4]) {
      if (d === -7.4 && s.id === 2 && !i) continue
      moulding(m.shell, s, u, y + 0.31, d, 0.43, 0.62, 0.46, 0xe4dfd3)
      face(m.fine, s, u, y + 0.48, d + 0.24, 0.36, 0.112, 0x4a4641)
      moulding(m.fine, s, u, y + 0.65, d, 0.55, 0.06, 0.58, coping)
    }
  }
  if (s.id === 30) {
    moulding(m.shell, s, s.w / 2, y + 0.105, -5.7, 2.45, 0.21, 1.5, 0x65676a)
    for (const du of [-0.6, 0.6]) moulding(m.fine, s, s.w / 2 + du, y + 0.235, -5.7, 1.14, 0.05, 1.4, 0x354756)
  }
}

export function northWing(m: Model, lower: Side[], base: number, landing: Doorstep) {
  // IGN LiDAR median over the flat roof is about 12.6 m above grade.
  // The five open triangular wells stop on the first suspended slab.
  const shafts = courts.map((p) => walls(p, 7))
  const roof = base + 4 * storey
  for (const well of shafts)
    for (const s of well) {
      face(m.shell, s, s.w / 2, base + storey, 0, s.w, 3 * storey, 0xbab6ae, 0.28, 0.83)
      rim(m, s, roof, 0.34)
    }

  const levels = [lower, lower, walls(third, 7), walls(fourth, 7)]
  for (const [level, ring] of levels.entries()) {
    const y = base + level * storey,
      slab = y + storey
    deck(m.shell, ring, slab, level === 3 ? 0x837f7b : 0xc79579, level ? shafts : [])
    let bay = 0
    for (const s of ring) {
      const mid = s.w / 2
      if (!level) face(m.shell, s, mid, base - 1.55, 0, s.w, 1.55, 0xcecabd, 0.46, 0.81)

      // The southwest tip, elbow and northeast end have double-width spans.
      const front = s.id <= lastTerrace[level] && s.ux > 0.35 && s.uz < -0.39 && s.w > 4.45
      if (front) {
        for (let j = 0; j < s.bays; j++) loggia(m, s, y, level, j, bay++)
        if (level === 3) rooftop(m, s, slab)
      } else {
        face(m.shell, s, mid, y, 0, s.w, storey, lime, 0.8, 1)
        if (s.id === 0 || s.id >= firstRearWall[level] || (level < 2 && s.id === 2))
          rearWall(m, s, y, level, landing)
      }
      if (!level && front) rim(m, s, slab, parapet)
      if (level === 1) {
        if (s.id <= 136) rim(m, s, slab, parapet, secondReturns[s.id])
        else if (s.id in secondReturns || [172, 174, 176, 188, 190].includes(s.id))
          rim(m, s, slab, 0.91, secondReturns[s.id])
      }
      if (level === 2 && s.id >= 2 && s.id <= 102) rim(m, s, slab, parapet, thirdReturns[s.id])
      if (level === 3) rim(m, s, slab, 0.43)
    }
  }
}
