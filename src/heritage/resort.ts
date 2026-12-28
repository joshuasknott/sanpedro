import { random } from '../math.ts'
import type { Batch, V } from '../world/batch.ts'
import { arch, bar, frame, tri } from './site.ts'
import type { Frame, P, Site } from './site.ts'
import { threshold } from './threshold.ts'
import { northernWorks } from './northern.ts'
import { workCabin } from './workCabin.ts'

const chalk = 0xeee3d2,
  sand = 0xd5bca0,
  edge = 0xfff4de,
  shutter = 0x4a4740
const slab = 0xb5ada1,
  zinc = 0x999d9c,
  rail = 0x3d4947,
  rescue = 0xdf6a29

function block(
  b: Batch,
  f: Frame,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  tint: number,
  closed = false,
) {
  const p = f(x, y, z),
    q = f(x + 1, y, z)
  b.box(p[0], y, p[2], w, h, d, tint, q[0] - p[0], q[2] - p[2], closed)
}

// Thin trim and glazing never show a back face against the building.
// Preserve depth on the slab, reveals, parapets and projecting railings.
function panel(b: Batch, f: Frame, x: number, y: number, z: number, w: number, h: number, tint: number) {
  const u = x - w / 2,
    v = x + w / 2
  b.quad(f(u, y - h / 2, z), f(v, y - h / 2, z), f(v, y + h / 2, z), f(u, y + h / 2, z), tint, 1, 1, 0, 0, 0.87, 1)
}

function scaffold(site: Site, f: Frame, start: number, end: number, z: number, base: number, top: number) {
  const { main, fine, veil } = site
  const bays = Math.ceil((end - start) / 2.9),
    w = (end - start) / bays
  for (let i = 0; i <= bays; i++) {
    const x = start + i * w
    const foot = f(x, 0, z)
    const y = site.ground(foot[0], foot[2])
    block(main, f, x, (y + top) / 2, z, 0.055, top - y + 0.15, 0.055, zinc)
    block(fine, f, x, y + 0.06, z, 0.29, 0.14, 0.25, slab)
    if (i === bays) break
    if (i % 3 === 0)
      for (let j = 0; j < Math.floor((top - base) / 2.9); j++) {
        const a = base + 2.9 * j
        bar(fine, f(x, a, z + 0.04), f(x + w, a + 2.9, z + 0.04), 0.046, 0xbcc2bc)
        bar(fine, f(x + w, a, z + 0.04), f(x, a + 2.9, z + 0.04), 0.046, 0xbcc2bc)
      }
    // Individual tied sheets, with an occasional loose lower corner.
    const sag = i % 4 === 0 ? 0.8 : 0
    veil.quad(
      f(x + 0.04, base + 1.1, z + 0.09),
      f(x + w - 0.04, base + 1.08 + sag, z + 0.1 + sag * 0.38),
      f(x + w - 0.04, top - 0.1, z + 0.09),
      f(x + 0.04, top - 0.1, z + 0.09),
      i % 3 === 0 ? 0x467260 : 0x306b58,
    )
  }
  for (let y = base + 0.08; y < top; y += 2.9) {
    block(main, f, (end + start) / 2, y, z - 0.41, end - start, 0.085, 0.88, 0x888578, true)
    block(fine, f, (end + start) / 2, y + 0.91, z, end - start, 0.047, 0.054, zinc)
  }
  const p = f(start, 0, z),
    q = f(end, 0, z)
  site.barrier([p[0], p[2]], [q[0], q[2]], 0.55)
}

