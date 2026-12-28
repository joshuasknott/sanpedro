import type { Batch, V } from '../world/batch.ts'
import { northFrames } from './frames.ts'
import { bar, frame, tri, type P, type Site } from './site.ts'

// OSM 1070057716. Keep the old gate and the full service approach in use.
// v follows the drive from (-1400.86, 1700.71) to (-1374.7, 1761.9).
const angle = Math.atan2(-26.16, 61.19)
const at = frame(-40.86, -159.29, angle)
export { at as serviceAxis }
function plan(u: number, v: number): P {
  const [x, , z] = at(u, 0, v)
  return [x, z]
}
function block(b: Batch, u: number, y: number, v: number, w: number, h: number, d: number, tint: number) {
  b.box(...at(u, y, v), w, h, d, tint, Math.cos(angle), Math.sin(angle))
}

// Temporary panels step back from the pavement. Use solid zinc by the
// gate, then mesh with a low dust skirt to keep the works visible from Calle 10.
function fence(site: Site, from: P, to: P, sheets = 0, last = false) {
  const { main, fine } = site
  const a = plan(...from),
    b = plan(...to)
  const dx = b[0] - a[0],
    dz = b[1] - a[1]
  const length = Math.hypot(dx, dz),
    n = Math.ceil(length / 3.45),
    step = length / n
  const f = frame(a[0], a[1], Math.atan2(dz, dx))
  let y = site.ground(...a)
  for (let i = 0; i <= n; i++) {
    if (i === n && !last) break
    const u = i * step
    main.box(...f(u, y + 0.99, 0), 0.063, 2.08, 0.064, 0x667370, dx / length, dz / length)
    main.box(...f(u, y + 0.06, 0), 0.31, 0.21, 0.68, 0x88867e, dx / length, dz / length)
    if (i === n) break
    const end = f(u + step, 0, 0)
    const top = site.ground(end[0], end[2])
    const p = (t: number, h: number, d = 0) => f(u + step * t, y + (top - y) * t + h, d)
    for (const h of [0.17, 2.005]) bar(main, p(0, h), p(1, h), 0.047, 0x637069)
    if (i < sheets) {
      main.quad(p(0, 0.08), p(1, 0.08), p(1, 1.99), p(0, 1.99), 0xb8bfba, 1, 1, 0, 0, 0.59, 1)
      for (let k = 1; k < 14; k++) {
        const t = k / 14
        fine.quad(p(t - 0.016, 0.08), p(t, 0.08, 0.033), p(t, 1.99, 0.033), p(t - 0.016, 1.99), 0x909b97)
        fine.quad(p(t, 0.08, 0.033), p(t + 0.016, 0.08), p(t + 0.016, 1.99), p(t, 1.99, 0.033), 0xd3d8d1)
      }
      if (i === 1 && n === 2) site.sign(3, f, u + step / 2, (y + top) / 2 + 1.09, 0.045, 1.88)
    } else {
      const bottom = i % 4 === 0 ? 0.43 : 0.8
      site.veil.quad(p(0, 0.18, 0.012), p(1, 0.18, 0.012), p(1, bottom, 0.012), p(0, bottom, 0.012), 0x386556)
      for (let k = 1; k < 18; k++) {
        const t = k / 18
        fine.quad(p(t, 0.18), p(t + 0.003, 0.18), p(t + 0.003, 2), p(t, 2), 0x576462)
      }
      for (let h = 0.44; h < 1.99; h += 0.26)
        fine.quad(p(0, h, 0.004), p(1, h, 0.004), p(1, h + 0.011, 0.004), p(0, h + 0.011, 0.004), 0x63706d)
      if (i % 3 === 1) bar(fine, p(0, 0.18), p(1, 2), 0.034, 0x818c88)
    }
    y = top
  }
  site.barrier(a, b, 0.43)
}

// Sections across the two work areas, in metres. The shallow cuts are
// represented with exposed soil and raised edges above the existing grade.
function base(site: Site, rows: [number, number, number, number][]) {
  const b = site.lime
  const columns = 12
  for (let j = 1; j < rows.length; j++) {
    const [v0, left, right] = rows[j - 1],
      [v1, l, r, tint] = rows[j]
    const steps = Math.ceil((v1 - v0) / 2)
    let prev: number[] = []
    for (let k = 0; k <= steps; k++) {
      const t = k / steps,
        v = v0 + (v1 - v0) * t
      const a = left + (l - left) * t,
        end = right + (r - right) * t
      const next: number[] = []
      for (let i = 0; i <= columns; i++) {
        const u = a + ((end - a) * i) / columns
        const y = site.ground(...plan(u, v))
        const edge = i === 0 || i === columns
        next.push(
          b.vertex(
            at(u, y + (edge ? 0.023 : 0.045), v),
            tint,
            u / 4.8,
            v / 4.8,
            edge ? 0.74 : 0.96 + 0.04 * Math.sin(19 * u + v),
          ),
        )
        if (i && k) {
          b.triangle(prev[i - 1], next[i - 1], next[i])
          b.triangle(prev[i - 1], next[i], prev[i])
        }
      }
      prev = next
    }
  }
}

