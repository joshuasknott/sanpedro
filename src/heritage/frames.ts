import type { Batch, V } from '../world/batch.ts'
import { bar, type Frame, type P, type Site } from './site.ts'

// The published site plan and PNOA show staggered footprints north of the old
// reception. Their construction stage is illustrative. Use the same local axes
// as the access lane and leave that lane clear between the two work areas.
export function northFrames(site: Site, at: Frame) {
  const { main, lime, fine, veil } = site
  const [x0, , z0] = at(0, 0, 0),
    [x1, , z1] = at(1, 0, 0)
  const point = (x: number, z: number): P => {
    const [u, , v] = at(x, 0, z)
    return [u, v]
  }
  function box(
    m: Batch,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    below = false,
  ) {
    m.box(...at(x, y, z), w, h, d, c, x1 - x0, z1 - z0, below)
  }

  // Edge protection pegged into the poured slabs. The upper edge of the
  // blue catch net sags between the projecting booms, as in the site photos.
  function guard(a: P, b: P, y: number, net: boolean, high = false) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    const dx = (b[0] - a[0]) / length,
      dz = (b[1] - a[1]) / length
    const p = (u: number, h: number, d = 0) => at(a[0] + dx * u + dz * d, y + h, a[1] + dz * u - dx * d)
    const count = Math.ceil(length / 3.95),
      step = length / count
    const reach = high ? 0.83 : 0.55
    const top = high ? 1.83 : 1.18
    for (let i = 0; i < count; i++) {
      const start = step * i,
        end = start + step
      bar(main, p(start, -0.12), p(start, 1.13), 0.041, 0x5e6b6a)
      if (net) {
        const knot = p(start, top, reach)
        bar(main, p(start, -0.2), knot, 0.057, 0x445662)
        if (i + 1 === count) bar(main, p(end, -0.2), p(end, top, reach), 0.047, 0x465467)
        const mid = start + step * 0.51
        const low = top - 0.18 - 0.115 * Math.cos(i * 3.31 + start)
        const left = p(start, -0.21, 0.05),
          center = p(mid, -0.28, 0.14),
          right = p(end, -0.21, 0.05)
        const sag = p(mid, low, reach - 0.06),
          next = p(end, top, reach)
        veil.quad(left, center, sag, knot, 0x245699)
        veil.quad(center, right, next, sag, 0x1d4785)
        bar(fine, knot, sag, 0.025, 0x34465d)
        bar(fine, sag, next, 0.025, 0x34465d)
        bar(fine, left, right, 0.045, 0x354a69)
      }
    }
    for (const h of [0.52, 1.04]) bar(main, p(0, h), p(length, h), 0.042, 0x808782)
    if (!net) bar(fine, p(0, 0.11), p(length, 0.11), 0.129, 0xad8358)
  }

  function shell(
    left: number,
    right: number,
    front: number,
    back: number,
    bays: number,
    rows: number,
    stage: number,
  ) {
    const w = right - left,
      d = back - front,
      dx = w / bays,
      dz = d / rows
    const x = (left + right) / 2,
      z = (front + back) / 2
    const rim: P[] = [
      [left, front],
      [right, front],
      [right, back],
      [left, back],
    ]
    const y = Math.max(...rim.map((p) => site.ground(...point(...p)))) + 0.24
    // Bring the stem wall almost flush with the slab. A deeply recessed
    // skirt put the entire footing in shadow at street height.
    const toe: P[] = rim.map(([u, v]) => [u + Math.sign(u - x) * 0.186, v + Math.sign(v - z) * 0.186])
    for (let i = 0; i < 4; i++) {
      const a = toe[i],
        b = toe[(i + 1) % 4]
      const p = (t: number, h: number): V => at(a[0] + (b[0] - a[0]) * t, h, a[1] + (b[1] - a[1]) * t)
      const low = (t: number) => {
        const [u, , v] = p(t, 0)
        return site.ground(u, v) - 0.09
      }
      let l = low(0)
      for (let k = 0; k < 4; k++) {
        const t = k / 4,
          u = t + 0.25,
          r = low(u)
        lime.quad(p(t, l), p(u, r), p(u, y - 0.13), p(t, y - 0.13), 0xaba08c, 1, 0.28, 0, 0, 0.45, 0.96)
        l = r
      }
      // The open bays are closed at street level by the same edge
      // protection as the next storey, including the timber toe boards.
      guard(a, b, y, false)
      site.barrier(point(...a), point(...b), 0.24)
    }
    const height = 3.27
    for (let i = 0; i < 3; i++) {
      const h = y + i * height
      const cap = i === 2 && stage === 0
      const slab = i === 0 ? 0.16 : 0.285
      box(lime, x, h - slab / 2, z, w + 0.42, slab, d + 0.42, cap ? 0xd2c5ae : 0xb6b2ab, true)
      if (i > 0) {
        // Deep beams behind the leading edge give a shaded reveal. Formwork
        // remains at the two less advanced wings.
        for (const v of [front + 0.19, back - 0.19]) box(main, x, h - 0.36, v, w - 0.07, 0.23, 0.33, 0x8e8a81, true)
        for (const u of [left + 0.19, right - 0.19]) box(main, u, h - 0.36, z, 0.33, 0.23, d - 0.76, 0x96928b, true)
        for (let j = 0; j < 4; j++) guard(rim[j], rim[(j + 1) % 4], h, !cap && (i === 2 || j === stage), i === 2)
        if (!cap)
          for (const v of [front - 0.22, back + 0.22]) box(main, x, h - 0.249, v, w + 0.4, 0.14, 0.066, 0x936b45)
      }
      if (i === 2) continue
      const clear = height - 0.285
      for (let j = 0; j <= bays; j++)
        for (let k = 0; k <= rows; k++) {
          const u = left + j * dx,
            v = front + k * dz
          const edge = j === 0 || j === bays || k === 0 || k === rows
          box(lime, u, h + clear / 2, v, 0.32, clear, 0.352, edge ? 0xbbb6a9 : 0x88827b)
          if (edge) {
            box(main, u, h + 0.165, v, 0.342, 0.33, 0.372, 0x8b867c)
            box(fine, u, h + clear - 0.32, v, 0.334, 0.043, 0.36, 0x8d897f)
          }
        }
      // Stairs and partially closed elevations interrupt the open bays.
      const coreX = left + dx * (stage === 1 ? bays - 1 : 1)
      box(lime, coreX + 0.52, h + clear / 2, z, 1.91, clear, d * 0.42, 0x837f78)
      for (let j = 0; j < bays; j++)
        for (const side of [-1, 1]) {
          const u = left + (j + 0.5) * dx,
            v = side < 0 ? front : back
          const fill = (j + stage + i + (side < 0 ? 1 : 0)) % 3
          if ((stage === 0 && fill !== 2) || (stage === 1 && fill === 0)) {
            const high = fill === 0 ? clear : 1.02
            const tint = stage === 0 ? 0xd1c8b8 : 0xb26e4c
            box(lime, u, h + high / 2, v, dx - 0.32, high, 0.228, tint)
            if (stage === 1)
              for (let k = 1; k < 12; k++) {
                const level = h + k * 0.24
                fine.quad(
                  at(u - dx / 2 + 0.16, level, v + side * 0.119),
                  at(u + dx / 2 - 0.16, level, v + side * 0.119),
                  at(u + dx / 2 - 0.16, level + 0.017, v + side * 0.119),
                  at(u - dx / 2 + 0.16, level + 0.017, v + side * 0.119),
                  0xd1b196,
                )
              }
          }
        }
      if (i === 1 && stage !== 0) {
        // Narrow steel shores and timber cleats under the next slab.
        for (const u of [left + 0.51, right - 0.51]) {
          for (let j = 0; j < rows * 3; j++) {
            const v = front + ((j + 0.5) * dz) / 3
            bar(main, at(u, h, v), at(u, h + clear - 0.07, v), 0.063, j % 2 ? 0xc18a40 : 0x985530)
            box(fine, u, h + 1.3, v, 0.087, 0.14, 0.087, 0x504c40)
          }
          box(main, u, h + clear - 0.057, z, 0.14, 0.108, d - 0.42, 0x876547)
        }
      }
    }
    const above = y + 2 * height
    if (stage !== 2) {
      box(lime, x - 0.62, above + 0.88, z + 0.52, dx, 1.76, dz, 0xaca698)
      box(main, x - 0.62, above + 1.82, z + 0.52, dx + 0.29, 0.12, dz + 0.28, 0x928f85)
    }
  }
  shell(-14.35, -6.55, 21.9, 34.85, 2, 3, 0)
  shell(-19.2, -6.5, 40.45, 54.6, 3, 3, 2)
  shell(6.25, 24.15, 33.9, 50.55, 4, 4, 1)
}
