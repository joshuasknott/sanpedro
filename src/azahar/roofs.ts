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
  // In the plane of the two front piers the entry rake rises about
  // three units in four. Only its grey cement cap projects past the render.
  const entrance = bearing !== 0
  const nose = entrance ? 0.045 : 0
  const drop = entrance ? 0.13 : 0.04
  const slope = entrance ? 0.75 : 0.453,
    step = half / n
  const ridge = y + slope * half
  for (const side of [-1, 1]) {
    function edge(u: number, h: number, d: number) {
      // The loggia runs into a V in the upper outline. Tuck each rear
      // course into that return instead of stopping at a straight lintel.
      const run = side < 0 ? 2.26 : 2.34
      const back = side < 0 ? 1.98 : 2.16
      const extra = !entrance ? Math.max(0, 1.87 - (back * u) / run) : 0
      return p(side * u, h, d * (1 + extra / depth))
    }
    for (let i = 0; i < n; i++) {
      const u = half - step * i,
        v = u - step
      const h = y + slope * step * i,
        b = h + 0.1,
        c = h + step * slope
      const wall = (a: number, t: number, r: number, s: number, color: number, front = nose) => {
        site.lime.quad(edge(a, t, -depth), edge(a, t, front), edge(r, s, front), edge(r, s, -depth), color)
      }
      // Close the full drop from the first course to the timber soffit.
      // This is the long white return visible from the entrance bend.
      if (!i) wall(u, h - 0.283, u, h - drop, 0xf6f2eb, 0)
      wall(u, i ? h : h - drop, u, b, lip)
      wall(u, b, v, c, cap)
      // The grey cement edge follows the steps above, but has one
      // continuous rake below. Split the existing face at that arris.
      if (!entrance)
        site.main.quad(
          edge(u, h - 0.24, 0),
          edge(u, h - 0.04, 0),
          edge(v, c - 0.04, 0),
          edge(v, c - 0.24, 0),
          0xe9e7e4,
        )
      site.main.quad(
        edge(u, h - drop, nose),
        edge(u, b, nose),
        edge(v, c, nose),
        edge(v, c - drop, nose),
        entrance ? 0x7d7b7e : lip,
      )
      site.main.quad(
        edge(u, h - 0.24, -depth),
        edge(u, b, -depth),
        edge(v, c, -depth),
        edge(v, c - 0.24, -depth),
        0xe9e7e4,
      )
    }
    const corner = (u: number, d: number) => edge(u, ridge - slope * u - 0.24, d)
    // The lime beam runs all the way to the outside face. The lining
    // starts at its inner shoulder, so looking up from the bend reveals
    // a single white return instead of a strip of exposed timber.
    // At the entrance the beam spans the whole pier head. The garden
    // canopy already has a deep bearer cast into the terrace slab.
    const inner = entrance ? 1.44 : half - 0.348
    const bottom = (u: number, d: number) => edge(u, y - 0.283, d)
    site.lime.quad(bottom(half, 0), bottom(half, -depth), bottom(inner, -depth), bottom(inner, 0), 0xf7f3ec)
    site.lime.quad(
      bottom(inner, 0),
      bottom(inner, -depth),
      corner(inner, -depth),
      corner(inner, 0),
      0xf7f3ec,
      1,
      1,
      0,
      0,
      1,
      0.79,
    )
    for (const d of [0, -depth]) {
      if (entrance && d === 0) continue
      site.lime.quad(bottom(half, d), corner(half, d), corner(inner, d), bottom(inner, d), 0xf7f3ec)
    }
    const reveal = entrance ? -0.19 : 0
    site.stone.quad(
      corner(inner, -depth),
      corner(inner, reveal),
      corner(0, reveal),
      corner(0, -depth),
      entrance ? 0xfaf6dc : 0xd6b698,
      (depth + reveal) / 6.14,
      inner / (entrance ? 1.93 : 2.88),
      0,
      0,
      0.81,
      1,
    )
    if (entrance) {
      // Mitre the two halves of the plaster rake on the ridge plane.
      // Keep the drip underside continuous across the stepped courses.
      const drip = (u: number, d = 0) => edge(u, ridge - slope * u - drop, d)
      const lintel = (u: number, d = 0) => edge(u, ridge - slope * u - 0.6, d)
      site.main.quad(drip(0), drip(0, nose), drip(half, nose), drip(half), 0x57565a)
      site.lime.quad(bottom(half, 0), drip(half), drip(inner), bottom(inner, 0), 0xf7f3ec)
      site.lime.quad(lintel(inner), drip(inner), drip(0), lintel(0), 0xf7f3ec)
      site.lime.quad(lintel(0), lintel(0, reveal), lintel(inner, reveal), lintel(inner), 0xeae3d5)
      site.lime.quad(lintel(0, reveal), corner(0, reveal), corner(inner, reveal), lintel(inner, reveal), 0xeae3d5)
    } else {
      for (const d of [-0.105, -depth + 0.1]) {
        // Bury the cut ends inside the bearer, short of the outside corner.
        bar(site.lime, corner(inner + 0.112, d), corner(0, d), 0.224, 0xfaf6ee)
      }
    }
    bar(site.fine, corner(inner, -0.24), corner(0, -0.24), 0.048, 0xdcba87)
    if (entrance) {
      // Two small fillets in the shade of the timber lining, running
      // from the entrance rake to the wall. The upper one is wider.
      const top = ridge - slope * inner - 0.24
      for (const [offset, w] of [
        [0.021, 0.074],
        [0.057, 0.043],
      ]) {
        const end = (d: number) => edge(inner + 0.006 - w / 2, top - offset, d)
        bar(site.fine, end(-depth + 0.19), end(reveal), w, 0xd1c5b4)
      }
    }
  }
}

export const porch = frame(-10.29, -1.47, Math.atan2(-2.94, -2.46))
export const span = 4.5

export function roofs(site: Site, y: number) {
  hip(site, y + 6.69, -7.85, 4.96, 16.55, 10.81, 11)
  // Retain the rear eave at 4.51. The front eave ends over the
  // chairs, leaving the outer metre of the west balcony open to sky.
  hip(site, y + 6.69, -24.2, 7.12, 8.66, 5.22, 6)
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
  gable(site, tip[0], tip[2], Math.atan2(-2.94, -2.46), y + 4.53, 2.02, span + 0.23, 5)
  gable(site, -17.93, 13.99, 0, y + 4.09, 3.36, 8.09, 8)
}