// A ragged crest and slumping toes catch side light at pedestrian height.
function spoil(site: Site, u: number, v: number, w: number) {
  let previous: [V, V, V] | undefined
  for (let i = 0; i <= 8; i++) {
    const x = u + w * (i / 8 - 0.5)
    const y = site.ground(...plan(x, v))
    const shoulder = i === 0 || i === 8 ? 0.29 : 1
    const l = at(x, y - 0.05, v - shoulder * (0.97 + 0.15 * Math.sin(3 * x)))
    const r = at(x, y - 0.05, v + shoulder * (0.95 + 0.12 * Math.cos(7 * x)))
    const peak = at(x, y + shoulder * (0.74 + 0.21 * Math.cos(4 * x)), v + 0.17 * Math.sin(2 * x))
    if (!previous) tri(site.lime, l, r, peak, 0x967756)
    else {
      const [left, ridge, right] = previous
      tri(site.lime, left, ridge, peak, 0xab8a66)
      tri(site.lime, left, peak, l, 0x9d7d59)
      tri(site.lime, ridge, right, r, 0x95765b)
      tri(site.lime, ridge, r, peak, 0xb1906b)
    }
    if (i === 8) tri(site.lime, l, peak, r, 0x967756)
    previous = [l, peak, r]
  }
  site.barrier(plan(u - w / 2 + 0.67, v), plan(u + w / 2 - 0.67, v), 0.94)
}

function footing(site: Site, u: number, v: number, w: number, height: number) {
  const y = site.ground(...plan(u, v))
  const { main, fine } = site
  block(site.lime, u, y + 0.125, v, w, 0.55, 1.12, 0xb6afa1)
  for (const s of [-1, 1]) {
    block(main, u, y + 0.19, v + 0.59 * s, w + 0.1, 0.47, 0.06, 0x9e784f)
    block(fine, u, y + 0.21, v + 0.627 * s, w, 0.022, 0.017, 0x70543c)
    for (let i = -2; i <= 2; i++)
      block(fine, u + w * i * 0.23, y + 0.25, v + 0.67 * s, 0.092, 0.68, 0.085, 0x765c40)
  }
  site.barrier(plan(u - w / 2 + 0.4, v), plan(u + w / 2 - 0.4, v), 0.66)
  // Capped starter bars and closed links, visible above the shutter boards.
  for (const side of [-1, 1]) {
    const x = u + side * (w / 2 - 0.78)
    const h = y + height + 0.07 * side
    const rods: P[] = [
      [x - 0.18, v - 0.21],
      [x + 0.18, v - 0.21],
      [x + 0.18, v + 0.21],
      [x - 0.18, v + 0.21],
    ]
    for (const [a, b] of rods) {
      bar(main, at(a, y + 0.38, b), at(a, h, b), 0.033, 0x744834)
      block(fine, a, h, b, 0.086, 0.094, 0.086, 0xe58832)
    }
    for (let z = y + 0.57; z < h - 0.06; z += 0.24) {
      for (let i = 0; i < 4; i++) {
        const [a, b] = rods[i],
          [c, d] = rods[(i + 1) % 4]
        fine.quad(at(a, z, b), at(c, z, d), at(c, z + 0.018, d), at(a, z + 0.018, b), 0x704735)
      }
    }
  }
}

function pack(site: Site, u: number, v: number, w: number, h: number, color: number) {
  const y = site.ground(...plan(u, v))
  for (const sign of [-1, 1]) {
    const x = u + sign * w * 0.33
    block(site.main, x, y + 0.056, v, 0.14, 0.21, 1.12, 0x856447)
    block(site.fine, x, y + 0.17 + h / 2, v, 0.045, h + 0.03, 1.06, 0x44585a)
  }
  block(site.main, u, y + 0.16 + h / 2, v, w, h, 1.04, color)
  for (let j = 0.16; j < h; j += 0.16) block(site.fine, u, y + 0.16 + j, v, w + 0.008, 0.012, 1.052, 0x776b59)
  site.barrier(plan(u - w / 2 + 0.43, v), plan(u + w / 2 - 0.43, v), 0.57)
}

