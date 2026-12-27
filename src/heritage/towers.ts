import { TAU, random } from '../math.ts'
import { bar } from './site.ts'
import type { Site } from './site.ts'
import type { V } from '../world/batch.ts'

/** Courses run through a tapered section. Cut each opening out of the skin
 * and return the jambs and soffit into the thickness of the masonry. */
export function watchtower(site: Site, casasola = false) {
  const { main, stone, fine } = site
  const rand = random(casasola ? 1565 : 1571)
  const segments = 128,
    da = TAU / segments,
    half = segments / 2
  const height = casasola ? 15 : 13,
    deck = height - 1.32
  const tint = casasola ? 0xf3dfc9 : 0xf4ede2
  const radius = (y: number) => (casasola ? 2.52 - 0.013 * y + Math.max(0, 3 - y) * 0.47 : 4.1 - 0.059 * y)
  // Casasola's northern chord is about 2.8 m long.
  const pt = (i: number, y: number, inset = 0): V => {
    const r = radius(y) - inset
    return [Math.sin(da * i) * r, y, Math.max(casasola ? -0.82 * r : -r, Math.cos(da * i) * r)]
  }
  const cap: number[] = []
  for (let i = 0; i < segments; i++) {
    const bite = casasola ? 0.1 + rand() * 0.23 : (i + 2) % 32 < 4 ? 0.89 : (i + 6) % 16 < 1 ? 0.21 : 0.025
    cap.push(height - bite - rand() * (casasola ? 0.14 : 0.054))
  }
  const openings = casasola
    ? [
        { axis: half, width: 5, sill: 7, spring: 8.55 },
        { axis: 0, width: 3, sill: 11.44, spring: 12.6 },
      ]
    : [
        { axis: 32, width: 4, sill: 6.75, spring: 8.24 },
        { axis: 0, width: 2, sill: 7.35, spring: 8.13 },
      ]
  const courses = casasola
    ? [-0.8, 0.28, 2.98, 3.15, 5.76, 9.72, 10.53, deck]
    : [-0.8, 0.35, 3.54, 5.74, 10.04, deck]
  const uv = casasola ? 4 : 6
  const shadow = 0x28241e,
    lining = 0x826450
  for (let i = 0; i < segments; i++) {
    const delta = (axis: number) => ((i - axis + half + segments) % segments) - half
    const top = cap[i],
      next = cap[(i + 1) % segments]
    const skin = (lo: number, hi: number, lo2 = lo, hi2 = hi) => {
      const lit = lo < 0 ? 0.48 : lo < 1 ? 0.65 : 0.91 + rand() * 0.07
      const vertex = (k: number, y: number, light: number) =>
        stone.vertex(pt(k, y), tint, (k * uv) / segments, y / 3.5, light)
      const a = vertex(i, lo, lit),
        b = vertex(i + 1, lo2, lit),
        c = vertex(i + 1, hi2, 1),
        d = vertex(i, hi, 1)
      stone.triangle(a, b, c)
      stone.triangle(a, c, d)
    }
    for (let k = 1; k < courses.length; k++) {
      const low = courses[k - 1],
        high = courses[k]
      const opening = openings.find(
        (o) => o.sill > low && o.sill < high && delta(o.axis) >= -o.width && delta(o.axis) < o.width,
      )
      if (!opening) {
        skin(low, high)
        continue
      }
      const { width, sill, spring, axis } = opening
      const offset = delta(axis)
      const rise = (t: number) =>
        spring + Math.sqrt(Math.max(0, 1 - (t / width) ** 2)) * Math.sin(width * da) * radius(spring)
      const l = rise(offset),
        r = rise(offset + 1)
      skin(low, sill)
      skin(l, high, r, high)
      main.quad(pt(i, sill, 0.83), pt(i + 1, sill, 0.83), pt(i + 1, r, 0.83), pt(i, l, 0.83), shadow)
      main.quad(pt(i, sill), pt(i + 1, sill), pt(i + 1, sill, 0.83), pt(i, sill, 0.83), 0x938677)
      main.quad(pt(i, l), pt(i + 1, r), pt(i + 1, r, 0.83), pt(i, l, 0.83), lining)
      const brick = i % 3 === 0 ? 0x9e6247 : 0xbc8b69
      main.quad(pt(i, l, -0.022), pt(i + 1, r, -0.022), pt(i + 1, r + 0.21, -0.025), pt(i, l + 0.21, -0.025), brick)
      if (offset === -width || offset + 1 === width) {
        const edge = offset < 0 ? i : i + 1,
          s = offset < 0 ? -1 : 1
        main.quad(pt(edge, sill), pt(edge, sill, 0.83), pt(edge, spring, 0.83), pt(edge, spring), lining)
        for (let j = 0; j < 13; j++) {
          const y = sill + (j * (spring - sill)) / 13,
            z = y + (spring - sill) / 16
          fine.quad(
            pt(edge, y, -0.026),
            pt(edge + 1.55 * s, y, -0.026),
            pt(edge + 1.55 * s, z, -0.026),
            pt(edge, z, -0.026),
            j % 2 ? brick : 0xab7056,
          )
        }
      }
    }
    skin(deck, top)
    main.quad(pt(i, top), pt(i + 1, top), pt(i + 1, top, 0.54), pt(i, top, 0.54), 0xafa191)
    main.quad(pt(i, deck, 0.54), pt(i + 1, deck, 0.54), pt(i + 1, top, 0.54), pt(i, top, 0.54), 0x998a78)
    if (top !== next)
      main.quad(pt(i + 1, top), pt(i + 1, next), pt(i + 1, next, 0.54), pt(i + 1, top, 0.54), 0xab9b88)
    main.triangle(
      main.vertex([0, deck, 0], 0x8a7967),
      main.vertex(pt(i, deck), 0x8a7967),
      main.vertex(pt(i + 1, deck), 0x8a7967),
    )
    // Surviving brackets on Las Bóvedas. No intact fantasy battlements.
    if (!casasola && (i % 32 === 29 || i % 32 === 3)) {
      const a = i * da
      main.box(...pt(i, deck + 0.23, -0.17), 0.26, 0.36, 0.63, 0xa29883, Math.cos(a), -Math.sin(a), true)
      bar(main, pt(i, deck - 0.23, 0.02), pt(i, deck + 0.16, -0.36), 0.2, 0x968975)
    }
    if (casasola && i % 3 === 0) {
      const y = 13.22 + rand() * 0.28
      for (let j = 0; j < 3; j++) {
        const a = y + j * 0.097
        fine.quad(
          pt(i, a, -0.022),
          pt(i + 2, a, -0.022),
          pt(i + 2, a + 0.065, -0.022),
          pt(i, a + 0.065, -0.022),
          0xb7714d,
        )
      }
    }
  }
  site.solid(0, 0, casasola ? 3.89 : 4.08)
}
