import type { Batch } from '../world/batch.ts'
import { bar, frame, tri, type P, type Site } from './site.ts'

// Two six-metre modules at the back of the Calle 10 works. Local +u runs
// west along the frontage and +d looks out towards the service approach.
const angle = Math.PI - 0.1
const at = frame(-17.2, -88.2, angle)
function point(u: number, d: number): P {
  const [x, , z] = at(u, 0, d)
  return [x, z]
}

const enamel = 0xf4efe0,
  zinc = 0xa3aaa5,
  steel = 0x46545a
function box(
  b: Batch,
  u: number,
  y: number,
  d: number,
  w: number,
  h: number,
  depth: number,
  tint: number,
  bottom = false,
) {
  b.box(...at(u, y, d), w, h, depth, tint, Math.cos(angle), Math.sin(angle), bottom)
}

function panel(b: Batch, u: number, y: number, d: number, w: number, h: number, tint: number, light = 1) {
  const l = u - w / 2,
    r = u + w / 2
  b.quad(at(l, y, d), at(r, y, d), at(r, y + h, d), at(l, y + h, d), tint, 1, 1, 0, 0, light, 1)
}

function windowBay(site: Site, u: number, y: number, slats: number) {
  const { main, fine } = site
  // Overlapping sliders in two tracks, with a deep roller box casting shade.
  box(main, u, y + 0.595, 1.335, 1.68, 1.19, 0.05, steel)
  for (const side of [-1, 1]) {
    const x = u + side * 0.39
    panel(main, x, y + 0.055, 1.374 + side * 0.006, 0.758, 1.065, side < 0 ? 0x547582 : 0x496069, 0.32)
    box(fine, u + side * 0.795, y + 0.59, 1.393, 0.047, 1.16, 0.095, enamel)
    panel(fine, u + side * 0.048, y + 0.39, 1.416, 0.027, 0.18, 0x202d33)
  }
  panel(main, u, y + 0.033, 1.395, 0.05, 1.09, 0xd7d9cb)
  box(main, u, y, 1.386, 1.76, 0.065, 0.175, 0xd2cec0, true)
  box(main, u, y + 1.21, 1.405, 1.79, 0.175, 0.236, enamel, true)
  for (let i = 0; i < slats; i++) {
    const h = y + 1.135 - i * 0.083
    fine.quad(
      at(u - 0.775, h - 0.074, 1.46),
      at(u + 0.775, h - 0.074, 1.46),
      at(u + 0.775, h, 1.407),
      at(u - 0.775, h, 1.407),
      0xd7d5c9,
      1,
      1,
      0,
      0,
      1,
      0.63,
    )
  }
}

function doorway(site: Site, y: number) {
  const { main, fine } = site
  const u = 1.12
  box(main, u, y + 1.085, 1.348, 1.12, 2.17, 0.117, steel)
  panel(main, u, y + 0.035, 1.418, 0.98, 2.076, 0xe8e5d7, 0.78)
  panel(main, u, y + 1.15, 1.43, 0.71, 0.76, 0x384952)
  panel(main, u, y + 1.195, 1.44, 0.62, 0.675, 0x55757d, 0.49)
  panel(fine, u, y + 0.065, 1.43, 0.92, 0.19, zinc)
  box(fine, u + 0.38, y + 0.995, 1.47, 0.052, 0.2, 0.096, steel)
  box(fine, u + 0.321, y + 1.04, 1.516, 0.176, 0.032, 0.038, 0xced1c2, true)
  for (const h of [0.25, 1.83]) box(fine, u - 0.51, y + h, 1.424, 0.039, 0.16, 0.057, zinc)

  // A folded zinc rain hood on triangular brackets, like the temporary
  // cover at the works gate. The folds project above the fascia.
  for (const side of [-1, 1]) {
    const x = u + side * 0.736
    bar(main, at(x, y + 1.97, 1.32), at(x, y + 2.208, 1.94), 0.052, steel)
    bar(main, at(x, y + 2.32, 1.32), at(x, y + 2.195, 2.38), 0.069, zinc)
  }
  box(main, u, y + 2.185, 2.35, 1.76, 0.086, 0.057, 0xaeb5ad, true)
  for (let i = 0; i < 24; i++) {
    const end = (k: number, d: number) => at(u + (k - 12) * 0.074, y + 2.49 - 0.117 * d + 0.035 * (k % 2), d)
    main.quad(end(i, 1.32), end(i + 1, 1.32), end(i + 1, 2.416), end(i, 2.416), i % 2 ? 0xc3c7bd : enamel)
  }
  box(fine, 2.294, y + 1.523, 1.364, 0.95, 0.286, 0.094, 0xa67b4e)
  site.sign(3, at, 2.294, y + 1.411, 1.422, 0.894)

  // Short stacked timber bearers and separate ochre treads.
  for (const side of [-1, 1]) {
    const x = u + side * 0.543
    const foot = site.ground(...point(x, 2.17)) - 0.06
    box(main, x, (foot + y - 0.104) / 2, 1.76, 0.126, y - 0.104 - foot, 0.866, 0x755331)
    box(main, x, (foot + y - 0.285) / 2, 2.374, 0.126, y - 0.285 - foot, 0.354, 0x755331)
  }
  for (let i = 0; i < 6; i++) {
    const d = 1.542 + i * 0.182,
      h = y - (i < 4 ? 0.063 : 0.244)
    box(main, u, h, d, 1.37, 0.087, 0.175, i % 3 === 0 ? 0xb67737 : 0xcc903f)
    for (const side of [-1, 1]) panel(fine, u + side * 0.543, h - 0.017, d + 0.09, 0.025, 0.025, steel)
  }
  site.barrier(point(u - 0.43, 2.25), point(u + 0.43, 2.25), 0.32)
}

