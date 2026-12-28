import { face, moulding } from '../villas/neighbours.ts'
import { at, type Side, type Villa } from '../villas/plan.ts'
import type { Batch } from '../world/batch.ts'
import { lampUV } from '../world/windows.ts'

// DGC ground ring and IGN PNOA MA, July 2025 (scne.es, CC BY 4.0).
// The dark strip on the axis of the rill ends between the two upper
// returns. The east apron runs to the turning circle. The openings,
// joinery and depth of the two recesses are interpretations.
const bronze = 0x413d36
const brass = 0xbc9860
const limestone = 0xe0d6c5

export function palacio(v: Villa, s: Side, solid: Batch, atlas?: Batch) {
  if (v.p[0] !== -1447.15 || v.p[1] !== 1161.15) return false
  // Upper survey rings restart the side numbering.
  if (s !== v.sides[s.id / 2] || (s.id !== 34 && s.id !== 26)) return false
  const garden = s.id === 34
  const axis = garden ? 3.35 : 4.2
  const sill = v.base + (garden ? 0.58 : 0.335)
  const ceiling = v.base + v.floor
  const head = ceiling - (garden ? 0.43 : 0.45)
  const depth = garden ? -0.83 : -0.59
  const half = garden ? 1.64 : 1.84
  const left = axis - half,
    right = axis + half
  const p = (x: number, y: number, d = 0) => at(s, x, y, d)
  const panel = (x: number, y: number, d: number, w: number, h: number, tint: number, low = 1, high = 1) =>
    face(solid, s, x, y, d, w, h, tint, low, high)
  const box = (x: number, y: number, d: number, w: number, h: number, t: number, tint: number) =>
    moulding(solid, s, x, y, d, w, h, t, tint)
  function wall(a: number, b: number, lo = v.base, hi = ceiling) {
    // Preserve the height coordinate across the lintels and piers.
    solid.quad(
      p(a, lo),
      p(b, lo),
      p(b, hi),
      p(a, hi),
      v.lime,
      1,
      (hi - lo) / v.floor,
      0,
      (lo - v.base) / v.floor,
      0.86,
      1,
    )
  }
  function opening(a: number, b: number, low: number, back: number, lip: number) {
    wall(a, b, v.base, low)
    wall(a, b, head, ceiling)
    const tint = back < -0.5 ? limestone : 0xece7dd
    for (const x of [a, b]) {
      solid.quad(p(x, low, back), p(x, head, back), p(x, head), p(x, low), tint, 1, 1, 0, 0, 0.56, 0.94)
    }
    const edge = low === sill ? -0.04 : 0
    solid.quad(p(a, head, back), p(b, head, back), p(b, head, edge), p(a, head, edge), 0xaca599)
    solid.quad(p(a, low, lip), p(b, low, lip), p(b, low, back), p(a, low, back), limestone, 1, 1, 0, 0, 1, 0.56)
    // Return the doorstep into the slope, even on the low side of the drive.
    const bottom = low === sill ? low - 0.2 : low - 0.068
    panel((a + b) / 2, bottom, lip, b - a, low - bottom, v.stone, 0.68, 1)
    for (const x of [a, b]) solid.quad(p(x, bottom), p(x, bottom, lip), p(x, low, lip), p(x, low), v.stone)
    if (low !== sill) solid.quad(p(a, bottom), p(b, bottom), p(b, bottom, lip), p(a, bottom, lip), 0xbeb4a3)
  }
  function glass(a: number, b: number, y: number, d: number, style: number) {
    atlas!.quad(p(a, y, d), p(b, y, d), p(b, head - 0.07, d), p(a, head - 0.07, d), 0xffffff, 1, 1, 0, 16 * style)
  }
  // Pair the two garden windows beneath the projecting west room.
  // The narrower windows either side of the drive have timber screens.
  const bays = garden
    ? [
        [6.58, 8.76],
        [9.34, 11.52],
      ]
    : [
        [0.49, 1.84],
        [6.52, 7.69],
      ]
  const door = garden ? 0.93 : 1.08
  const awning = garden ? 1.43 : 0.65
  if (atlas) {
    let start = 0
    function bay(a: number, b: number, cell: number) {
      const y = sill + (garden ? 0.23 : 0.09)
      wall(start, a)
      opening(a, b, y, -0.245, 0.082)
      panel((a + b) / 2, y, -0.245, b - a, head - y, bronze, 0.79, 0.49)
      glass(a + 0.064, b - 0.064, y + 0.07, -0.224, cell)
      start = b
    }
    if (!garden) bay(bays[0][0], bays[0][1], 35)
    wall(start, left)
    opening(left, right, sill, depth, 0.195)
    start = right
    if (garden) bay(bays[0][0], bays[0][1], 34)
    bay(bays[1][0], bays[1][1], 35)
    wall(start, s.w)

    // Keep the dark recess, jambs and broad timber panels when the
    // near batch drops away. Use the hall scene for both sidelights.
    panel(axis, sill, depth, half * 2, head - sill, bronze, 0.78, 0.42)
    glass(left + 0.071, axis - door - 0.061, sill + 0.081, depth + 0.022, 36)
    glass(axis + door + 0.061, right - 0.071, sill + 0.081, depth + 0.022, 36)
    for (const sign of [-1, 1]) {
      panel(
        axis + (sign * door) / 2,
        sill + 0.029,
        depth + 0.035,
        door - 0.016,
        head - sill - 0.084,
        sign < 0 ? 0x80573c : 0x875c40,
        0.89,
        0.52,
      )
      const x = axis + sign * (half + 0.201)
      box(x, (v.base + head) / 2, 0.04, 0.39, head - v.base + 0.016, 0.128, limestone)
    }
    // A thin dark cap along the rill, a pale limestone entablature
    // facing the drive. Both sit below the existing terrace edge.
    box(axis, head + 0.089, awning / 2 - 0.02, 2 * half + 0.876, 0.178, awning + 0.04, garden ? bronze : limestone)
    return true
  }

  // Flush joints, bronze stiles, return pulls and shielded lamps.
  for (const sign of [-1, 1]) {
    const jamb = axis + sign * (half + 0.201)
    for (let i = 1; i < 5; i++) panel(jamb, sill + ((head - sill) * i) / 5, 0.109, 0.383, 0.012, 0xb9afa1)
    const u = axis + sign * 0.119
    const mid = sill + 1.11
    for (const y of [mid - 0.405, mid + 0.405]) box(u, y, depth + 0.104, 0.038, 0.04, 0.149, bronze)
    box(u, mid, depth + 0.183, 0.036, 0.944, 0.039, brass)
    for (let i = 1; i < 7; i++) {
      const x = axis + (sign * door * i) / 7
      panel(x, sill + 0.036, depth + 0.041, 0.012, head - sill - 0.1, 0x4b3225, 0.9, 0.54)
    }
    panel(axis + (sign * door) / 2, sill + 0.043, depth + 0.045, door - 0.037, 0.075, 0x70553a)
    box(axis + sign * (door + 0.024), (sill + head) / 2, depth + 0.043, 0.052, head - sill - 0.02, 0.085, bronze)
    const h = sill + 1.574
    box(jamb, h, 0.141, 0.127, 0.384, 0.093, bronze)
    solid.quad(
      p(jamb - 0.038, h - 0.137, 0.192),
      p(jamb + 0.038, h - 0.137, 0.192),
      p(jamb + 0.038, h + 0.137, 0.192),
      p(jamb - 0.038, h + 0.137, 0.192),
      0xffe6bc,
      0,
      0,
      lampUV,
      1.08,
    )
  }
  // Set the timber soffit just inside the leading metal edge.
  const l = left - 0.292,
    r = right + 0.292
  solid.quad(
    p(l, head - 0.012, 0.112),
    p(r, head - 0.012, 0.112),
    p(r, head - 0.012, awning - 0.067),
    p(l, head - 0.012, awning - 0.067),
    0x937154,
    1,
    1,
    0,
    0,
    0.69,
    1,
  )
  for (const sign of [-1, 1]) {
    const x = axis + sign * 1.15
    const spot = (dx: number, d: number) => p(x + dx, head - 0.018, awning * 0.57 + d)
    solid.quad(
      spot(-0.042, -0.042),
      spot(0.042, -0.042),
      spot(0.042, 0.042),
      spot(-0.042, 0.042),
      0xffeac3,
      0,
      0,
      lampUV,
      1.24,
    )
  }
  panel(axis, head + 0.024, awning + 0.006, 2 * half + 0.86, 0.027, garden ? 0x88765d : 0xbcb0a1)
  for (const [a, b] of bays) {
    const y = sill + (garden ? 0.23 : 0.09)
    if (garden) {
      box((a + b) / 2, (y + head) / 2, -0.19, 0.051, head - y - 0.035, 0.087, bronze)
    } else {
      for (let k = 0; k < 5; k++) {
        const x = a < axis ? a + 0.074 + k * 0.128 : b - 0.074 - k * 0.128
        box(x, (y + head) / 2, -0.051, 0.061, head - y + 0.012, 0.171, k % 2 ? 0x7f5d43 : 0x735139)
      }
    }
  }
  return true
}