// Room wings turn around the former courtyards. Build projecting decks,
// party walls and reveals at full scale so that the sunlight can enter each bay.
function wing(site: Site, a: P, b: P, base: number, floors: number, stage: number, depth = 10.2) {
  const { main, lime, fine, veil } = site
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  const f = frame(a[0], a[1], Math.atan2(b[1] - a[1], b[0] - a[0]))
  const n = Math.round(len / 4.5),
    w = len / n,
    h = 3.24,
    roof = base + h * floors,
    d = depth / 2
  const rand = random(Math.floor(457 * len))
  const tint = stage === 0 ? slab : stage === 1 ? sand : chalk
  block(lime, f, len / 2, (roof - 3) / 2, 0, len, roof + 3, depth, tint)
  block(main, f, len / 2, roof + 0.05, 0, len + 0.36, 0.18, depth + 0.32, 0xc1b7a7, true)
  for (const s of [-1, 1]) {
    block(main, f, len / 2, roof + 0.4, s * (d - 0.03), len, 0.66, 0.24, tint)
    block(main, f, len / 2, roof + 0.76, s * (d - 0.03), len + 0.12, 0.09, 0.35, edge, true)
    const x = s < 0 ? 0 : len
    block(main, f, x, roof + 0.4, 0, 0.22, 0.64, depth, tint)
    block(main, f, x, roof + 0.75, 0, 0.3, 0.1, depth + 0.22, edge)
    for (let j = 0; j < floors; j++) {
      const y = base + j * h
      block(main, f, x + s * 0.04, y + 1.76, -1.3, 0.09, 1.63, 0.91, 0x454c49)
      block(fine, f, x + s * 0.13, y + 0.93, -1.3, 0.3, 0.12, 1.12, edge, true)
    }
  }
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) * w
    // Sawtooth terrace edges turn the view towards the water.
    const out = 2.28 + (i % 3) * 0.26
    const front = d + out
    block(main, f, u, base - 0.38, d + out / 2, w - 0.012, 0.69, out, 0xc3b29f, true)
    for (let j = 0; j < floors; j++) {
      const y = base + j * h
      const finished = stage === 2 || (stage === 1 && rand() > 0.34)
      const pane = finished ? (rand() > 0.45 ? 0x4e6263 : 0x384e53) : 0x302e2b
      panel(main, f, u, y + 1.38, d + 0.047, w - 0.52, 2.65, pane)
      block(main, f, u, y + h - 0.08, d + out / 2, w - 0.006, 0.25, out + 0.12, tint, true)
      block(main, f, u - w / 2 + 0.09, y + h / 2, d + out * 0.34, 0.19, h - 0.12, out * 0.78, tint, true)
      if (i === n - 1) block(main, f, len - 0.09, y + h / 2, d + out * 0.34, 0.19, h - 0.12, out * 0.78, tint, true)
      if (finished) {
        panel(main, f, u, y + 1.34, d + 0.112, 0.086, 2.56, shutter)
        panel(fine, f, u, y + 2.36, d + 0.13, w - 0.54, 0.055, shutter)
        panel(fine, f, u - w * 0.3, y + 1.33, d + 0.081, 0.31 + rand() * 0.66, 2.48, 0x908b7c)
        block(main, f, u, y + 0.29, front - 0.16, w - 0.01, 0.5, 0.23, tint, true)
        block(main, f, u, y + 1.03, front - 0.12, w, 0.065, 0.086, rail, true)
        for (let k = 0; k < 9; k++) {
          const t = i * w + ((k + 0.5) * w) / 9
          panel(fine, f, t, y + 0.78, front - 0.12, 0.031, 0.5, rail)
          fine.quad(
            f(t, y + 0.53, front - 0.136),
            f(t, y + 0.53, front - 0.104),
            f(t, y + 1.03, front - 0.104),
            f(t, y + 1.03, front - 0.136),
            rail,
          )
        }
        for (const s of [-1, 1])
          block(fine, f, u + s * (w / 2 - 0.08), y + 1.03, front - 0.48, 0.06, 0.07, 0.87, rail)
      } else {
        for (const s of [-1, 1])
          block(main, f, u + s * (w / 2 - 0.14), y + 0.53, front - 0.21, 0.055, 1.21, 0.055, rescue)
        block(main, f, u, y + 1.03, front - 0.21, w, 0.085, 0.06, rescue)
        veil.quad(
          f(i * w, y + 0.1, front - 0.18),
          f((i + 1) * w, y + 0.1, front - 0.18),
          f((i + 1) * w, y + 1.04, front - 0.18),
          f(i * w, y + 1.04, front - 0.18),
          0xe27035,
        )
      }
      // Inland service gallery, with regularly spaced reveals and dark shutters.
      const oldShutter = stage === 1 && (i + j) % 3 !== 0
      panel(main, f, u, y + 1.67, -d - 0.042, w * 0.54, 1.55, oldShutter ? 0x7b4131 : pane)
      if (oldShutter) {
        for (let k = -3; k <= 3; k++) {
          const xx = u + k * w * 0.071
          fine.quad(
            f(xx - 0.068, y + 0.92, -d - 0.06),
            f(xx + 0.064, y + 0.92, -d - 0.17),
            f(xx + 0.064, y + 2.43, -d - 0.17),
            f(xx - 0.068, y + 2.43, -d - 0.06),
            0xa65637,
          )
        }
      }
      if (i % 2 === 0) {
        block(main, f, u - w * 0.46, y + h / 2, -d - 0.22, 0.22, h, 0.48, tint, true)
        block(fine, f, u - w * 0.46, y + h - 0.15, -d - 0.31, 0.29, 0.16, 0.63, edge, true)
      }
      block(main, f, u, y + 0.86, -d - 0.13, w * 0.62, 0.12, 0.36, edge, true)
      block(main, f, u, y + 2.55, -d - 0.19, w * 0.66, 0.16, 0.5, tint, true)
      panel(fine, f, u, y + 1.67, -d - 0.196, 0.09, 1.53, shutter)
      if (i % 3 === 1 && !oldShutter)
        block(main, f, u + w * 0.32, y + 1.65, -d - 0.14, 0.65, 1.67, 0.17, 0x705440, true)
    }
    if (i % 4 === 0 && stage > 0) {
      for (const s of [-1, 1])
        block(main, f, u + s * w * 0.445, roof + 0.68, front - 0.22, 0.13, 2.2, 0.13, 0x855e41)
      block(main, f, u, roof + 1.68, front - 0.22, w, 0.18, 0.15, 0x855e41, true)
      for (let j = 0; j < 7; j++)
        block(main, f, u + w * (j / 7 - 0.43), roof + 1.83, d + out / 2, 0.11, 0.15, out + 0.84, 0x976f4c, true)
      block(main, f, u, roof + 1.68, d + 0.09, w, 0.18, 0.18, 0x855e41, true)
      for (const s of [-1, 1]) block(main, f, u + s * w * 0.445, roof + 1, d + 0.09, 0.15, 1.52, 0.15, 0x855e41)
    }
    if (i % 4 === 2) {
      block(main, f, u, roof + 1.03, d * 0.5, 0.86, 1.96, 0.86, tint)
      block(main, f, u, roof + 1.97, d * 0.5, 0.78, 0.42, 0.78, 0x59554c)
      for (const h of [1.92, 2.14, 2.36]) block(main, f, u, roof + h, d * 0.5, 1.07, 0.12, 1.07, edge, true)
    }
    if (i % 3 === 1) {
      block(main, f, u, roof + 0.73, -1.35, 2.6, 1.24, 1.9, 0xaaa79f)
      for (let j = 0; j < 4; j++) block(fine, f, u, roof + 0.37 + j * 0.23, -0.38, 2.28, 0.12, 0.09, 0x655e53)
    }
  }
  if (stage === 0) scaffold(site, f, 0, len, d + 3.37, base, roof + 0.84)
  if (stage === 1 && len > 22) scaffold(site, f, w, Math.round(n * 0.65) * w, d + 3.37, base, roof + 0.84)
  site.barrier(a, b, d)
}

