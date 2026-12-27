import { cowl, flank, nose, tail, wing } from './body.ts'
import { arc, mix, profile, sides } from './geometry.ts'
import type { Coachwork, V } from './geometry.ts'

const shut = 0x22191b
const leading = profile([
  [0.237, -0.643],
  [0.248, -0.697],
  [0.3, -0.732],
  [0.531, -0.735],
  [0.691, -0.705],
  [0.754, cowl],
])
const trailing = profile([
  [0.237, 0.259],
  [0.258, 0.333],
  [0.304, 0.364],
  [0.572, 0.396],
  [0.683, 0.362],
  [0.767, 0.317],
])

function door(b: Coachwork, side: number) {
  for (const edge of [leading, trailing]) {
    const station = edge === leading ? cowl : 0.317
    const y = wing(side, station, 1)[1],
      drift = station - edge(y)
    b.trim.tube((t) => wing(side, station, t), 10, 0.0026, shut)
    b.trim.tube(
      (t) => {
        const h = mix(y, 0.237, 0.5 - 0.5 * Math.cos(t * Math.PI))
        return flank(side, edge(h) + drift * (1 - t), h, 0.0006)
      },
      20,
      0.0028,
      shut,
    )
  }
  b.trim.tube((u) => flank(side, mix(leading(0.237), trailing(0.237), u), 0.237, 0.001), 12, 0.0028, shut)
  const handle = (u: number, r: number, offset: number) => {
    const [z, y] = arc(u, 0.78)
    return flank(side, 0.217 + 0.104 * z * r, 0.654 + r * (0.034 * y + 0.006 * z), offset)
  }
  b.trim.grid(20, 2, (u, v) => handle(u, v, 0.004), [side, 0, 0], 0x201e21, true)
  b.paint.oval(flank(side, 0.217, 0.667, 0.008), [0.012, 0.014, 0.095], 0xffffff, 0.6, 12, 6, ([x, y, z]) => [
    x + side * (z - 0.217) * 0.023,
    y + (z - 0.217) * 0.052,
    z,
  ])
  b.alloy.oval(flank(side, 0.321, 0.627, 0.002), [0.005, 0.01, 0.01], 0xb1b1b2, 1, 8, 4)
  b.trim.oval(flank(side, 0.321, 0.627, 0.007), [0.002, 0.006, 0.0015], 0x151519, 1, 6, 4)
}

function duct(b: Coachwork, side: number) {
  const point = (z: number, y: number, d: number) =>
    flank(side, 0.709 + 0.124 * z + 0.029 * y, 0.384 + 0.02 * z + 0.071 * y * (1 + 0.38 * z), d)
  const ring = (u: number, r: number, h: number) => {
    const [z, y] = arc(u, 0.68)
    return point(r * z, r * y, 0.004 + h * (1.05 + z))
  }
  const normal: V = [side, 0, 0]
  b.trim.grid(24, 3, (u, v) => ring(u, v, 0), normal, 0x111217, true)
  b.trim.grid(24, 1, (u, v) => ring(u, 0.981 + 0.025 * v, 0.009 * v), normal, 0x211f22, true)
  b.paint.grid(24, 3, (u, v) => ring(u, 1 + 0.38 * v, 0.0105 * Math.cos(v * 1.78)), normal, 0xffffff, true)
  for (const i of [-1, 0, 1]) {
    b.trim.grid(
      6,
      2,
      (u, v) => point(mix(-0.927, 0.949, u), 0.437 * i + (v - 0.5) * 0.114, 0.007 + 0.007 * u),
      normal,
      (_, v) => (v < 0.5 ? 0x1e1e23 : 0x585a5e),
    )
  }
}

export function furniture(b: Coachwork) {
  for (const side of sides) {
    door(b, side)
    duct(b, side)
    b.trim.oval(flank(side, -0.831, 0.571, 0.001), [0.008, 0.022, 0.052], 0x251b1c, 0.65, 10, 6)
    b.optics.oval(flank(side, -0.831, 0.571, 0.006), [0.008, 0.017, 0.045], 0xec7c23, 0.69, 10, 6)
    b.trim.tube((t) => flank(side, mix(nose, -1.61, t), 0.485 - 0.015 * t, 0.0015), 10, 0.004, shut)
    b.trim.tube((t) => flank(side, mix(1.672, tail, t), 0.351 - 0.023 * t, 0.0015), 10, 0.004, shut)
  }
  b.trim.tube(
    (t) => {
      const [z, y] = arc(t)
      return flank(1, -0.924 + 0.059 * z, 0.657 + 0.059 * y, 0.001)
    },
    28,
    0.0026,
    shut,
    4,
    true,
  )
}