// A slack windbreak, with a reinforced hem and capped stakes either side
// of the gap for the steps. Grade the bottom edge separately from the top.
function skirt(site: Site, left: number, right: number, bays: number) {
  const { main, fine } = site
  const d = 2.04
  const spacing = (right - left) / bays
  for (let i = 0; i <= bays; i++) {
    const u = left + spacing * i,
      ground = site.ground(...point(u, d))
    box(main, u, ground + 0.49, d, 0.039, 1.08, 0.039, 0x394757)
    box(fine, u, ground + 1.032, d, 0.071, 0.077, 0.071, 0xe0c349)
    if (i === bays) break
    const end = site.ground(...point(u + spacing, d))
    const section = (t: number, level: number, offset = 0) => {
      const sag = 4 * t * (1 - t)
      const bottom = 0.12 - 0.051 * sag
      const top = 0.978 - (i % 2 ? 0.14 : 0.097) * sag
      return at(
        u + t * spacing,
        ground + t * (end - ground) + bottom + level * (top - bottom),
        d + 0.022 + sag * 0.082 + offset,
      )
    }
    for (let j = 0; j < 4; j++) {
      const a = j / 4,
        b = (j + 1) / 4
      main.quad(section(a, 0), section(b, 0), section(b, 1), section(a, 1), 0x386991, 1, 1, 0, 0, 0.47, 0.96)
      fine.quad(
        section(a, 0.95, 0.008),
        section(b, 0.95, 0.008),
        section(b, 1, 0.008),
        section(a, 1, 0.008),
        0x7295a8,
      )
      fine.quad(
        section(a, 0.42 - a * 0.19, 0.008),
        section(b, 0.42 - b * 0.19, 0.008),
        section(b, 0.48 - b * 0.19, 0.008),
        section(a, 0.48 - a * 0.19, 0.008),
        0x365a79,
      )
    }
  }
  site.barrier(point(left, d), point(right, d), 0.14)
}

// Portable precast barriers with splayed feet, fork pockets and red reflectors.
function concrete(site: Site, u: number, d: number, turn: number) {
  const [x, z] = point(u, d)
  const f = frame(x, z, angle + turn)
  const end = (s: number): P => {
    const [a, , b] = f(s, 0, 0)
    return [a, b]
  }
  const y = site.ground(...end(-1)),
    rise = (site.ground(...end(1)) - y) / 2
  const p = (s: number, h: number, w: number) => f(s, y + rise * (s + 1) + h, w)
  const profile = [
    [-0.055, 0.285],
    [0.135, 0.285],
    [0.32, 0.145],
    [0.766, 0.092],
    [0.766, -0.092],
    [0.32, -0.145],
    [0.135, -0.285],
    [-0.055, -0.285],
  ]
  const { main, fine } = site
  for (let i = 1; i < profile.length; i++) {
    const [a, b] = profile[i - 1],
      [c, e] = profile[i]
    main.quad(p(-1, a, b), p(1, a, b), p(1, c, e), p(-1, c, e), 0xc3bdac, 1, 1, 0, 0, 0.78, 0.94)
    for (const s of [-1, 1]) tri(main, p(s, 0.28, 0), p(s, a, b), p(s, c, e), 0xb0a99b)
  }
  for (const s of [-1, 1]) {
    tri(main, p(s, 0.28, 0), p(s, -0.055, 0.285), p(s, -0.055, -0.285), 0xb0a99b)
    const a = s * 0.46,
      b = s * 0.82
    fine.quad(
      p(a - 0.105, 0.003, 0.292),
      p(a + 0.105, 0.003, 0.292),
      p(a + 0.105, 0.094, 0.292),
      p(a - 0.105, 0.094, 0.292),
      steel,
    )
    main.quad(
      p(b - 0.084, 0.51, 0.13),
      p(b + 0.084, 0.51, 0.13),
      p(b + 0.084, 0.691, 0.111),
      p(b - 0.084, 0.691, 0.111),
      0xc4532d,
    )
  }
  site.barrier(end(-0.79), end(0.79), 0.34)
}