// Only the private pavilion and closed works area. Public beach scenery is separate.
function pavilion(site: Site) {
  const { main, lime, fine, veil } = site
  // Twin lifted hips visible on the little red-roofed pool pavilion.
  const f = frame(-4.8, 78.4, -Math.PI * 0.25)
  const base = -0.5
  block(lime, f, 0, base - 0.79, 0, 20, 1.8, 19, 0xc08a71)
  block(main, f, 0, base + 0.12, 0, 20.7, 0.26, 19.8, sand, true)
  block(main, f, 0, base + 1.52, -6.1, 18.9, 3.04, 6.6, 0xa66e5a)
  for (const x of [-9.2, -4.6, 0, 4.6, 9.2]) {
    block(main, f, x, base + 1.67, 8.72, 0.2, 3.14, 0.2, shutter)
    block(fine, f, x, base + 0.31, 8.72, 0.34, 0.44, 0.34, slab)
  }
  block(main, f, 0, base + 3.28, 0, 20.9, 0.32, 20.4, 0x743d37, true)
  for (const x of [-5, 5]) {
    block(main, f, x, base + 3.94, 0, 7.7, 1.2, 7.7, 0x694038, true)
    for (const s of [-1, 1]) block(main, f, x, base + 3.89, 3.88 * s, 7.4, 0.67, 0.12, 0x342e2e)
    for (let j = 0; j < 4; j++) {
      const corner = (i: number) => f(x + (i === 0 || i === 3 ? -4.6 : 4.6), base + 4.51, i < 2 ? -4.6 : 4.6)
      tri(main, corner(j), corner((j + 1) % 4), f(x, base + 6.2, 0), j % 2 ? 0x90483e : 0x9e5347)
      bar(fine, corner(j), f(x, base + 6.2, 0), 0.095, 0x713d36)
    }
  }
  site.barrier([-10, 84], [1, 73], 6.8)
  // OSM 576776862, 33.3 × 14.2 m. The general pool pass excludes the hotel.
  // A level coping masks the fall towards the shore. The worksite has no pool furniture.
  const g = frame(26.24, 60.3, -0.782)
  const water = -0.5
  block(lime, g, 0, water - 0.65, 0, 33.37, 1.3, 14.22, 0x4c7264)
  for (const side of [-1, 1]) {
    block(main, g, 0, water - 0.54, side * 7.16, 34.28, 1.43, 0.46, slab)
    block(main, g, 0, water + 0.2, side * 7.16, 34.34, 0.09, 0.61, 0xdccdb6, true)
    block(main, g, side * 16.9, water - 0.54, 0, 0.48, 1.43, 13.89, slab)
    block(main, g, side * 16.9, water + 0.2, 0, 0.6, 0.09, 13.72, 0xd6c5aa, true)
    for (let i = 0; i < 24; i++) {
      const u = -16.2 + i * 1.4
      fine.quad(
        g(u, water + 0.251, side * 6.87),
        g(u + 0.023, water + 0.251, side * 6.87),
        g(u + 0.023, water + 0.251, side * 7.46),
        g(u, water + 0.251, side * 7.46),
        0x867560,
      )
    }
  }
  // Rolled stainless ladder rails and temporary orange safety mesh.
  for (const u of [-12.3, -11.7]) {
    const p = (i: number) =>
      g(u, water + 0.52 + Math.sin((i * Math.PI) / 8) * 0.35, 6.96 + Math.cos((i * Math.PI) / 8) * 0.38)
    for (let i = 0; i < 8; i++) bar(fine, p(i), p(i + 1), 0.051, 0xd4d8cf)
    bar(fine, p(0), g(u, water + 0.21, 7.34), 0.051, zinc)
    bar(fine, p(8), g(u, water, 6.58), 0.051, zinc)
  }
  for (const s of [-1, 1])
    for (const along of [true, false]) {
      const n = along ? 12 : 6,
        length = along ? 34.8 : 16.1
      const at = (u: number, y: number) => (along ? g(u, y, s * 8.05) : g(s * 17.4, y, u))
      const a = at(-length / 2, 0),
        b = at(length / 2, 0)
      site.barrier([a[0], a[2]], [b[0], b[2]], 0.58)
      for (let i = 0; i < n; i++) {
        const u = length * (i / n - 0.5),
          v = u + length / n
        const [x, , z] = at(u, 0),
          [xx, , zz] = at(v, 0)
        const y = site.ground(x, z),
          yy = site.ground(xx, zz)
        const top = Math.max(y + 0.92, water + 0.94),
          end = Math.max(yy + 0.92, water + 0.94)
        bar(fine, at(u, y - 0.09), at(u, top + 0.11), 0.062, rescue)
        bar(main, at(u, top), at(v, end), 0.043, rescue)
        veil.quad(at(u, y + 0.07), at(v, yy + 0.07), at(v, end - 0.02), at(u, top - 0.02), 0xe6783d)
      }
    }
}