function skip(site: Site, u: number, v: number) {
  const y = site.ground(...plan(u, v))
  const p = (x: number, h: number, d: number) => at(u + x, y + h, v + d)
  const { main, fine } = site
  block(main, u, y + 0.083, v, 2.44, 0.265, 1.61, 0x57493d)
  const rim: V[] = [p(-1.86, 0.94, -0.93), p(1.52, 1.37, -0.93), p(1.52, 1.37, 0.93), p(-1.86, 0.94, 0.93)]
  const foot: V[] = [p(-1.22, 0.2, -0.8), p(1.22, 0.2, -0.8), p(1.22, 0.2, 0.8), p(-1.22, 0.2, 0.8)]
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    main.quad(foot[i], foot[j], rim[j], rim[i], 0xb67538, 1, 1, 0, 0, 0.47, 1)
    bar(main, rim[i], rim[j], 0.093, 0x815034)
    bar(fine, foot[i], rim[i], 0.092, 0x8b562d)
  }
  main.quad(p(-1.74, 0.86, -0.9), p(-1.74, 0.86, 0.9), p(1.43, 1.28, 0.9), p(1.43, 1.28, -0.9), 0x716052)
  for (const s of [-1, 1]) {
    for (const x of [-0.95, 0.85]) {
      bar(fine, p(x, 0.2, 0.82 * s), p(x, 1.17 + x * 0.127, 0.94 * s), 0.085, 0x915e32)
      block(fine, u + x, y + 0.86, v + s * 0.98, 0.16, 0.105, 0.24, 0x554738)
    }
    for (let i = 0; i < 5; i++) {
      const x = i * 0.56 - 1.23 + 0.1 * s
      block(
        site.lime,
        u + x,
        y + 0.99 + 0.12 * x,
        v + s * 0.31,
        0.54,
        0.26 + 0.15 * Math.sin(6 * x),
        0.57,
        i % 3 ? 0x9d9181 : 0xbfad92,
      )
    }
  }
  site.barrier(plan(u - 0.94, v), plan(u + 0.73, v), 0.99)
}

export function northernWorks(site: Site) {
  const a: P = [-11, 7.58],
    b: P = [7.12, 10.97],
    c: P = [31.7, 37.6]
  const bend: P = [29.68, 34.25]
  fence(site, [-4.8, 8.75], a, 2)
  fence(site, a, [-14.7, 17])
  fence(site, [-14.7, 17], [-29.5, 58.5], 0, true)
  fence(site, [35.8, 56.2], c, 2)
  fence(site, c, bend)
  fence(site, bend, b)
  fence(site, b, [4.8, 10.53], 1, true)

  const concrete = 0xbab6ab,
    soil = 0x9d8163,
    gravel = 0xb4a28a
  base(site, [
    [10, -11, -5, 0],
    [17, -14, -5, concrete],
    [30, -18.5, -5, concrete],
    [36, -20.8, -5, soil],
    [40, -22, -5, gravel],
    [58, -28.7, -5, 0xb4afa3],
    [61, -29.6, -6.34, gravel],
    [68.5, -31.8, -11.56, 0xada391],
  ])
  base(site, [
    [13, 5, 8.3, 0],
    [22, 5, 16.5, concrete],
    [32, 5, 25.8, concrete],
    [38, 5, 31, concrete],
    [41, 5, 31.7, gravel],
    [49, 5, 33.55, soil],
    [55.2, 5, 34.7, gravel],
  ])
  northFrames(site, at)
  footing(site, 11.6, 27.1, 8.5, 2.22)
  footing(site, -13.95, 37.59, 9.7, 1.85)
  spoil(site, -23.55, 47.5, 4.7)
  spoil(site, 12.4, 53.2, 6.2)
  spoil(site, 30.2, 50.3, 5.9)
  skip(site, 30, 43.65)
  pack(site, 31.8, 46.65, 2.12, 1.28, 0xb59470)
  pack(site, 31.8, 48.03, 2.12, 0.96, 0xd0c8be)
  for (let i = 0; i < 3; i++) {
    pack(site, 9.5, 20.5 + 1.44 * i, 3.35, 0.56 + i * 0.16, 0xc79e6e)
    pack(site, -20.8, 51.1 + 1.43 * i, 4.52, 1.12 - i * 0.16, 0xbda685)
    pack(site, 16.9 + 1.78 * i, 30.3, 1.4, 1.23 - 0.19 * i, i === 1 ? 0xb27855 : 0xd3c9b6)
  }
  // Deliveries land at the far end of the haul road, clear of the
  // approach to the gatehouse. One opened bundle sits on its bearers.
  for (let i = 0; i < 3; i++) {
    pack(site, -16.55, 61.6 + i * 1.51, 4.8, i === 2 ? 0.41 : 0.93, 0xccaa7f)
  }
  skip(site, -22.8, 62.1)
  spoil(site, -25.84, 66.7, 4.3)
  pack(site, -9.7, 14, 2.9, 1.08, 0xc8c7b8)
  pack(site, -9.7, 15.45, 2.9, 0.8, 0xa8b6ab)
}
