import type { V } from '../world/batch.ts'
import { courtVines } from './court-vines.ts'
import { finish, type Work } from './finishes.ts'
import type { Palette } from './layout.ts'

type Local = (u: number, h: number, d: number) => V
const iron = 0x36302b
const walnut = 0x603923
const half = 0.56
// Seat the leaf just inside the reveal to avoid hairline gaps after world-space Float32 rounding.
const leaf = half + 0.005

// A ribbon of flat stock. The open spaces above the transom look into the court.
function hoop(m: Work, p: Local, x: number, y: number, r: number, width: number, arc: number, steps: number) {
  const at = (i: number, radius: number) => {
    const a = (arc * i) / steps
    return p(x + radius * Math.cos(a), y + radius * Math.sin(a), arc > Math.PI ? 0.096 : 0.09)
  }
  for (let i = 0; i < steps; i++) m.quad(at(i, r - width), at(i, r), at(i + 1, r), at(i + 1, r - width), iron)
}

function fanlight(m: Work, p: Local, fine: boolean) {
  const base = 2.05
  if (!fine) {
    hoop(m, p, 0, base, half, 0.018, Math.PI, 20)
    hoop(m, p, 0, base, 0.124, 0.016, Math.PI, 12)
  }
  for (let i = 1; i < 14; i++) {
    const a = (i * Math.PI) / 14
    const tip = (r: number, w: number) =>
      p(r * Math.cos(a) - w * Math.sin(a), base + r * Math.sin(a) + w * Math.cos(a), fine ? 0.088 : 0.083)
    if (!fine) m.quad(tip(0.115, -0.006), tip(0.55, -0.006), tip(0.55, 0.006), tip(0.115, 0.006), iron)
    else m.quad(tip(0.454, 0), tip(0.49, -0.016), tip(0.539, 0), tip(0.49, 0.016), 0x584739)
  }
  if (fine)
    for (const side of [-1, 1]) {
      hoop(m, p, side * 0.45, 2.53, 0.1, 0.009, 2 * Math.PI, 14)
      hoop(m, p, side * 0.505, 2.395, 0.055, 0.009, 2 * Math.PI, 10)
    }
}

// Mitred raised fields. A dark quirk follows the bevel around each panel.
function panel(m: Work, p: Local, u: number, y: number, w: number, h: number) {
  const corner = (i: number, inset: number, d: number) =>
    p(u + (i === 0 || i === 3 ? -1 : 1) * (w / 2 - inset), y + (i < 2 ? -1 : 1) * (h / 2 - inset), d)
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    m.quad(corner(i, 0, 0.08), corner(j, 0, 0.08), corner(j, 0.012, 0.09), corner(i, 0.012, 0.09), 0x402418)
    m.quad(
      corner(i, 0.012, 0.09),
      corner(j, 0.012, 0.09),
      corner(j, 0.03, 0.105),
      corner(i, 0.03, 0.105),
      i === 2 ? 0xba7848 : 0x865034,
    )
  }
  const face = (i: number) => corner(i, 0.03, 0.105)
  m.face(face(0), face(1), face(2), face(3), 0xa76942, finish.timber, 0.054, 0.004, 0.74)
}

function lantern(m: Work, p: Local, u: number, y: number, d: number, clay: boolean) {
  const metal = clay ? 0xb7693e : iron
  const foot = clay ? 0.084 : 0.071,
    top = clay ? 0.094 : 0.089
  const corner = (i: number, r: number, h: number) =>
    p(u + (i % 4 === 0 || i % 4 === 3 ? -r : r), y + h, d + (i % 4 < 2 ? r : -r))
  for (let i = 0; i < 4; i++) {
    const edge = (t: number, h: number): V => {
      const r = h ? top : foot
      const a = corner(i, r, h),
        b = corner(i + 1, r, h)
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
    }
    const f = clay ? 0.2 : 0.08
    m.glass(edge(f, 0), edge(1 - f, 0), edge(1 - f, 0.236), edge(f, 0.236))
    for (const t of [0, 1 - f]) m.quad(edge(t, 0), edge(t + f, 0), edge(t + f, 0.236), edge(t, 0.236), metal)
    m.quad(
      corner(i, top + 0.024, 0.236),
      corner(i + 1, top + 0.024, 0.236),
      corner(i + 1, 0.021, 0.313),
      corner(i, 0.021, 0.313),
      metal,
    )
  }
  m.cylinder(...p(u, y + 0.31, d), 0.026, 0.009, 0.045, 6, metal)
}