function hoarding(site: Site, a: P, b: P, frontage = false) {
  const height = 2.25
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]),
    n = Math.ceil(len / 2.62),
    step = len / n
  const f = frame(a[0], a[1], Math.atan2(b[1] - a[1], b[0] - a[0]))
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) * step
    const p = f(u, 0, 0),
      y = site.ground(p[0], p[2])
    block(
      site.main,
      f,
      u,
      y + height / 2 - 0.1,
      0,
      step - 0.01,
      height + 0.2,
      0.09,
      i % 4 === 0 ? 0xb7b9b4 : 0xc1c5c1,
    )
    block(site.main, f, u - step / 2, y + height / 2, 0, 0.1, height + 0.12, 0.15, zinc)
    block(site.main, f, u, y + height - 0.05, 0, step, 0.13, frontage ? 0.225 : 0.145, 0x495850)
    if (frontage) {
      // Folded zinc ribs, discoloured along the splash line. Keep the
      // heavier shoes and timber kickboards within the fence collision line.
      const tint = i % 3 === 1 ? 0xc7cbc4 : 0xbfc5c2
      const rib = (x: number, z: number, xx: number, zz: number, color: number) =>
        site.fine.quad(
          f(x, y + 0.17, z),
          f(xx, y + 0.17, zz),
          f(xx, y + height - 0.114, zz),
          f(x, y + height - 0.114, z),
          color,
          1,
          1,
          0,
          0,
          0.6,
          1,
        )
      for (let k = -4; k <= 4; k++) {
        const x = u + (k * step) / 10
        rib(x - 0.05, 0.046, x - 0.025, 0.088, 0x939d99)
        rib(x - 0.025, 0.088, x + 0.025, 0.088, tint)
        rib(x + 0.025, 0.088, x + 0.05, 0.046, 0xb2bcb9)
      }
      block(site.fine, f, u, y + 0.06, 0.119, step - 0.014, 0.29, 0.08, i % 3 ? 0x957253 : 0x80654a)
      block(site.fine, f, u - step / 2, y + 0.046, 0, 0.41, 0.24, 0.67, 0x8e897f)
      block(site.fine, f, u - step / 2, y + height / 2, 0.084, 0.072, height - 0.1, 0.06, 0x697975)
      for (const h of [0.32, 1.98]) panel(site.fine, f, u - step / 2, y + h, 0.117, 0.042, 0.042, 0xc7ccc5)
    } else
      for (let k = -4; k <= 4; k++) {
        const x = u + (k * step) / 10
        site.fine.quad(
          f(x - 0.025, y - 0.15, 0.048),
          f(x + 0.025, y - 0.15, 0.067),
          f(x + 0.025, y + height - 0.11, 0.067),
          f(x - 0.025, y + height - 0.11, 0.048),
          0x9da29f,
        )
      }
    if (i % 8 === 2) {
      const z = frontage ? 0.109 : 0.081
      block(site.fine, f, u, y + 1.45, z, 1.94, 0.5, 0.04, 0x706960)
      site.sign(3, f, u, y + 1.213, z + 0.027, 1.9)
    }
  }
  site.barrier(a, b, 0.59)
  return { face: f, len, step }
}

