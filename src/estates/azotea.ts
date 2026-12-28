import type { Villa } from '../villas/plan.ts'
import type { Batch, V } from '../world/batch.ts'

// IGN PNOA MA (scne.es, CC BY 4.0). Measure along the long west wall
// from its north end. Keep the two surveyed plates and the open recesses
// between them. Heights of the screens and their slender supports inferred.
const run = Math.hypot(25.85, 1.95)
const ux = 25.85 / run,
  uz = 1.95 / run
function point(u: number, d: number, y: number): V {
  return [-1052 + u * ux - d * uz, y, 1238.25 + u * uz + d * ux]
}

// Each bank has one folded alloy tray. A shallow pitch drops toward the
// south. The white gap after the second module in the back row is full depth.
function bank(m: Batch, start: number, d: number, y: number, count: number) {
  const end = start + 1.1 * count
  const edge = (u: number, t: number, lift = 0) => point(u, d + 2.02 * t, y + 0.21 - 0.15 * t + lift)
  const top = [edge(start, 1), edge(end, 1), edge(end, 0), edge(start, 0)] as const
  m.quad(...top, 0xafb8bc)
  for (let i = 0; i < 4; i++) {
    const a = top[i],
      b = top[(i + 1) % 4]
    m.quad([a[0], y, a[2]], [b[0], y, b[2]], b, a, 0x747e84, 1, 1, 0, 0, 0.58, 1)
  }
  for (let i = 0; i < count; i++) {
    const a = start + i * 1.1 + 0.025,
      b = a + 1.05
    m.quad(
      edge(a, 0.985, 0.011),
      edge(b, 0.985, 0.011),
      edge(b, 0.015, 0.011),
      edge(a, 0.015, 0.011),
      i % 3 === 0 ? 0x354350 : 0x303e4c,
      1,
      1,
      0,
      0,
      0.76,
      1.12,
    )
  }
}

// Called after the flat roof and its parapet, in place of the generic roof light.
export function azotea(v: Villa, p: number[], m: Batch, y: number) {
  if (p.length !== 34 || p[0] !== -1042.75 || p[1] !== 1261.1 || v.p[0] !== -1043.45 || v.p[1] !== 1238.9)
    return false
  const white = 0xfbfaf6
  const slab = (west: number, north: number, east: number, south: number, lo: number, hi: number, tint: number) => {
    const [x, h, z] = point((west + east) / 2, (north + south) / 2, y + (lo + hi) / 2)
    m.box(x, h, z, east - west, hi - lo, south - north, tint, ux, uz, true)
  }
  // Return the outside edge of each cover to the lower terrace only.
  // No supports at street level or across the west parapet.
  function leg(u: number, d: number, top: number) {
    // Terrace and soffit already close the two ends.
    const foot = [
      [-0.09, -0.09],
      [-0.09, 0.09],
      [0.09, 0.09],
      [0.09, -0.09],
    ].map(([a, b]) => point(u + a, d + b, y - v.floor))
    for (let i = 0; i < 4; i++) {
      const a = foot[i],
        b = foot[(i + 1) % 4]
      m.quad(a, b, [b[0], y + top, b[2]], [a[0], y + top, a[2]], white, 1, 1, 0, 0, 0.86, 0.73)
    }
  }
  // The array bridges the upper storey's L-shaped north return. Pull
  // the leading edge in slightly to stay over the surveyed footprint.
  slab(1.71, 0.14, 12.1, 5.33, 0.437, 0.63, white)
  for (const [u, d] of [
    [1.96, 0.43],
    [1.96, 5.07],
    [6.47, 5.07],
  ])
    leg(u, d, 0.437)
  bank(m, 1.97, 0.38, y + 0.63, 9)
  bank(m, 1.97, 3.02, y + 0.63, 2)
  bank(m, 5.27, 3.02, y + 0.63, 6)

  // The west shade sits below the coping. Three light seams divide
  // its long white surface. The outer edge leaves the terrace visible.
  slab(2.42, 5.46, 8.46, 18.02, -0.34, -0.145, 0xf3f3ef)
  for (const d of [5.67, 11.74, 17.81]) leg(2.62, d, -0.34)
  for (const d of [8.6, 11.74, 14.88]) {
    const at = (u: number, b: number) => point(u, b, y - 0.134)
    m.quad(at(2.44, d + 0.028), at(8.27, d + 0.028), at(8.27, d - 0.028), at(2.44, d - 0.028), 0xcacaca)
  }
  // A bright transverse strip spans the southern step in the upper roof.
  slab(5.36, 20.32, 19.55, 24.02, 0.437, 0.67, white)
  for (const u of [14.32, 19.29]) leg(u, 23.79, 0.437)

  // A single dark inset in the exposed deck east of the shade. The
  // orthophoto does not resolve the space below it, so leave the deck intact.
  slab(11.58, 6.61, 16.52, 13.23, -0.025, 0.17, 0xeceae2)
  m.quad(
    point(11.8, 13.01, y + 0.181),
    point(16.3, 13.01, y + 0.181),
    point(16.3, 6.83, y + 0.181),
    point(11.8, 6.83, y + 0.181),
    0x465151,
    1,
    1,
    0,
    0,
    0.62,
    1,
  )
  return true
}
