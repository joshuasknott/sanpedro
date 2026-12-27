import type { Batch, V } from '../world/batch.ts'
import { bar } from '../heritage/site.ts'

// The northeast elevation of the last wing in heritage/resort.ts looks
// straight down the beach. Keep its rear, roof, return walls and slab datum.
// The nine existing bays have hoods up to 0.46 m beyond the 5.25 m wall.
// The new reveals enclose that trim, including the near-only shutters.
export const bay = (Math.SQRT2 * 30) / 9
const storey = 3.24
export const runs = [
  [0, 2, 8.22],
  [2, 2, 7.88],
  [4, 1, 8.42],
  [5, 2, 7.94],
  [7, 2, 8.22],
] as const
const lime = 0xf5ecdb,
  lip = 0xfff7e6,
  sand = 0xcbb393,
  bronze = 0x394443
const cedar = 0x986443,
  dark = 0x523d30

export function terraces(stone: Batch, trim: Batch, close: Batch, glass: Batch) {
  // Draw large surfaces with their own shaded reveals. The wing is well
  // outside the close shadow map in the opening shot.
  function pane(x: number, y: number, z: number, w: number, h: number, color: number, foot: number, head: number) {
    trim.quad([x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y + h, z], color, 1, 1, 0, 0, foot, head)
  }

  function room(x: number, y: number, i: number, j: number) {
    const left = x - bay / 2 + 0.13
    const width = bay - 0.26
    const shade = (i * 7 + j * 13) % 11
    // Sliding lights, the dark reflected treeline and a brighter band of sky.
    pane(left, y, 5.74, width, 3.06, 0x302d28, 0.75, 0.53)
    for (let k = 0; k < 3; k++) {
      const a = left + 0.072 + (k * (width - 0.075)) / 3
      const w = (width - 0.075) / 3 - 0.069
      const tint = [0x67818a, 0x637d7d, 0x567483, 0x778482][(shade + k) % 4]
      pane(a, y + 0.1, 5.81, w, 1.34, tint, 0.14, 0.37)
      pane(a, y + 1.44, 5.81, w, 1.31, tint, 0.91, 0.21)
      if (k < 2) close.box(a + w + 0.034, y + 1.43, 5.846, 0.069, 2.72, 0.09, bronze)
    }
    // Gathered linen at one or both jambs. Keep these behind the screens.
    for (const side of [-1, 1]) {
      if (shade < 5 && side === 1) continue
      const w = 0.2 + 0.095 * ((shade + side + 5) % 6)
      const a = x + side * (width / 2 - 0.09 - w / 2) - w / 2
      pane(a, y + 0.1, 5.87, w, 2.64, 0xc2b298, 0.67, 0.35)
      for (let n = 1; n < 5; n++) {
        const u = a + (w * n) / 5
        close.quad(
          [u, y + 0.1, 5.89],
          [u + 0.026, y + 0.1, 5.89],
          [u + 0.018, y + 2.74, 5.89],
          [u, y + 2.74, 5.89],
          0x796c5e,
        )
      }
    }
    trim.box(x, y + 2.88, 5.89, width, 0.27, 0.24, sand, 1, 0, true)
    if (shade === 1 || shade === 3 || shade === 4 || shade === 9) {
      const side = shade % 2 ? 1 : -1,
        u = x + side * (width / 2 - 0.63)
      trim.box(u, y + 1.42, 6.03, 1.26, 2.72, 0.094, dark)
      for (let k = -4; k <= 4; k++) {
        close.box(u + k * 0.135, y + 1.42, 6.1, 0.097, 2.67, 0.107, cedar, 0.94, -0.341)
      }
    }
  }

  // Shade cloth hung on paired folding brackets, with a sewn front valance.
  function awning(x: number, y: number, front: number, ochre: boolean) {
    const w = bay - 0.59,
      a = x - w / 2
    const end = front + 0.32
    for (let k = 0; k < 11; k++) {
      const u = a + (k * w) / 11,
        v = u + w / 11
      const tint = k % 2 ? 0xf5e3c0 : ochre ? 0xd8ae79 : 0xb4b798
      trim.quad([u, y + 2.85, 6.2], [u, y + 2.29, end], [v, y + 2.29, end], [v, y + 2.85, 6.2], tint)
      trim.quad([u, y + 2.15, end], [v, y + 2.15, end], [v, y + 2.29, end], [u, y + 2.29, end], tint)
    }
    trim.box(x, y + 2.84, 6.13, w + 0.12, 0.15, 0.24, bronze, 1, 0, true)
    for (const u of [a + 0.1, a + w - 0.1]) {
      close.box(u, y + 2.26, 5.89, 0.11, 0.21, 0.24, bronze)
      bar(close, [u, y + 2.26, 5.98], [u, y + 2.48, front - 0.79], 0.056, bronze)
      bar(close, [u, y + 2.48, front - 0.79], [u, y + 2.24, end], 0.056, bronze)
    }
    close.box(x, y + 2.25, end - 0.036, w, 0.066, 0.08, bronze)
  }

  // Group rooms in projecting pairs with clipped corners and a returned
  // handrail. The glass and capping follow exactly the same perimeter.
  function deck(a: number, b: number, y: number, f: number, roof: boolean) {
    const plan = [
      [a, 5.2],
      [a, f - 0.52],
      [a + 0.52, f],
      [b - 0.52, f],
      [b, f - 0.52],
      [b, 5.2],
    ]
    const mid: V = [(a + b) / 2, y, 6.3]
    const bottom: V = [mid[0], y - 0.26, mid[2]]
    for (let k = 1; k < plan.length; k++) {
      const [x, z] = plan[k - 1],
        [xx, zz] = plan[k]
      const p: V = [x, y, z],
        q: V = [xx, y, zz]
      const l: V = [x, y - 0.26, z],
        r: V = [xx, y - 0.26, zz]
      trim.triangle(trim.vertex(mid, sand), trim.vertex(p, sand), trim.vertex(q, sand))
      trim.triangle(trim.vertex(bottom, 0xb8a58e), trim.vertex(r, 0xb8a58e), trim.vertex(l, 0xb8a58e))
      trim.quad(l, r, q, p, lip, 1, 1, 0, 0, 0.73, 1)
      const span = Math.hypot(xx - x, zz - z),
        ux = (xx - x) / span,
        uz = (zz - z) / span
      const cx = (x + xx) / 2,
        cz = (z + zz) / 2
      // Side walls already fill these returns up to the projecting nose.
      if (k === 1 || k === 5) continue
      const h = roof ? 0.65 : 0.32
      trim.box(cx, y + h / 2, cz, span, h, 0.15, lime, ux, uz)
      trim.box(cx, y + h, cz, span + 0.025, 0.07, 0.18, sand, ux, uz, true)
      if (roof) continue
      trim.box(cx, y + 1.05, cz, span + 0.02, 0.066, 0.084, bronze, ux, uz, true)
      glass.quad(
        [x, y + h, z],
        [xx, y + h, zz],
        [xx, y + 1.04, zz],
        [x, y + 1.04, z],
        0x779c9d,
        1,
        1,
        0,
        0,
        0.45,
        1.25,
      )
      const count = Math.ceil(span / 1.6)
      for (let n = 0; n < count; n++) {
        const u = x + ((xx - x) * n) / count,
          v = z + ((zz - z) * n) / count
        trim.box(u, y + 0.69, v, 0.049, 0.72, 0.067, bronze, ux, uz)
      }
    }
    // Close the strip at the existing hotel wall.
    trim.triangle(trim.vertex(mid, sand), trim.vertex([b, y, 5.2], sand), trim.vertex([a, y, 5.2], sand))
    trim.triangle(
      trim.vertex(bottom, sand),
      trim.vertex([a, y - 0.26, 5.2], sand),
      trim.vertex([b, y - 0.26, 5.2], sand),
    )
  }

  for (const [start, count, f] of runs) {
    const a = start * bay + 0.106,
      b = a + bay * count - 0.212
    // The ground drops towards the sea. The stone skirt reaches below grade
    // even at the exposed south corner.
    stone.box((a + b) / 2, -1.39, (f + 4.8) / 2, b - a + 0.21, 2.36, f - 5.64, 0xbca88b)
    for (let j = 0; j <= 3; j++) deck(a, b, j * storey, f, j === 3)
    for (let i = start; i < start + count; i++) {
      const x = (i + 0.5) * bay
      for (let j = 0; j < 3; j++) {
        const y = j * storey
        room(x, y, i, j)
        if ([2, 6, 10, 13, 14, 17, 18, 21, 25].includes(j * 9 + i)) awning(x, y, f, i % 3 !== 0)
      }
    }
  }
  for (let i = 0; i <= 9; i++) {
    const x = i * bay
    const sides = runs.filter(([a, n]) => i === a || i === a + n)
    const deep = sides.length > 0,
      end = deep ? Math.max(...sides.map((run) => run[2])) - 0.49 : 6.59
    stone.box(x, 4.76, (5.17 + end) / 2, 0.26, 9.72, end - 5.17, lime)
    // Close the slot between the paired deck slabs above the partition.
    if (deep) trim.box(x, 9.97, (5.2 + end) / 2, 0.25, 0.8, end - 5.2, lime)
    if (deep) trim.box(x, 4.76, end, 0.28, 9.72, 0.14, lip)
  }

  // Timber shade frames sit over the terrace roof, away from the existing
  // rear pergolas, vent stacks and air handling units.
  for (const [i, n] of [
    [0, 2],
    [4, 1],
    [7, 2],
  ]) {
    const x = (i + n / 2) * bay,
      w = n * bay - 0.95
    for (const d of [4.19, 7.38]) {
      for (let k = 0; k <= n; k++) trim.box(x - w / 2 + (k * w) / n, 10.73, d, 0.16, 2.1, 0.16, cedar)
      trim.box(x, 11.72, d, w + 0.64, 0.21, 0.19, dark, 1, 0, true)
    }
    for (let k = 0; k <= 6 * n; k++) {
      trim.box(x - w / 2 + (k * w) / (6 * n), 11.9, 5.78, 0.126, 0.16, 4.12, cedar, 1, 0, true)
    }
  }

  // Seaward return. The old narrow stair lights are centred 1.30 m from
  // the axis. Reveal and shade them without extending past the end wall.
  for (let j = 0; j < 3; j++) {
    const y = j * storey
    trim.box(-0.25, y + 2.69, 1.3, 0.64, 0.14, 1.59, lip, 1, 0, true)
    for (const d of [0.71, 1.89]) trim.box(-0.16, y + 1.76, d, 0.34, 1.79, 0.16, sand)
    for (let k = 0; k < 8; k++) close.box(-0.28, y + 1.1 + k * 0.205, 1.3, 0.16, 0.074, 1.04, cedar)
    trim.box(-0.065, y + 0.03, 0, 0.18, 0.17, 10.49, lime)
  }
}
