import { Batch, type Vertex } from '../landmarks/geometry.ts'

export const lime = 0xfffcf3,
  honey = 0xe9af50,
  ochre = 0xca8b38
export const iron = 0x292733,
  timber = 0x71432c,
  marble = 0xe4d7bc

// The ground-floor rejas sit proud of the joinery, inside the curved reveal.
function grille(m: Batch, x: number, sill: number, spring: number) {
  for (let i = -4; i <= 4; i++) {
    const u = x + i * 0.14,
      top = spring + 0.124 * (1 - (i / 4.6) ** 2)
    m.box(iron, u, (sill + top) / 2, 0.171, 0.019, top - sill, 0.021)
    for (const y of [sill + 0.16, top - 0.16]) {
      m.tube(iron, [u, y - 0.06, 0.171], [u, y, 0.171], 0.012, 5, 0.041)
      m.tube(iron, [u, y, 0.171], [u, y + 0.068, 0.171], 0.041, 5, 0.012)
    }
  }
  for (let i = 0; i <= 5; i++) m.box(iron, x, sill + 0.19 + i * 0.283, 0.179, 1.3, 0.021, 0.023)
  m.box(0x354534, x, sill + 0.105, 0.125, 1.13, 0.17, 0.21)
  for (let i = 0; i < 17; i++) {
    const u = x - 0.5 + i / 16,
      h = sill + 0.24 + 0.068 * Math.sin(i * 5 + x)
    m.tube(i % 2 ? 0x476333 : 0x667842, [u, sill + 0.18, 0.142], [u + 0.037, h, 0.23], 0.026, 4, 0.069, true)
    if (i % 3) m.tube(i % 4 ? 0xbd3037 : 0xf68f8a, [u, h, 0.22], [u, h + 0.066, 0.25], 0.054, 5, 0.039, true)
  }
}

function bay(shell: Batch, fine: Batch, x: number, upper: boolean, central: boolean, front: boolean) {
  const door = central && !upper
  const sill = central ? (upper ? 5.05 : 0.966) : upper ? 5.42 : 1.78
  const spring = upper ? 7.05 : 3.55,
    r = central ? 0.724 : 0.642
  const edge = r + (central ? 0.44 : 0.34),
    paint = door ? 0xf3efe7 : timber
  const h = spring - sill
  // Smooth segmental arches. The middle joint of each head is 14 cm higher.
  const arc = (t: number, outer: boolean, z: number): Vertex => [
    x + t * (outer ? edge : r),
    spring + (outer ? 0.425 : 0) + 0.14 * (1 - t * t),
    z,
  ]
  shell.box(0x3a3430, x, sill + h / 2, 0.034, 2 * r, h, 0.065)
  for (let i = -4; i < 4; i++) {
    const a = i / 4,
      b = (i + 1) / 4
    shell.quad(honey, arc(a, false, 0.21), arc(b, false, 0.21), arc(b, true, 0.21), arc(a, true, 0.21))
    shell.quad(ochre, arc(a, false, 0.066), arc(b, false, 0.066), arc(b, false, 0.21), arc(a, false, 0.21))
    shell.quad(honey, arc(a, true, 0.21), arc(b, true, 0.21), arc(b, true, 0), arc(a, true, 0))
    shell.tri(paint, [x, spring, 0.066], arc(b, false, 0.066), arc(a, false, 0.066))
  }
  for (const s of [-1, 1]) {
    const u = x + (s * (r + edge)) / 2
    shell.box(honey, u, sill + h / 2 - 0.19, 0.085, edge - r, h + 0.38, 0.17)
    shell.quad(
      ochre,
      [x + s * r, spring, 0.17],
      [x + s * edge, spring, 0.17],
      [x + s * edge, spring, 0.21],
      [x + s * r, spring, 0.21],
    )
    shell.quad(honey, arc(s, false, 0.21), arc(s, true, 0.21), arc(s, true, 0), arc(s, false, 0))
    fine.box(honey, u, sill + 0.02, 0.121, edge - r + 0.06, 0.14, 0.21)
    fine.box(ochre, u, sill - 0.079, 0.104, edge - r + 0.032, 0.055, 0.186)
    const paneX = x + s * r * 0.5,
      low = upper && !central ? 0.29 : 0.075
    fine.box(paint, x + s * (r - 0.034), sill + h / 2, 0.091, 0.068, h, 0.048)
    fine.box(paint, paneX, sill + low / 2, 0.092, r - 0.08, low, 0.051)
    if (low > 0.1) fine.box(0x945b36, paneX, sill + 0.15, 0.128, r - 0.19, 0.158, 0.033)
    const w = r * 0.5 - 0.055
    const p = (side: number, y: number): Vertex => [paneX + side * w, sill + y, 0.081]
    fine.quad(door ? 0x263039 : 0x524942, p(-1, low), p(1, low), p(1, h), p(-1, h))
    fine.quad(upper ? 0x83909a : 0x677277, p(-1, h * 0.57), p(1, h * 0.42), p(1, h - 0.035), p(-1, h - 0.035))
    if (!door) {
      for (const f of [0.41, 0.71, 0.988]) fine.box(timber, paneX, sill + f * h, 0.1, r - 0.085, 0.039, 0.039)
    } else {
      fine.tube(iron, [x + s * 0.11, 1.83, 0.145], [x + s * 0.11, 2.19, 0.145], 0.021, 7)
      for (const y of [1.83, 2.19]) fine.box(iron, x + s * 0.11, y, 0.117, 0.038, 0.038, 0.071)
    }
  }
  fine.box(paint, x, sill + h / 2, 0.09, 0.082, h, 0.071)
  fine.box(marble, x, sill - 0.016, 0.143, r * 2, 0.052, 0.22)
  if (front && !upper && !central) grille(fine, x, sill, spring)
}

export function elevations(shell: Batch, fine: Batch, door: number) {
  shell.box(lime, 0, 3.86, -5.97, 18.76, 8.72, 11.94)
  for (const [y, h, d, color] of [
    [0.18, 1.38, 0.038, honey],
    [0.927, 0.114, 0.071, lime],
    [1.76, 0.089, 0.061, honey],
    [4.53, 0.048, 0.106, ochre],
    [4.64, 0.171, 0.12, lime],
    [4.75, 0.059, 0.15, honey],
    [5.41, 0.102, 0.074, honey],
    [8.02, 0.065, 0.103, ochre],
    [8.15, 0.2, 0.14, lime],
    [8.29, 0.09, 0.196, honey],
  ])
    shell.box(color, 0, y, -5.97, 18.76 + d * 2, h, 11.94 + d * 2)
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      shell.box(lime, 9.16 * s, 4.48, -5.97 + 5.76 * t, 0.57, 7, 0.56)
      for (const y of [1.76, 5.41]) fine.box(honey, 9.16 * s, y, -5.97 + 5.76 * t, 0.65, 0.148, 0.66)
    }
  function wall(x: number, z: number, angle: number, bays: number[], front = false) {
    shell.elevation(x, z, angle, () =>
      fine.elevation(x, z, angle, () => {
        for (const u of bays)
          for (const upper of [true, false])
            bay(shell, fine, front && u === 0 ? door : u, upper, front && u === 0, front)
      }),
    )
  }
  wall(0, 0, 0, [-6.67, -3.35, 0, 3.35, 6.67], true)
  wall(0, -11.94, Math.PI, [-6.67, -3.35, 0, 3.35, 6.67])
  for (const s of [-1, 1]) wall(9.38 * s, -5.97, (s * Math.PI) / 2, [-3.34, 0, 3.34])
}
