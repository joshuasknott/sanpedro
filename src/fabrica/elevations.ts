import type { Batch, V } from '../world/batch.ts'
import { depth, eave, join, length, lime, spring } from './roof.ts'

const steel = 0x302f2e,
  stone = 0xbab2a5
const bottom = -1.9

export function elevations(
  shell: Batch,
  trim: Batch,
  fine: Batch,
  art: Batch,
  grade: (x: number, z: number) => number,
) {
  // UVs in canvas pixels, measured from the atlas's top left.
  function image(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    u: number,
    v: number,
    du: number,
    dv: number,
  ) {
    art.quad(
      [x, y, z],
      [x + w, y, z],
      [x + w, y + h, z],
      [x, y + h, z],
      0xffffff,
      du / 1024,
      dv / 512,
      u / 1024,
      1 - (v + dv) / 512,
    )
  }

  for (const rear of [false, true]) {
    const s = rear ? -1 : 1
    const z = rear ? -depth : 0

    const point = (x: number, y: number, d = 0): V => [x, y, z + s * d]
    function wall(l: number, r: number, b: number, t: number) {
      // Keep the same wash across the lintels, sills and full-height piers.
      const shade = (y: number) => 0.64 + (0.36 * (y - bottom)) / ((l >= join ? spring : eave) - bottom)
      shell.quad(
        point(l, b),
        point(r, b),
        point(r, t),
        point(l, t),
        lime,
        (r - l) / 5,
        (t - b) / 5,
        l / 5,
        b / 5,
        shade(b),
        shade(t),
      )
    }
    function box(
      batch: Batch,
      x: number,
      y: number,
      d: number,
      w: number,
      h: number,
      thickness: number,
      c: number,
    ) {
      batch.box(x, y, z + s * d, w, h, thickness, c, 1, 0, true)
    }
    function bay(
      l: number,
      r: number,
      h: number,
      x: number,
      w: number,
      b: number,
      t: number,
      display = -1,
      door = false,
    ) {
      const a = x - w / 2,
        f = x + w / 2
      wall(l, a, bottom, h)
      wall(f, r, bottom, h)
      wall(a, f, t, h)
      wall(a, f, bottom, b)
      // Cut the openings into the whitewash. Deep lintel shade, jambs and stone sill.
      const recess = -0.23
      for (const edge of [a, f])
        trim.quad(point(edge, b), point(edge, b, recess), point(edge, t, recess), point(edge, t), 0xc6c0b7)
      trim.quad(point(a, t), point(f, t), point(f, t, recess), point(a, t, recess), 0x827b73)
      trim.quad(point(a, b), point(f, b), point(f, b, recess), point(a, b, recess), stone)
      if (display >= 0) image(a, b, recess, w, t - b, 14 + display * 336, 215, 316, 290)
      else
        trim.quad(
          point(a, b, recess),
          point(f, b, recess),
          point(f, t, recess),
          point(a, t, recess),
          0x687881,
          1,
          1,
          0,
          0,
          0.33,
          1,
        )
      if (!door) box(trim, x, b - 0.053, 0, w + 0.19, 0.106, 0.2, stone)
      const columns = door ? 6 : display >= 0 ? 4 : 3
      const rows = Math.max(2, Math.round((t - b) / 0.74))
      // The main steel sections stand proud. Fine glazing bars and louvers
      // need only the exposed strip, without hidden faces behind the panes.
      for (let i = 0; i <= columns; i++) {
        const u = a + (i * w) / columns
        if (i === 0 || i === columns || (door && i === columns / 2))
          box(trim, u, (t + b) / 2, -0.16, 0.078, t - b, 0.15, steel)
        else
          fine.quad(
            point(u - 0.017, b, -0.164),
            point(u + 0.017, b, -0.164),
            point(u + 0.017, t, -0.164),
            point(u - 0.017, t, -0.164),
            steel,
          )
      }
      for (let i = 0; i <= rows; i++) {
        const y = b + (i * (t - b)) / rows
        if (i === 0 || i === rows) box(trim, x, y, -0.156, w, 0.08, 0.17, steel)
        else
          fine.quad(
            point(a, y - 0.018, -0.144),
            point(f, y - 0.018, -0.144),
            point(f, y + 0.018, -0.144),
            point(a, y + 0.018, -0.144),
            steel,
          )
      }
      if (door) {
        box(trim, x, b + 0.14, -0.141, w, 0.28, 0.14, steel)
        for (const side of [-1, 1]) {
          const u = x + side * 0.14
          box(fine, u, b + 1.15, -0.036, 0.039, 0.53, 0.045, 0xba925e)
          for (const dy of [0.91, 1.39]) box(fine, u, b + dy, -0.113, 0.042, 0.041, 0.16, 0x967445)
        }
      }
    }
    const span = join / 10
    for (let i = 0; i < 10; i++) {
      const x = (i + 0.5) * span
      const door = i === (rear ? 6 : 5)
      const b = door ? grade(x, z) - 0.09 : 2.31
      bay(i * span, (i + 1) * span, eave, x, door ? 3.33 : 2.05, b, 3.76, door && !rear ? 0 : -1, door)
    }
    if (rear) {
      wall(join, length, bottom, spring)
      // Louvred ventilation grilles above the delivery side.
      for (let i = 0; i < 6; i++) {
        const x = join + 3.1 + i * 6.02
        box(trim, x, 5.73, 0.026, 1.53, 0.89, 0.09, 0x454647)
        for (let j = 0; j < 7; j++) {
          const y = 5.39 + j * 0.112
          fine.quad(
            point(x - 0.74, y, 0.12),
            point(x + 0.74, y, 0.12),
            point(x + 0.74, y + 0.06, 0.069),
            point(x - 0.74, y + 0.06, 0.069),
            0x8e918e,
          )
        }
      }
    } else {
      bay(join, 44.8, spring, 42.1, 2.88, grade(42.1, z) - 0.08, 6.53, 1, true)
      bay(44.8, 49.1, spring, 47.02, 2.28, 2.47, 6.14, 2)
      bay(49.1, 53.4, spring, 51.2, 2.28, 2.47, 6.14, 0)
      wall(53.4, length, bottom, spring)
      for (const x of [47.02, 51.2]) {
        box(trim, x, 6.43, 0.067, 2.4, 0.093, 0.21, stone)
        box(fine, x, 6.355, 0.08, 2.22, 0.055, 0.085, steel)
      }
      // A small contemporary fascia over the entrance, and the original tiled words.
      const entry = 5.5 * span
      box(trim, entry, 4.346, 0.054, 4.83, 0.52, 0.134, steel)
      image(entry - 2.36, 4.12, 0.126, 4.72, 0.45, 7, 100, 1010, 95)
      for (const [start, n] of [
        [0, 7],
        [8, 1],
        [10, 7],
        [18, 2],
        [21, 5],
      ]) {
        const l = 53.74 + start * 0.213,
          w = n * 0.213
        box(trim, l + w / 2, 5.49, 0.013, w, 0.392, 0.049, 0xb08d60)
        image(l, 5.3, 0.044, w, 0.38, 18 + start * 38, 16, 38 * n, 64)
      }
      for (const x of [18.08, 23.17, 40.12, 44.08, 56.53]) {
        const y = x > 30 ? 6.92 : 4.57
        box(fine, x, y, 0.112, 0.053, 0.062, 0.27, steel)
        box(fine, x, y - 0.076, 0.24, 0.323, 0.127, 0.224, steel)
        box(fine, x, y - 0.153, 0.24, 0.265, 0.033, 0.169, 0xffe7b9)
      }
    }
    for (const x of [0.53, 12.95, join - 0.36, join + 0.37, 60.45, length - 0.54]) {
      const foot = grade(x, z) - 0.075,
        top = x < join ? eave : spring
      fine.cylinder(x, foot, z + s * 0.079, 0.061, 0.061, top - foot - 0.09, 8, 0x928d85)
      for (let y = foot + 0.36; y < top - 0.3; y += 1.96) box(fine, x, y, 0.075, 0.166, 0.066, 0.165, 0x625e5a)
    }
    // A narrow wash of darker render at grade, following the sloping pavement.
    const door = (rear ? 6.5 : 5.5) * span
    const runs = rear
      ? [
          [0, door - 1.665],
          [door + 1.665, length],
        ]
      : [
          [0, door - 1.665],
          [door + 1.665, 40.66],
          [43.54, length],
        ]
    for (const [start, end] of runs)
      for (let a = start; a < end; a += 2) {
        const b = Math.min(end, a + 2)
        const ya = grade(a, z),
          yb = grade(b, z)
        trim.quad(
          point(a, ya - 0.17, 0.008),
          point(b, yb - 0.17, 0.008),
          point(b, yb + 0.14, 0.008),
          point(a, ya + 0.14, 0.008),
          0xafa79c,
        )
      }
  }
  for (const [x, h] of [
    [0, eave],
    [length, spring],
  ]) {
    shell.quad(
      [x, bottom, 0],
      [x, bottom, -depth],
      [x, h, -depth],
      [x, h, 0],
      lime,
      depth / 5,
      (h - bottom) / 5,
      0,
      0,
      0.64,
      1,
    )
  }
}
