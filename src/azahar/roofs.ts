import type { V } from '../world/batch.ts'
import { bar, frame, tri, type P, type Site } from '../heritage/site.ts'

const cap = 0xf2f0eb
const lip = 0xbcb9b6

// The white roofs have deep, horizontal cement courses. The top of each
// course falls to its outer lip. Keeping a separate edge normal makes the
// thin shadow under every step legible from the pavement.
function hip(site: Site, y: number, x: number, z: number, width: number, depth: number, courses: number, cut = 0) {
  const m = site.lime
  const rise = 0.212
  const step = (depth / 2 - 0.23) / courses
  function contour(i: number, h: number) {
    const dx = width / 2 - i * step,
      dz = depth / 2 - i * step
    const bevel = (cut * dz * 2) / depth
    const ring: P[] = cut
      ? [
          [-dx, -dz + bevel],
          [-dx, dz - bevel],
          [-dx + bevel, dz],
          [dx - bevel, dz],
          [dx, dz - bevel],
          [dx, -dz + bevel],
          [dx - bevel, -dz],
          [-dx + bevel, -dz],
        ]
      : [
          [-dx, -dz],
          [-dx, dz],
          [dx, dz],
          [dx, -dz],
        ]
    return ring.map(([a, b]): V => [x + a, h, z + b])
  }
  function ring(a: V[], b: V[], color: number, shadow = 1) {
    for (let i = 0; i < a.length; i++) {
      const next = (i + 1) % a.length
      m.quad(a[i], a[next], b[next], b[i], color, 1, 1, 0, 0, shadow, 1)
    }
  }
  const soffit = contour(0, y)
  for (let i = 0; i < soffit.length; i++) {
    const a = soffit[i],
      b = soffit[(i + 1) % soffit.length]
    tri(site.main, [x, y, z], b, a, 0xdedcd5)
  }
  let lower = soffit
  for (let i = 0; i <= courses; ++i) {
    const top = contour(i, y + i * rise + 0.105)
    ring(lower, top, i ? lip : 0xaba9a7, 0.82)
    if (i === courses) {
      for (let k = 0; k < top.length; k++) tri(site.main, [x, top[0][1], z], top[k], top[(k + 1) % top.length], cap)
    } else {
      lower = contour(i + 1, y + (i + 1) * rise)
      ring(top, lower, i % 4 === 1 ? 0xedece9 : cap)
    }
  }
}

function chimney(site: Site, x: number, z: number, base: number, height: number) {
  const m = site.lime
  m.box(x, base + height / 2, z, 0.61, height, 0.6, 0xf7f5f1)
  const top = base + height
  m.box(x, top, z, 0.76, 0.08, 0.73, 0xeae8e1)
  site.main.box(x, top + 0.145, z, 0.52, 0.24, 0.5, 0x584e46)
  for (const u of [-0.276, 0, 0.276])
    for (const v of [-0.256, 0.256]) m.box(x + u, top + 0.155, z + v, 0.07, 0.24, 0.081, 0xfaf9f3)
  for (let i = 0; i < 3; i++)
    m.box(
      x,
      top + 0.3 + i * 0.085,
      z,
      0.84 - 0.19 * i,
      0.087,
      0.82 - 0.19 * i,
      i === 0 ? 0xb6b4b1 : 0xe3e2df,
      1,
      0,
      true,
    )
}

// A timber-lined pitched canopy. Work from the outer gable back to the
// lintel, including the underside, visible when looking up from the porch.
function gable(
  site: Site,
  x: number,
  z: number,
  bearing: number,
  y: number,
  half: number,
  depth: number,
  n: number,
) {
  const p = frame(x, z, bearing)
  const slope = 0.453,
    step = half / n
  const ridge = y + slope * half
  for (const side of [-1, 1]) {
    function edge(u: number, h: number, d: number) {
      // The loggia runs into a V in the upper outline. Tuck each rear
      // course into that return instead of stopping at a straight lintel.
      const run = side < 0 ? 2.26 : 2.34
      const back = side < 0 ? 1.98 : 2.16
      const extra = bearing === 0 ? Math.max(0, 1.87 - (back * u) / run) : 0
      return p(side * u, h, d * (1 + extra / depth))
    }
    for (let i = 0; i < n; i++) {
      const u = half - step * i,
        v = u - step
      const h = y + slope * step * i,
        b = h + 0.1,
        c = h + step * slope
      const wall = (a: number, t: number, r: number, s: number, color: number) => {
        site.lime.quad(edge(a, t, -depth), edge(a, t, 0), edge(r, s, 0), edge(r, s, -depth), color)
      }
      wall(u, h, u, b, lip)
      wall(u, b, v, c, cap)
      for (const d of [0, -depth]) {
        site.main.quad(edge(u, h - 0.24, d), edge(u, b, d), edge(v, c, d), edge(v, c - 0.24, d), 0xe9e7e4)
      }
    }
    const corner = (u: number, d: number) => edge(u, ridge - slope * u - 0.24, d)
    site.stone.quad(
      corner(half, -depth),
      corner(half, 0),
      corner(0, 0),
      corner(0, -depth),
      0xd6b698,
      depth / 6.14,
      half / 2.88,
    )
    for (const d of [-0.105, -depth + 0.1]) {
      bar(site.lime, corner(half, d), corner(0, d), 0.224, 0xfaf6ee)
    }
    const along = half - 0.21
    bar(site.lime, corner(along, 0), corner(along, -depth), 0.277, 0xf7f3ec)
    bar(site.fine, corner(half - 0.42, -0.24), corner(0, -0.24), 0.048, 0xdcba87)
  }
}

export const porch = frame(-10.29, -1.47, Math.atan2(-2.94, -2.46))
export const span = 4.5

export function roofs(site: Site, y: number) {
  hip(site, y + 6.69, -7.85, 4.96, 16.55, 10.81, 11)
  hip(site, y + 6.69, -24.2, 7.64, 8.66, 6.26, 6)
  hip(site, y + 6.69, -14.265, -2.3, 6.19, 6.17, 6, 1.27)
  hip(site, y + 3.25, -32.0, -1.14, 12.23, 6.56, 6)

  // Roof plant and vents stand behind the low connecting parapet.
  for (const [x, z, w] of [
    [-22.2, 2.5, 1.1],
    [-20.81, 2.5, 0.93],
    [-17.92, -1.29, 1.21],
  ]) {
    site.main.box(x, y + 6.78, z, w, 0.74, 0.53, 0xb6b3aa)
    site.main.box(x, y + 7.17, z, w + 0.03, 0.05, 0.58, 0xe6e4db)
    for (let i = 0; i < 7; i++) site.fine.box(x, y + 6.545 + i * 0.078, z - 0.268, w * 0.82, 0.033, 0.018, 0x746e61)
  }
  chimney(site, -0.44, 6.91, y + 6.5, 1.8)
  chimney(site, -24.4, 1.66, y + 6.33, 1.42)

  const tip = porch(0, 0, span)
  gable(site, tip[0], tip[2], Math.atan2(-2.94, -2.46), y + 4.53, 2.097, span + 0.23, 5)
  gable(site, -17.93, 13.99, 0, y + 4.09, 3.36, 8.09, 8)
}