function entrance(site: Site) {
  const { main, fine, stone, lime } = site
  // OSM lift gate 5531059825, on the private spur south of the taxi loop.
  const x = -53.8,
    z = -76.6,
    f = frame(x, z, Math.PI - 0.22),
    y = site.ground(x, z)
  const post = 4.38
  for (const s of [-1, 1]) {
    const u = post * s
    block(stone, f, u, y + 1.33, 0, 1.14, 3.16, 1.22, 0xd4b490)
    block(lime, f, u, y + 0.17, 0, 1.29, 0.56, 1.34, 0xb29a7f)
    block(main, f, u, y + 0.47, 0, 1.33, 0.09, 1.39, 0xcbb699, true)
    block(main, f, u, y + 2.76, 0, 1.19, 0.1, 1.29, 0xaf9071, true)
    block(lime, f, u, y + 2.93, 0, 1.26, 0.24, 1.35, edge, true)
    block(main, f, u, y + 3.13, 0, 0.62, 0.19, 0.68, 0x5c534a)
    block(fine, f, u, y + 3.4, 0, 0.35, 0.43, 0.35, 0xefe5c2)
    block(fine, f, u, y + 3.65, 0, 0.49, 0.09, 0.49, rail, true)
    for (const k of [-1, 1]) block(fine, f, u + k * 0.179, y + 3.4, 0.155, 0.035, 0.46, 0.04, rail)
    block(main, f, s * 1.91, y + 1.09, -0.3, 3.8, 2.14, 0.12, 0x37504b, true)
    for (const h of [0.48, 1.6]) block(fine, f, s * 3.77, y + h, -0.166, 0.14, 0.22, 0.14, 0x747775, true)
    for (let j = 0; j < 15; j++) panel(fine, f, s * (0.14 + j * 0.25), y + 1.12, -0.19, 0.036, 2.04, 0x2b3e37)
    for (const h of [0.17, 2.12]) block(main, f, s * 1.91, y + h, -0.19, 3.82, 0.1, 0.09, 0x29352f)
    block(fine, f, s * 0.065, y + 1.09, -0.15, 0.085, 2.2, 0.08, rail)
    // Gussets and diagonal steel ties on the two closed leaves.
    bar(fine, f(s * 3.68, y + 0.23, -0.154), f(s * 0.1, y + 2.07, -0.154), 0.072, 0x587168)
    for (const h of [0.23, 2.07]) block(fine, f, s * 3.57, y + h, -0.126, 0.38, 0.14, 0.07, 0x63716a)
  }
  block(fine, f, 0, y + 0.79, -0.084, 0.53, 0.12, 0.071, zinc, true)
  block(fine, f, 0.08, y + 0.69, -0.039, 0.104, 0.13, 0.066, 0xbd8d42, true)
  block(main, f, 0, y + 1.04, 0.54, 7.7, 0.105, 0.11, 0xf0eadd, true)
  for (let j = -6; j <= 6; j++) block(fine, f, j * 0.54, y + 1.04, 0.545, 0.25, 0.113, 0.121, 0xb43724)
  block(main, f, 3.54, y + 0.57, 0.56, 0.42, 1.25, 0.35, 0xd97830)
  block(main, f, 3.54, y + 1.2, 0.56, 0.43, 0.21, 0.36, rail)
  block(fine, f, 3.54, y + 0.09, 0.56, 0.54, 0.26, 0.49, 0x72756c)
  block(fine, f, 3.54, y + 1.35, 0.56, 0.17, 0.1, 0.17, 0xe69c35, true)
  block(fine, f, -3.62, y + 0.53, 0.54, 0.085, 1.02, 0.09, rail)
  block(fine, f, -3.62, y + 0.944, 0.54, 0.2, 0.09, 0.19, 0xc8bfb0, true)
  block(fine, f, -2.02, y + 1.65, -0.1, 2.31, 0.63, 0.08, 0xf2e9d7)
  site.sign(3, f, -2.02, y + 1.37, -0.052, 2.26)
  block(lime, f, -8.27, y + 1.01, 0, 6.64, 2.53, 0.68, chalk)
  block(stone, f, -8.27, y + 0.16, 0, 6.61, 0.53, 0.78, 0xb39e86)
  block(main, f, -8.27, y + 0.45, 0, 6.65, 0.075, 0.83, 0xdac6a8, true)
  block(main, f, -8.27, y + 2.3, 0, 6.8, 0.15, 0.87, sand, true)
  block(main, f, -8.27, y + 1.38, 0.35, 5.77, 1.56, 0.16, 0xb7a076, true)
  site.sign(2, f, -8.27, y + 0.66, 0.44, 5.65)
  // Intercom, screened inspection window and unlit gate lamps.
  block(fine, f, -4.4, y + 1.36, 0.66, 0.31, 0.49, 0.15, 0x444847, true)
  for (let j = 0; j < 6; j++) panel(fine, f, -4.4, y + 1.39 + j * 0.023, 0.743, 0.21, 0.012, zinc)
  block(fine, f, -4.4, y + 1.24, 0.747, 0.09, 0.083, 0.026, 0x986e41, true)
  block(fine, f, 1.43, y + 1.67, -0.156, 0.79, 0.39, 0.12, 0x161d1c, true)
  for (let j = 0; j < 6; j++) block(fine, f, 1.1 + 0.13 * j, y + 1.67, -0.076, 0.023, 0.417, 0.039, zinc)
  const left = f(-11.6, 0, 0),
    right = f(4.94, 0, 0)
  site.barrier([left[0], left[2]], [right[0], right[2]], 0.66)
  hoarding(site, [right[0], right[2]], [-66.1, -72], true)
  hoarding(site, [-66.1, -72], [-76.6, -44])
  hoarding(site, [-76.6, -44], [-88.9, -11.4])
  hoarding(site, [-88.9, -11.4], [-77.8, 1.1])
  const { face, len, step } = hoarding(site, [-25, -85], [left[0], left[2]], true)
  const board = len - 1.5 * step,
    [bx, , bz] = face(board, 0, 0),
    by = site.ground(bx, bz)
  block(fine, face, board, by + 1.295, 0.12, 2.24, 1.15, 0.08, rail, true)
  threshold(site, f, face, len, board, by)
  hoarding(site, [-25, -85], [6, -77])
  // Chain two low-radius collision lines along the construction hut.
  for (const d of [-5.8, -4.4]) {
    const a = f(6.25, 0, d),
      b = f(10.55, 0, d)
    site.barrier([a[0], a[2]], [b[0], b[2]], 0.82)
  }
  // Prefabricated site hut behind the wall.
  block(main, f, 8.4, y + 1.26, -5.1, 5.7, 2.79, 2.97, 0xd9dad3)
  block(main, f, 8.4, y + 2.69, -5.1, 5.95, 0.23, 3.24, 0x476460, true)
  block(main, f, 8.3, y + 1.6, -3.59, 3.3, 1.06, 0.1, 0x3f5355)
  for (const u of [6.6, 7.7, 8.8, 9.9]) block(fine, f, u, y + 1.6, -3.51, 0.067, 1.11, 0.06, edge)
  // Access is closed, but the private approach is recognisable from the road.
  for (const side of [-1, 1]) {
    const u = side * 3.48,
      d = side > 0 ? 1.74 : 2.2
    const p = f(u, 0, d)
    const h = site.ground(p[0], p[2]) + 0.014
    block(fine, f, u, h + 0.035, d, 0.39, 0.075, 0.39, 0x35383a)
    fine.cylinder(p[0], h + 0.065, p[2], 0.16, 0.042, 0.55, 9, rescue)
    fine.cylinder(p[0], h + 0.28, p[2], 0.12, 0.09, 0.132, 9, 0xf3ecce, false)
  }
}