export function workCabin(site: Site) {
  const { lime, main, fine } = site
  const y = site.ground(...point(0, 0)) + 0.36
  for (const s of [-1, 1]) {
    const u = 3.03 * s
    box(lime, u, y + 1.264, 0, 6.04, 2.528, 2.64, s < 0 ? 0xf3eedb : 0xece7d6)
    box(main, u, y - 0.076, 0, 6.048, 0.164, 2.708, 0x687278, true)
    box(main, u, y + 2.574, 0, 6.054, 0.181, 2.784, enamel, true)
    box(main, u, y + 2.67, 0, 5.95, 0.035, 2.645, 0xb3b8b0)
    for (const side of [-1, 1]) {
      const x = u + side * 2.947
      for (const face of [-1, 1]) {
        box(main, x, y + 1.24, face * 1.297, 0.134, 2.53, 0.14, 0xe0ddce)
        const foot = site.ground(...point(x, face * 1.13)) - 0.064
        box(main, x, (y + foot - 0.145) / 2, face * 1.13, 0.154, y - foot - 0.145, 0.268, 0x827e72)
        panel(fine, x, y + 2.533, face * 1.402, 0.081, 0.06, steel)
      }
    }
    // Raised folded seams catch alternate strips of daylight.
    for (let i = 1; i < 30; i++) {
      const x = u - 3 + i * 0.2
      const rib = (q: number, h: number) => at(x + q * 0.034, y + h, 1.32 + (q === 0 ? 0.025 : 0))
      for (const q of [-1, 1])
        fine.quad(rib(q, 0), rib(0, 0), rib(0, 2.49), rib(q, 2.49), q < 0 ? 0xb9b6a8 : enamel)
      if (i % 2) panel(fine, x, y, -1.327, 0.033, 2.49, 0xbdb9ad)
    }
    for (let i = -6; i <= 6; i++) {
      const rib = (q: number, h: number) => at(s * (6.05 + (q === 0 ? 0.026 : 0)), y + h, i * 0.19 + q * 0.038)
      for (const q of [-1, 1])
        fine.quad(rib(q, 0), rib(0, 0), rib(0, 2.49), rib(q, 2.49), q < 0 ? 0xb9b6a8 : enamel)
    }
  }
  box(main, 0, y + 1.26, 0, 0.03, 2.79, 2.667, steel)
  // Small barred high light on the return, facing the western yard.
  box(main, 6.075, y + 1.85, 0, 0.083, 0.64, 1.19, steel)
  for (let i = -3; i <= 3; i++) box(fine, 6.14, y + 1.85, i * 0.16, 0.049, 0.69, 0.031, enamel)
  for (const h of [1.52, 2.18]) box(main, 6.11, y + h, 0, 0.122, 0.055, 1.24, enamel)

  // A work light tilted down from the fascia above the notice.
  bar(main, at(2.31, y + 2.61, 1.343), at(2.31, y + 2.865, 1.47), 0.064, steel)
  box(main, 2.31, y + 2.894, 1.46, 0.434, 0.267, 0.109, 0x2f3c40, true)
  fine.quad(
    at(2.133, y + 2.795, 1.525),
    at(2.487, y + 2.795, 1.525),
    at(2.487, y + 2.992, 1.58),
    at(2.133, y + 2.992, 1.58),
    0xe6dfc4,
  )
  for (const u of [2.117, 2.503]) bar(fine, at(u, y + 2.791, 1.515), at(u, y + 3.012, 1.576), 0.036, steel)
  for (const d of [-0.96, 0, 0.96]) site.barrier(point(-5.69, d), point(5.69, d), 0.55)
  windowBay(site, -4.52, y + 0.896, 3)
  windowBay(site, -1.72, y + 0.896, 9)
  windowBay(site, 4.33, y + 0.896, 5)
  doorway(site, y)
  skirt(site, -6.15, 0.16, 4)
  skirt(site, 2.08, 6.15, 3)
  concrete(site, -6.68, 2.91, 0.13)
  concrete(site, 6.74, 3.03, -0.21)
}
