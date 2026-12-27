import type { Batch, V } from '../world/batch.ts'

export const length = Math.hypot(67.53, 30.08)
export const depth = Math.hypot(6.87, 15.32)
export const join = 37.5
export const eave = 5.18
export const spring = 7.86
export const lime = 0xf7f5ef

// Cross-sections from the road to the back. The two halls share a party wall,
// whose upper face is exposed above the roof of the lower shop.
export function roofs(shell: Batch, trim: Batch, fine: Batch) {
  const half = depth / 2
  const rise = 2.05
  const radius = (half ** 2 + rise ** 2) / (2 * rise)
  function vault(d: number) {
    return spring + rise - radius + Math.sqrt(radius ** 2 - (d - half) ** 2)
  }
  function pitch(d: number) {
    return eave + Math.min(d, depth - d) * 0.232
  }

  for (let i = 0; i < 20; i++) {
    const a = (depth * i) / 20,
      b = (depth * (i + 1)) / 20
    const ya = vault(a),
      yb = vault(b)
    const p = (x: number): V => [x, ya, -a]
    const q = (x: number): V => [x, yb, -b]
    shell.quad(p(join), p(length), q(length), q(join), 0x676b71, (length - join) / 5, (b - a) / 5, 0, a / 5)
    // Continue the render to the curve without degenerate triangles at the spring.
    for (const x of [join, length]) {
      const low = (d: number): V => [x, x === join ? pitch(d) : spring, -d]
      const l = low(a),
        r = low(b)
      if (x === length && i === 0)
        trim.triangle(trim.vertex(l, lime), trim.vertex(q(x), lime), trim.vertex(r, lime))
      else if (x === length && i === 19)
        trim.triangle(trim.vertex(l, lime), trim.vertex(p(x), lime), trim.vertex(r, lime))
      else trim.quad(l, p(x), q(x), r, lime)
      const edge = x === join ? x - 0.055 : x + 0.055
      trim.quad(
        [edge, ya - 0.14, -a],
        [edge, yb - 0.14, -b],
        [edge, yb + 0.035, -b],
        [edge, ya + 0.035, -a],
        0xbebcb4,
      )
      trim.quad([x, ya - 0.14, -a], [edge, ya - 0.14, -a], [edge, yb - 0.14, -b], [x, yb - 0.14, -b], 0x88857e)
      trim.quad(p(x), [edge, ya + 0.035, -a], [edge, yb + 0.035, -b], q(x), 0xd4d2cc)
    }
    for (let k = 1; k < 10; k++) {
      const x = join + ((length - join) * k) / 10
      fine.quad(
        [x - 0.026, ya + 0.018, -a],
        [x + 0.026, ya + 0.018, -a],
        [x + 0.026, yb + 0.018, -b],
        [x - 0.026, yb + 0.018, -b],
        0x82858a,
      )
    }
  }

  const ridge = pitch(half)
  trim.triangle(
    trim.vertex([0, eave, 0], lime),
    trim.vertex([0, ridge, -half], lime),
    trim.vertex([0, eave, -depth], lime),
  )
  trim.box(join / 2, ridge + 0.045, -half, join, 0.11, 0.25, 0xadaeaa)
  for (const front of [true, false]) {
    const d = front ? 0 : depth
    const slope = (x: number, t: number, h = 0): V => [x, pitch(t) + h, -t]
    function panel(target: Batch, x: number, w: number, a: number, b: number, h: number, color: number) {
      target.quad(
        slope(x, a, h),
        slope(x + w, a, h),
        slope(x + w, b, h),
        slope(x, b, h),
        color,
        w / 5,
        (b - a) / 5,
        x / 5,
        a / 5,
      )
    }
    panel(shell, 0, join, d, half, 0, front ? 0xcfcfc9 : 0xe0ded4)
    // Translucent bands at the truss bays seen inside the restored antiques shop.
    for (let i = 0; i < 5; i++) {
      const x = 3.06 + 7.54 * i
      const a = front ? 1.3 : depth - 1.3,
        b = front ? 6.55 : depth - 6.55
      panel(trim, x, 1.46, a, b, 0.025, 0xa2b1b3)
      panel(trim, x + 0.055, 1.35, a, b, 0.043, 0xdce7e8)
    }
    for (let x = 0.4; x < join; x += 0.52) panel(fine, x, 0.026, d, half, 0.017, 0xa4a59f)
    trim.box(join / 2, eave - 0.07, -d, join, 0.21, 0.25, 0xe6e4dd, 1, 0, true)
    trim.box((length + join) / 2, spring - 0.075, -d, length - join, 0.25, 0.29, 0xc2b5a1, 1, 0, true)
    trim.box((length + join) / 2, spring - 0.23, -d, length - join, 0.06, 0.16, 0x867d70)
  }
}