// Both openings are cut into the same 1.85 m stretch of closed wall.
// Keep the iron fan and the arched silhouette in the base layer.
export function courtDoor(m: Work, style: Palette, p: Local, fine: boolean) {
  if (style.court !== 'orchard' && style.court !== 'timber') return
  const orchard = style.court === 'orchard'
  const wall = orchard ? style.wall : style.cap
  const spring = orchard ? 1.65 : 2.54
  const [x, , z] = p(0, 0, 0),
    [xx, , zz] = p(1, 0, 0)
  const box = (u: number, h: number, d: number, w: number, height: number, depth: number, color: number) =>
    m.box(...p(u, h, d), w, height, depth, color, xx - x, zz - z, true)
  // Carry the lintel and its bed moulding along the jamb tops on graded streets.
  const cornice = (low: number, high: number, depth: number, tint: number) => {
    const at = (u: number, h: number, d: number) => p(0.925 * u, h, depth * d)
    for (const side of [-1, 1]) {
      m.quad(at(-1, low, side), at(1, low, side), at(1, high, side), at(-1, high, side), tint)
      m.quad(at(side, low, -1), at(side, low, 1), at(side, high, 1), at(side, high, -1), tint)
    }
    for (const h of [low, high]) m.quad(at(-1, h, -1), at(1, h, -1), at(1, h, 1), at(-1, h, 1), tint)
  }
  const wood = orchard ? 0x685044 : 0x895133
  for (const side of [-1, 1]) {
    const u = side * 0.7425
    if (!fine) {
      const high = orchard ? spring : 2.87
      const left = u - 0.1825,
        right = u + 0.1825
      for (const d of [-0.18, 0.18])
        m.face(
          p(left, -0.14, d),
          p(right, -0.14, d),
          p(right, high, d),
          p(left, high, d),
          wall,
          finish.lime,
          0.16,
          side * 0.2,
          0.56,
        )
      for (const edge of [half, 0.925]) {
        const at = (h: number, d: number) => p(edge * side, h, d)
        const top = edge === half ? spring : high
        m.quad(at(-0.14, -0.18), at(-0.14, 0.18), at(top, 0.18), at(top, -0.18), wall)
      }
      continue
    }
    box(side * 0.539, (spring - 0.14) / 2, 0.063, 0.054, spring + 0.14, 0.11, orchard ? 0x45352b : walnut)
    if (!orchard) {
      box(u, 2.52, 0, 0.359, 0.064, 0.428, 0xedbf92)
      box(u, 2.465, 0, 0.359, 0.045, 0.398, wall)
      const jewel = (du: number, h: number) => p(u + du, 2.36 + h, 0.19)
      m.quad(jewel(0, -0.043), jewel(0.043, 0), jewel(0, 0.043), jewel(-0.043, 0), 0x68877c)
    }
    if (!orchard || side === -1) {
      const y = orchard ? 1.49 : 1.992
      const d = orchard ? 0.254 : 0.315
      lantern(m, p, u, y, d, orchard)
      box(u, y - 0.014, d, 0.19, 0.034, 0.19, orchard ? 0xae623d : iron)
      if (!orchard) {
        box(u, y - 0.158, 0.199, 0.054, 0.32, 0.041, iron)
        m.quad(
          p(u, y - 0.22, 0.205),
          p(u, y - 0.192, 0.205),
          p(u, y - 0.02, d + 0.038),
          p(u, y - 0.02, d + 0.065),
          iron,
        )
        box(u, y - 0.042, 0.264, 0.027, 0.025, 0.151, iron)
      }
    }
  }

  // The same spring points join the planks, reveal and render so the
  // arched head stays watertight from either side, even on a slope.
  const steps = 16
  const arch = (i: number, r: number, d: number) => {
    const a = (i * Math.PI) / steps
    return p(-r * Math.cos(a), spring + (orchard ? r : 0.122) * Math.sin(a), d)
  }
  for (let i = 0; i < steps; i++) {
    const j = i + 1
    const outer = (k: number, d: number) =>
      orchard ? arch(k, 0.925, d) : p(-half * Math.cos((k * Math.PI) / steps), 2.87, d)
    if (!fine) {
      for (const d of [0.18, -0.18]) m.quad(arch(i, half, d), arch(j, half, d), outer(j, d), outer(i, d), wall)
      m.quad(
        arch(i, half, -0.18),
        arch(j, half, -0.18),
        arch(j, half, 0.18),
        arch(i, half, 0.18),
        orchard ? 0x9b4e31 : 0xdba375,
      )
      if (orchard) {
        m.quad(outer(i, 0.18), outer(j, 0.18), outer(j, -0.18), outer(i, -0.18), style.cap)
        const left = -leaf * Math.cos((i * Math.PI) / steps),
          right = -leaf * Math.cos((j * Math.PI) / steps)
        m.face(
          p(left, -0.14, 0.08),
          p(right, -0.14, 0.08),
          arch(j, leaf, 0.08),
          arch(i, leaf, 0.08),
          wood,
          finish.timber,
          (right - left) / 1.86,
          left / 1.86,
          0.54,
        )
      }
    } else if (orchard) {
      m.quad(arch(i, 0.512, 0.118), arch(j, 0.512, 0.118), arch(j, half, 0.118), arch(i, half, 0.118), 0x45352b)
      m.quad(arch(i, 0.512, 0.08), arch(j, 0.512, 0.08), arch(j, 0.512, 0.118), arch(i, 0.512, 0.118), 0x362922)
      const fired = [0xb95f39, 0xd47d4d, 0xbc6d49, 0xc66a41][i % 4]
      m.quad(arch(i, 0.885, 0.212), arch(j, 0.885, 0.212), arch(j, 0.925, 0.212), arch(i, 0.925, 0.212), fired)
      m.quad(arch(i, 0.885, 0.18), arch(j, 0.885, 0.18), arch(j, 0.885, 0.212), arch(i, 0.885, 0.212), 0x8e492c)
      m.quad(arch(i, 0.925, 0.212), arch(j, 0.925, 0.212), arch(j, 0.925, 0.18), arch(i, 0.925, 0.18), fired)
    }
  }
  if (!orchard) {
    fanlight(m, p, fine)
    if (!fine) {
      m.face(
        p(-leaf, -0.14, 0.08),
        p(leaf, -0.14, 0.08),
        p(leaf, 2.05, 0.08),
        p(-leaf, 2.05, 0.08),
        wood,
        finish.timber,
        0.3125,
        0,
        0.55,
      )
      box(0, 2.027, 0.054, 1.12, 0.064, 0.116, walnut)
      cornice(2.87, 2.933, 0.238, wall)
    } else {
      box(0, 2.635, 0.072, 0.034, 0.086, 0.044, iron)
      cornice(2.807, 2.851, 0.205, 0xeab384)
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) panel(m, p, side * 0.423, 0.352 + i * 0.462, 0.127, 0.383)
        for (let i = 0; i < 2; i++) panel(m, p, side * 0.23, 0.697 + i * 0.68, 0.138, 0.604)
        for (const h of [0.244, 1.837]) panel(m, p, side * 0.151, h, 0.266, 0.15)
      }
      for (const h of [0.528, 1.026, 1.524]) panel(m, p, 0, h, 0.235, 0.412)
    }
  }
  if (!fine) return
  courtVines(m, style, p)
  box(0, -0.036, 0.035, 1.12, 0.136, 0.37, 0xc8ae92)
  box(0, 0.078, 0.094, 1.02, 0.086, 0.038, orchard ? 0x493931 : walnut)
  const knob = orchard ? 0.395 : 0
  box(knob, 1.033, 0.103, 0.065, 0.097, 0.052, iron)
  m.cylinder(...p(knob, 1.018, 0.148), 0.028, 0.033, 0.047, 8, 0xad8651)
  if (orchard)
    for (const h of [0.32, 1.46]) {
      box(-0.406, h, 0.093, 0.225, 0.039, 0.021, iron)
      box(-0.511, h, 0.112, 0.028, 0.115, 0.032, iron)
      const stud = (u: number, y: number) => p(-0.294 + u, h + y, 0.108)
      m.quad(stud(-0.042, 0), stud(0, -0.034), stud(0.042, 0), stud(0, 0.034), iron)
    }
}
