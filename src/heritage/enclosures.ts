import { random } from '../math.ts'
import { bar, frame } from './site.ts'
import type { P, Site } from './site.ts'

/** Fractured low courses in the excavations. Sample the slope along the crest,
 * keep the rubble bonded and sink both ends into the ground. */
export function remains(site: Site, a: P, b: P, h: number, width = 0.57, tint = 0xc4a789) {
  const { stone, fine } = site
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]),
    n = Math.max(2, Math.ceil(len / 0.46))
  const ux = (b[0] - a[0]) / len,
    uz = (b[1] - a[1]) / len
  const f = frame(a[0], a[1], Math.atan2(uz, ux))
  const rand = random(Math.round(1e5 * a[0] + 2e3 * b[1]))
  const w = width / 2
  const points = Array.from({ length: n + 1 }, (_, i) => {
    const u = (len * i) / n,
      [x, , z] = f(u, 0, 0)
    const y = site.ground(x, z)
    return {
      u,
      y,
      l: y + h * (0.81 + rand() * 0.23),
      r: y + h * (0.79 + rand() * 0.21),
      d: w * (0.85 + rand() * 0.26),
    }
  })
  for (let i = 0; i < n; i++) {
    const p = points[i],
      q = points[i + 1]
    for (const s of [-1, 1]) {
      const hi = s < 0 ? p.l : p.r,
        end = s < 0 ? q.l : q.r
      stone.quad(
        f(p.u, p.y - 0.29, s * w),
        f(q.u, q.y - 0.29, s * w),
        f(q.u, end, s * q.d),
        f(p.u, hi, s * p.d),
        tint,
        (q.u - p.u) / 3.1,
        (h + 0.29) / 3.1,
        p.u / 3.1,
        0,
        0.53,
        1,
      )
    }
    stone.quad(
      f(p.u, p.l, -p.d),
      f(q.u, q.l, -q.d),
      f(q.u, q.r, q.d),
      f(p.u, p.r, p.d),
      0xe0c9a9,
      (q.u - p.u) / 3.1,
      width / 3.1,
      p.u / 3.1,
      0.33,
    )
    if (rand() > 0.31) {
      const [x, , z] = f((p.u + q.u) / 2, 0, (rand() - 0.5) * w)
      const size = 0.065 + rand() * Math.min(0.098, w * 0.47)
      fine.cylinder(
        x,
        (p.l + p.r + q.l + q.r) / 4 - h * 0.23,
        z,
        size * 1.08,
        size * 0.69,
        h * 0.23 + rand() * 0.094,
        5,
        rand() > 0.5 ? 0x9a8069 : 0xb69c80,
      )
    }
  }
  for (const p of [points[0], points[n]])
    stone.quad(
      f(p.u, p.y - 0.28, -w),
      f(p.u, p.y - 0.28, w),
      f(p.u, p.r, p.d),
      f(p.u, p.l, -p.d),
      tint,
      width / 3,
      h / 3,
    )
  if (h > 0.38) site.barrier(a, b, Math.max(w, 0.4))
}

export function fence(site: Site, a: P, b: P, high: boolean) {
  const { main, fine } = site
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  const n = Math.ceil(len / 3.35),
    h = high ? 1.91 : 1.61,
    wall = high ? 0.72 : 0.22
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]),
    f = frame(a[0], a[1], angle)
  const ux = Math.cos(angle),
    uz = Math.sin(angle)
  const metal = high ? 0x555f5a : 0x4a5353
  for (let i = 0; i <= n; i++) {
    const u = (len * i) / n,
      v = (len * (i + 1)) / n
    const [x, , z] = f(u, 0, 0)
    const y = site.ground(x, z)
    main.box(x, y + h / 2, z, 0.073, h + 0.12, 0.073, metal, ux, uz)
    if (i === n) break
    const [xx, , zz] = f(v, 0, 0)
    const yy = site.ground(xx, zz)
    const c = high ? 0xe3d9c3 : 0xa69986
    for (const side of [-0.134, 0.134])
      main.quad(
        f(u, y - 0.25, side),
        f(v, yy - 0.25, side),
        f(v, yy + wall, side),
        f(u, y + wall, side),
        c,
        1,
        1,
        0,
        0,
        0.69,
        1,
      )
    main.quad(f(u, y + wall, 0.134), f(v, yy + wall, 0.134), f(v, yy + wall, -0.134), f(u, y + wall, -0.134), c)
    bar(main, f(u, y + h, 0), f(v, yy + h, 0), 0.042, metal)
    for (let k = 0; k < 6; k++) {
      const dh = wall + ((h - wall) * k) / 6
      fine.quad(f(u, y + dh, 0), f(v, yy + dh, 0), f(v, yy + dh + 0.014, 0), f(u, y + dh + 0.014, 0), metal)
    }
    for (let k = 1; k < 14; k++) {
      const t = k / 14,
        m = u + (v - u) * t,
        foot = y + (yy - y) * t
      fine.quad(
        f(m - 0.006, foot + wall, 0),
        f(m + 0.006, foot + wall, 0),
        f(m + 0.006, foot + h, 0),
        f(m - 0.006, foot + h, 0),
        metal,
      )
    }
  }
  site.barrier(a, b, 0.45)
}

export function marker(site: Site, x: number, z: number, angle: number, row: 0 | 1) {
  const f = frame(x, z, angle),
    y = site.ground(x, z)
  const ux = Math.cos(angle),
    uz = Math.sin(angle)
  for (const sign of [-1, 1]) {
    const [u, , v] = f(sign * 0.83, 0, 0)
    site.main.box(u, y + 0.73, v, 0.054, 1.76, 0.082, 0x434943, ux, uz)
  }
  site.main.box(x, y + 1.43, z, 2.4, 0.64, 0.099, 0x414e4e, ux, uz, true)
  site.sign(row, f, 0, y + 1.14, 0.058, 2.32)
  site.solid(x, z, 0.58)
}
