import { lampGlass, type Batch, type Vertex } from './geometry.ts'

export const lime = 0xfffdf7,
  limestone = 0xe1d9c8,
  ochre = 0xda9b2f
export const gold = 0xe5b357,
  iron = 0x29282a,
  bronze = 0x5e4735

function polar(x: number, y: number, z: number, r: number, t: number): Vertex {
  return [x + r * Math.cos(t), y + r * Math.sin(t), z]
}

/** Raised archivolt, also used as a continuous circular moulding on the oculus. */
export function rim(
  m: Batch,
  color: number,
  x: number,
  y: number,
  z: number,
  r: number,
  width: number,
  depth: number,
  full = false,
) {
  const count = full ? 32 : 14
  for (let i = 0; i < count; i++) {
    const da = ((full ? 2 : 1) * Math.PI) / count,
      a = i * da,
      b = a + da
    const inner = polar(x, y, z, r, a),
      next = polar(x, y, z, r, b)
    const outer = polar(x, y, z, r + width, a),
      tip = polar(x, y, z, r + width, b)
    m.quad(color, inner, outer, tip, next)
    m.quad(color, inner, next, polar(x, y, z - depth, r, b), polar(x, y, z - depth, r, a))
    m.quad(color, outer, polar(x, y, z - depth, r + width, a), polar(x, y, z - depth, r + width, b), tip)
  }
}

// Fill the spandrel above the arc on BOTH sides and line its soffit. The
// opening underneath is empty all the way through the wall.
export function arch(m: Batch, x: number, spring: number, r: number, cap: number, depth: number) {
  for (let i = 0; i < 14; i++) {
    const a = (Math.PI * i) / 14,
      b = (Math.PI * (i + 1)) / 14
    const p = polar(x, spring, 0, r, a),
      q = polar(x, spring, 0, r, b)
    const u = polar(x, spring, -depth, r, a),
      v = polar(x, spring, -depth, r, b)
    m.quad(lime, q, p, [p[0], cap, 0], [q[0], cap, 0])
    m.quad(limestone, u, v, [v[0], cap, -depth], [u[0], cap, -depth])
    m.quad(0xd7c9b5, p, q, v, u)
  }
}

export function roundel(m: Batch, color: number, x: number, y: number, z: number, r: number, full = false) {
  for (let i = 0; i < (full ? 32 : 16); i++) {
    m.tri(color, [x, y, z], polar(x, y, z, r, (i * Math.PI) / 16), polar(x, y, z, r, ((i + 1) * Math.PI) / 16))
  }
}

export function windowBay(
  m: Batch,
  x: number,
  z: number,
  base: number,
  spring: number,
  r: number,
  frame: number,
  niche = false,
) {
  const h = spring - base,
    mid = base + h / 2
  const pane = niche ? 0xc4bdad : 0x27333e
  m.box(pane, x, mid, z + 0.006, r * 2, h, 0.018)
  roundel(m, niche ? 0xaca692 : 0x21272e, x, spring, z + 0.015, r)
  rim(m, frame, x, spring, z + 0.125, r, 0.12, 0.135)
  for (const s of [-1, 1]) m.box(frame, x + s * (r + 0.06), mid, z + 0.057, 0.12, h, 0.136)
  m.box(limestone, x, base - 0.044, z + 0.07, 2 * r + 0.39, 0.114, 0.23)
  if (niche) return
  // Deep reveal, amber and blue panes, central timber transom and grille.
  for (let i = -2; i <= 2; i++) {
    const px = x + r * 0.375 * i
    const top = spring + r * Math.sqrt(1 - (i * 0.375) ** 2)
    m.box(iron, px, (base + top) / 2, z + 0.078, 0.027, top - base, 0.032)
  }
  for (let i = 1; i <= 4; i++) {
    m.box(bronze, x, base + (i * h) / 4, z + 0.051, r * 2, 0.045, 0.044)
    for (const s of [-1, 1]) {
      m.box(
        i % 2 ? 0x423938 : 0x424b52,
        x + s * 0.5 * r,
        base + ((i - 0.5) * h) / 4,
        z + 0.021,
        r * 0.84,
        h / 4 - 0.14,
        0.008,
      )
    }
  }
  m.box(bronze, x, mid, z + 0.05, 0.08, h, 0.051)
}

export function gate(m: Batch, x: number, base: number) {
  const z = -0.235,
    kick = base + 1.03,
    top = 5.11
  for (const s of [-1, 1]) {
    const cx = x + s * 0.59
    m.box(iron, cx, base + 0.515, z, 1.16, 1.03, 0.073)
    m.box(0x3a3a3e, cx, base + 0.52, z + 0.042, 1.03, 0.862, 0.02)
    m.box(iron, cx, base + 0.52, z + 0.061, 0.93, 0.76, 0.023)
    m.box(bronze, x + s * 0.11, kick + 0.24, z + 0.052, 0.055, 0.205, 0.07)
  }
  for (const y of [kick, kick + 0.3, top - 0.24, top]) m.box(iron, x, y, z, 2.4, 0.052, 0.065)
  for (let i = -8; i <= 8; i++) {
    const px = x + i * 0.145,
      w = i % 8 === 0 ? 0.071 : 0.023
    m.box(iron, px, (kick + top) / 2, z, w, top - kick, 0.036)
    if (i % 2 === 0) m.tube(iron, [px, top, z], [px, top + 0.15, z], 0.046, 4, 0.004)
  }
}

export function lantern(m: Batch, x: number, y: number) {
  m.box(iron, x, y + 0.39, 0.18, 0.11, 0.34, 0.086)
  m.tube(iron, [x, y + 0.53, 0.18], [x, y + 0.53, 0.66], 0.035, 5)
  m.tube(iron, [x, y + 0.04, 0.18], [x, y + 0.53, 0.55], 0.026, 5)
  const point = (h: number): Vertex => [x, y + h, 0.62]
  m.tube(iron, point(-0.41), point(-0.24), 0.042, 4, 0.195)
  m.tube(lampGlass, point(-0.24), point(0.17), 0.162, 4, 0.231)
  m.tube(iron, point(0.17), point(0.34), 0.277, 4, 0.057)
  m.tube(iron, point(0.34), point(0.54), 0.036, 5)
  for (const [dx, dz] of [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ]) {
    m.tube(
      iron,
      [x + dx * 0.16, y - 0.25, 0.62 + dz * 0.16],
      [x + dx * 0.235, y + 0.18, 0.62 + dz * 0.235],
      0.024,
      4,
    )
  }
}