/** Stationary, unloaded crane inside the site. Position is an interpretation. */
function crane(site: Site) {
  const { main, fine } = site,
    paint = 0xd59532,
    dark = 0x5b5143,
    cable = 0x514d46
  const x = -9,
    z = 8,
    f = frame(x, z, -0.61),
    y = site.ground(x, z)
  const top = 26.4
  block(main, f, 0, y + 0.41, 0, 4.92, 0.98, 4.8, slab)
  site.solid(x, z, 2.5)
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) block(main, f, s * 0.81, (top + y) / 2, t * 0.81, 0.145, top - y, 0.145, paint)
    for (let i = 0; i < 13; i++) {
      const h = y + 0.74 + ((top - y - 0.74) * i) / 13,
        next = y + 0.74 + ((top - y - 0.74) * (i + 1)) / 13
      const dir = i % 2 === 0 ? 0.81 : -0.81
      bar(main, f(dir, h, s * 0.81), f(-dir, next, s * 0.81), 0.09, paint)
      bar(main, f(s * 0.81, h, dir), f(s * 0.81, next, -dir), 0.09, paint)
      if (i % 2 === 0) {
        block(main, f, 0, h, s * 0.81, 1.69, 0.11, 0.1, paint)
        block(main, f, s * 0.81, h, 0, 0.1, 0.11, 1.69, paint)
      }
    }
  }
  block(main, f, 0, top, 0, 3.4, 0.65, 3.3, dark, true)
  block(main, f, 0, top + 0.53, 0, 3.14, 0.46, 2.85, paint, true)
  block(main, f, 1.43, top + 1.74, 1.22, 2, 2.11, 1.33, 0x40545a, true)
  for (const h of [0.79, 2.82]) block(main, f, 1.43, top + h, 1.22, 2.15, 0.24, 1.44, 0xf0ebdc, true)
  for (const side of [-1, 1]) {
    bar(main, f(-0.96, top + 0.6, side * 0.76), f(0, top + 8.8, 0), 0.145, paint)
    bar(main, f(0.95, top + 0.6, side * 0.76), f(0, top + 8.8, 0), 0.145, paint)
    for (const u of [-10, 19, 33]) bar(main, f(0, top + 8.8, 0), f(u, top + 1.8, side * 0.68), 0.052, cable)
    block(main, f, 14.5, top + 1.04, side * 0.74, 51, 0.125, 0.13, paint, true)
    for (let i = 0; i < 34; i++) {
      const a = -11 + i * 1.5,
        b = a + 1.5,
        low = i % 2 === 0
      bar(
        main,
        f(a, top + (low ? 1.04 : 2.42), low ? side * 0.74 : 0),
        f(b, top + (low ? 2.42 : 1.04), low ? 0 : side * 0.74),
        0.084,
        paint,
      )
    }
  }
  block(main, f, 14.5, top + 2.42, 0, 51, 0.14, 0.15, paint, true)
  block(main, f, -7.25, top + 1, 0, 8.4, 0.29, 2.13, paint, true)
  for (let k = 0; k < 5; k++) block(main, f, -10.75 + 0.55 * k, top + 1.14, 0, 0.5, 2.04, 2.05, 0x93938e, true)
  block(main, f, 15, top + 0.88, 0, 1.6, 0.32, 1.61, dark, true)
  for (const s of [-1, 1]) bar(fine, f(15, top + 0.8, 0.51 * s), f(15, top - 5.05, 0.14 * s), 0.034, cable)
  block(main, f, 15, top - 5, 0, 0.49, 0.62, 0.4, paint, true)
  for (let i = 0; i < 7; i++) {
    const link = (j: number) => f(15 - 0.175 * Math.sin(j * 0.6), top - 5.53 + 0.23 * Math.cos(j * 0.6), 0)
    bar(fine, link(i), link(i + 1), 0.068, dark)
  }
}

