import { frame, type Site } from '../heritage/site.ts'
import { TAU } from '../math.ts'
import { porch } from './roofs.ts'
import { emitBulb, emitSpill } from './shade.ts'
import { angle } from './site.ts'

// The small bronze beside the reflecting pool reads as a dark, curved
// silhouette in the photographs. The exact casting is an interpretation.
function bronze(site: Site) {
  const x = -5.8,
    z = -0.58,
    y = site.ground(x, z)
  const m = site.fine
  const base = frame(x, z, 0.42)
  m.cylinder(x, y - 0.09, z, 0.204, 0.171, 0.49, 10, 0x665849)
  m.cylinder(x, y + 0.39, z, 0.184, 0.184, 0.04, 12, 0xaca189)
  site.solid(x, z, 0.182)

  // A tapered sweep with shared normals, curled back over the plinth.
  // Each cross section lies perpendicular to the local tangent.
  const sections = [
    [-0.06, 0.42, 0.093],
    [0.025, 0.504, 0.081],
    [0.14, 0.546, 0.067],
    [0.212, 0.637, 0.065],
    [0.231, 0.763, 0.068],
    [0.209, 0.885, 0.055],
    [0.153, 0.927, 0.045],
    [0.074, 0.923, 0.037],
    [0.018, 0.864, 0.031],
    [-0.06, 0.798, 0.027],
    [-0.178, 0.775, 0.018],
    [-0.223, 0.794, 0.006],
  ]
  const sides = 8
  let last = 0
  for (const [i, [u, h, r]] of sections.entries()) {
    const [a, b] = sections[Math.max(i - 1, 0)]
    const [c, d] = sections[Math.min(i + 1, sections.length - 1)]
    const l = Math.hypot(c - a, d - b)
    for (let j = 0; j < sides; j++) {
      const angle = (j * TAU) / sides,
        s = Math.sin(angle),
        t = Math.cos(angle)
      const pt = base(u - ((d - b) * t * r) / l, y + h + ((c - a) * t * r) / l, s * r * 1.21)
      last = m.vertex(pt, j === 5 ? 0x536758 : 0x615041, 0, 0, 0.92 + 0.32 * s + 0.36 * t)
      if (i) {
        const next = j === sides - 1 ? last - j : last + 1
        m.triangle(last - sides, next - sides, next)
        m.triangle(last - sides, next, last)
      }
    }
    if (i === sections.length - 1) for (let j = 1; j < sides - 1; j++) m.triangle(last - j - 1, last - j, last)
  }
  const [a, b, c] = base(0.022, y + 0.943, 0.011)
  m.cylinder(a, b - 0.063, c, 0.029, 0.066, 0.056, 8, 0x6a5b45, false)
  m.cylinder(a, b - 0.007, c, 0.066, 0.057, 0.045, 8, 0x827356, false)
  m.cylinder(a, b + 0.038, c, 0.057, 0.022, 0.022, 8, 0x968562)
}

// The pavement shader supplies the soil and a flush stone edge at distance.
// Match its Calle 16 tangent, which differs slightly from the garden wall.
function palmSurrounds(site: Site) {
  const turn = Math.atan2(-0.59326, 0.80501) - angle
  for (const z of [2.5, 14.6, 25.35]) {
    const point = frame(5.1, z, turn)
    function rim(r: number, rise: number) {
      return [point(-r, 0, -r), point(-r, 0, r), point(r, 0, r), point(r, 0, -r)].map((p) => {
        p[1] = site.ground(p[0], p[2]) + rise
        return p
      })
    }
    // Bury both lips in the sloping pavement. Leave the shaded earth
    // visible between the dark iron liner and the flared trunk.
    const foot = rim(0.43, -0.003),
      bevel = rim(0.417, 0.014),
      stone = rim(0.38, 0.014),
      iron = rim(0.35, -0.003)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      site.fine.quad(foot[i], foot[j], bevel[j], bevel[i], 0x88745f, 1, 1, 0, 0, 0.6, 1.14)
      site.fine.quad(bevel[i], bevel[j], stone[j], stone[i], i % 2 ? 0x897967 : 0x82725e, 1, 1, 0, 0, 1.08, 0.81)
      site.fine.quad(stone[i], stone[j], iron[j], iron[i], 0x514e46, 1, 1, 0, 0, 1.2, 0.34)
    }
  }
}

export function forecourt(site: Site, y: number) {
  bronze(site)
  palmSurrounds(site)
  for (const side of [-1, 1]) {
    // Pool lamps are set into the water beside the planters. A low soft
    // bounce reaches the return wall and the mouth of the timber bridge.
    const point = (u: number, z: number) => porch(side * u, y + 0.076, z)
    const [x, h, z] = point(2.15, 2.17)
    site.fine.cylinder(x, h - 0.026, z, 0.048, 0.048, 0.034, 8, 0xffe2b1)
    emitBulb(site, x, h + 0.014, z, 0.48)
    emitSpill(site, point(1.48, 1.38), point(2.96, 1.38), point(2.96, 2.93), point(1.48, 2.93), 0xffc988, 0.21)
    const face = (d: number, h: number) => porch(side * 1.884, y + h, d)
    emitSpill(site, face(0.07, 0.37), face(0.59, 0.37), face(0.59, 3.48), face(0.07, 3.48), 0xffcc8b, 0.39)
    const foot = (d: number, h: number) => porch(side * 0.951, y + h, d)
    emitSpill(site, foot(0.14, 0.02), foot(4.33, 0.02), foot(4.33, 0.114), foot(0.14, 0.114), 0xffad60, 0.89)
  }
  // Reflect warm light up the white wall in the planting recess.
  const wall = (x: number, h: number): [number, number, number] => [x, y + h, -0.012]
  emitSpill(site, wall(-9.02, 0.05), wall(-6.02, 0.05), wall(-6.02, 3.92), wall(-9.02, 3.92), 0xffc57d, 0.28)
  // The lamp behind the small tree catches the return. Keep the wash
  // between the corner and window so no light floats across the glass.
  emitSpill(site, wall(-2.58, 0.16), wall(-0.04, 0.16), wall(-0.04, 3.73), wall(-2.58, 3.73), 0xffcb87, 0.24)
}