function stores(site: Site) {
  const { main, fine } = site
  const rand = random(1815904433)
  for (const [x, z, angle] of [
    [-36, -65, 0.27],
    [-44, -54, -0.35],
    [-26, -66, -0.63],
    [18, 18, 0.82],
    [-44, 15, 1.2],
  ]) {
    const f = frame(x, z, angle),
      y = site.ground(x, z)
    block(main, f, 0, y + 0.78, 0, 5.96, 1.86, 2.3, 0x6b7d7d)
    block(main, f, 0, y + 1.71, 0, 6.12, 0.13, 2.46, 0x526565)
    for (let k = -11; k <= 11; k++) block(fine, f, k * 0.245, y + 0.81, 1.15, 0.077, 1.68, 0.051, 0x526162)
    for (let j = 0; j < 6; j++) {
      const u = ((j % 3) - 1) * 1.57 + 0.14 * rand(),
        d = 2.27 + Math.floor(j / 3) * 1.45
      const p = f(u, 0, d),
        foot = site.ground(p[0], p[2]),
        h = 0.46 + rand() * 0.87
      block(main, f, u, foot + 0.04, d, 1.27, 0.21, 1.07, 0x926e4a)
      block(main, f, u, foot + 0.12 + h / 2, d, 1.18, h, 0.98, j % 3 ? 0xd5ccbb : 0xb67551)
      for (const s of [-1, 1]) block(fine, f, u + s * 0.37, foot + 0.12 + h / 2, d, 0.04, h + 0.04, 1, 0x5b645d)
    }
    const a = f(-2.4, 0, 0),
      b = f(2.4, 0, 0)
    site.barrier([a[0], a[2]], [b[0], b[2]], 1.19)
  }
}

export function hotel(site: Site) {
  // Origin (-1360,1860). The surviving stepped west wing folds around the
  // court, the eastern wing opens diagonally towards the pool and shoreline.
  wing(site, [-79, -10], [-62, -31], 1.08, 3, 1, 9.7)
  wing(site, [-62, -31], [-31, 0], 1.1, 4, 2)
  wing(site, [-31, 0], [-26, 27], 0.59, 4, 1)
  wing(site, [-26, 27], [-15, 43], 0.59, 4, 1)
  wing(site, [-23, -37], [33, 19], 1.24, 4, 0, 11)
  wing(site, [33, 19], [63, 49], -0.08, 3, 2, 10.5)
  wing(site, [-21, 48], [-7, 65], -0.32, 2, 2, 16)
  wing(site, [6, -77], [-25, -47], 1.62, 2, 1, 9.4)
  // Double-height arrival loggia and the lift core at the elbow of the east wing.
  const f = frame(-52, -38, -0.21)
  block(site.lime, f, 0, 4.08, 0, 26, 9.14, 11.6, chalk)
  block(site.main, f, 0, 8.84, 0, 27.2, 0.55, 12.65, edge, true)
  for (let i = -2; i <= 2; i++) {
    const [x, , z] = f(i * 4.8, 0, -5.83)
    arch(site.main, frame(x, z, Math.PI - 0.21), 3.4, 1.16, 4.84, 0.27, 0xe3c8a1, 0x423c36, 0.3)
  }
  // Open timber porte-cochère facing the arriving driver.
  for (const u of [-11.9, -7.15, -2.38, 2.38, 7.15, 11.9]) {
    block(site.lime, f, u, 3.98, -10.4, 0.4, 6.5, 0.42, 0xe9d2af)
    block(site.main, f, u, 1.56, -10.4, 0.64, 1.14, 0.63, 0xb59e83)
    block(site.main, f, u, 7.17, -8.3, 0.34, 0.3, 5.95, 0x835737, true)
    const [x, , z] = f(u, 0, -10.4)
    site.solid(x, z, 0.4)
  }
  for (let k = 0; k < 12; k++) block(site.main, f, 0, 7.42, -5.98 - k * 0.45, 25.6, 0.2, 0.13, 0x9f7851, true)
  site.barrier([-62, -36], [-42, -40], 5.7)
  const core = frame(26, 24, Math.PI / 4)
  block(site.lime, core, 0, 4.41, 0, 11, 10, 11, sand)
  block(site.main, core, 0, 9.51, 0, 11.5, 0.34, 11.6, edge, true)
  site.solid(26, 24, 6.1)
  // Stepped service cores keep the roofline broken at changes of direction.
  const back = frame(-28, -42, -0.21)
  block(site.lime, back, 0, 5.84, 0, 23.2, 11.1, 12.9, 0xe2c9a8)
  block(site.main, back, 0, 11.54, 0, 23.85, 0.37, 13.52, chalk, true)
  block(site.lime, back, 3.8, 13.02, 0, 8.6, 3.3, 8.7, 0xe2c9a8)
  block(site.main, back, 3.8, 14.76, 0, 8.96, 0.25, 9.04, edge, true)
  for (let i = -2; i <= 2; i++) {
    block(site.main, back, 3.8 + i * 1.12, 13.5, -4.37, 0.52, 1.05, 0.12, 0x584c40)
    block(site.main, back, 3.8 + i * 1.12, 13.5, 4.37, 0.52, 1.05, 0.12, 0x584c40)
  }
  for (let k = 0; k < 2; k++)
    for (let i = -3; i <= 3; i++) {
      const u = i * 3.14
      block(site.main, back, u, 3.46 + k * 3.86, -6.47, 2.2, 2.75, 0.11, 0x3a4b49)
      block(site.fine, back, u, 3.46 + k * 3.86, -6.57, 0.09, 2.73, 0.11, shutter)
    }
  site.barrier([-34, -41], [-21, -44], 6.4)
  const west = frame(-68, -45, -0.21)
  block(site.lime, west, 0, 5.12, 0, 11.4, 11.86, 13.1, 0xdeceb5)
  block(site.main, west, 0, 11.18, 0, 11.87, 0.35, 13.48, chalk, true)
  for (let i = 0; i < 3; i++) {
    block(site.main, west, 0, 2.8 + i * 3.1, -6.58, 8.8, 1.63, 0.12, 0x404948)
    for (let k = -4; k <= 4; k++)
      block(site.main, west, k * 1.05, 2.81 + i * 3.1, -6.83, 0.21, 2.06, 0.66, chalk, true)
    block(site.main, west, 0, 3.95 + i * 3.1, -6.69, 10.08, 0.14, 1.27, edge, true)
  }
  site.solid(-68, -45, 5.43)
  entrance(site)
  pavilion(site)
  crane(site)
  stores(site)
  northernWorks(site)
  workCabin(site)
}
