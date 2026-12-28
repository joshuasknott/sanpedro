import type { Solid } from '../estates/layout.ts'
import type { Batch, V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { coping, dark, lime, type Model } from './model.ts'

// Calle 17, Las Adelfas. DGC lot 349 and July 2025 PNOA MA (CC BY 4.0,
// scne.es) locate the pale wall and dark break opposite the tiled walk.
// The cadastral photo shows white render and dark metal at the complex.
// Fittings and heights here are inferred. Both leaves stand open
// into the recess, outside the public pavement and the private lane.
export function adelfasEntry({ shell, fine }: Model, streets: Streets, solids: Solid[]) {
  const x = -1426.42,
    centre = 782.65
  const base = streets.surface(x, centre)
  const plinth = 0xc7bca9
  function line(a: number, b: number, c: number, d: number, r: number) {
    const n = Math.ceil(Math.hypot(c - a, d - b) / (1.85 * r))
    for (let i = 0; i <= n; i++) solids.push({ x: a + ((c - a) * i) / n, z: b + ((d - b) * i) / n, r })
  }
  for (const side of [-1, 1]) {
    const z = centre + side * 1.54
    const end = side < 0 ? 775.42 : 787.62
    const mid = (z + end) / 2
    const length = Math.abs(z - end)
    // Short inward returns close against the existing hedge ends. Bury
    // the feet below the slope while keeping the coping level.
    shell.box(x, base + 0.64, mid, 0.25, 1.56, length, lime)
    // Negative U selects the coursed plinth in the shared masonry shader.
    // Place its upper joint one course above the splash line.
    const [left, right] = side > 0 ? [end, z] : [z, end]
    const toe = (d: number, h: number, u: number): V => [x + d, base + h, u]
    for (const d of [-0.145, 0.145]) {
      shell.quad(
        toe(d, -0.13, left),
        toe(d, -0.13, right),
        toe(d, 0.27, right),
        toe(d, 0.27, left),
        plinth,
        0,
        0.4,
        -1,
        -0.4,
        0.71,
      )
    }
    shell.quad(
      toe(0.145, 0.27, left),
      toe(0.145, 0.27, right),
      toe(-0.145, 0.27, right),
      toe(-0.145, 0.27, left),
      coping,
    )
    for (const u of [left, right])
      shell.quad(toe(-0.145, -0.13, u), toe(0.145, -0.13, u), toe(0.145, 0.27, u), toe(-0.145, 0.27, u), plinth)
    shell.box(x, base + 1.45, mid, 0.32, 0.08, length, coping, 1, 0, true)
    shell.box(x - 0.55, base + 0.65, end, 1.08, 1.6, 0.24, lime)
    shell.box(x - 0.625, base + 1.475, end, 0.95, 0.08, 0.3, coping)
    line(x, z, x, end, 0.16)
    line(x - 0.16, end, x - 1, end, 0.14)

    shell.box(x, base + 0.91, z, 0.48, 2.08, 0.48, lime)
    shell.box(x, base + 0.08, z, 0.52, 0.44, 0.52, plinth)
    // Sloping limestone cap above a shadow gap and a projecting drip.
    shell.box(x, base + 1.944, z, 0.56, 0.066, 0.56, coping, 1, 0, true)
    const corners = (r: number, h: number): V[] => [
      [x + r, base + h, z + r],
      [x + r, base + h, z - r],
      [x - r, base + h, z - r],
      [x - r, base + h, z + r],
    ]
    const rim = corners(0.28, 1.977),
      crown = corners(0.184, 2.025)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      shell.quad(rim[i], rim[j], crown[j], crown[i], lime)
    }
    shell.quad(crown[0], crown[1], crown[2], crown[3], coping)
    fine.box(x, base + 1.892, z, 0.505, 0.039, 0.505, 0xb9b3a6)
    solids.push({ x, z, r: 0.27 })

    // The black iron rails fan away from the walk, leaving a wider
    // landing on the court side. Keep the frame in the long-range batch.
    const start = x - 0.22,
      hinge = z - side * 0.195
    const dx = -12 / 13,
      dz = (side * 5) / 13
    const width = 1.3
    for (const y of [0.23, 1.63])
      shell.box(
        start + (dx * width) / 2,
        base + y,
        hinge + (dz * width) / 2,
        width,
        0.095,
        0.052,
        dark,
        dx,
        dz,
        true,
      )
    for (const u of [0.033, width - 0.033])
      shell.box(start + dx * u, base + 0.93, hinge + dz * u, 0.064, 1.31, 0.052, dark, dx, dz)
    for (let i = 1; i <= 8; i++) {
      const u = (width * i) / 9
      const a = start + dx * u,
        b = hinge + dz * u
      // Three sides per picket. Ends are buried in the rails.
      const corners = [
        [a - 0.018, b],
        [a + 0.009, b + 0.016],
        [a + 0.009, b - 0.016],
      ]
      for (let j = 0; j < 3; j++) {
        const [l, r] = corners[j],
          [p, q] = corners[(j + 1) % 3]
        fine.quad([l, base + 0.27, r], [p, base + 0.27, q], [p, base + 1.59, q], [l, base + 1.59, r], dark)
      }
    }
    // Bronze bushes on the inside arris. The free stile on the south
    // leaf carries the latch, accessible from the path with the gate open.
    for (const y of [0.23, 1.63]) {
      shell.cylinder(x - 0.255, base + y - 0.078, hinge, 0.043, 0.037, 0.156, 5, 0x635446)
    }
    if (side > 0) {
      const lock = width - 0.08
      shell.box(start + dx * lock, base + 1.01, hinge + dz * lock, 0.136, 0.252, 0.084, dark, dx, dz, true)
      const point = (u: number, h: number, d: number): V => [
        start + dx * u - dz * d,
        base + h,
        hinge + dz * u + dx * d,
      ]
      fine.quad(
        point(lock - 0.03, 0.946, 0.044),
        point(lock + 0.03, 0.946, 0.044),
        point(lock + 0.03, 1.08, 0.044),
        point(lock - 0.03, 1.08, 0.044),
        0x897860,
      )
      fine.box(...point(lock, 1.046, 0.069), 0.032, 0.032, 0.056, 0x635446, dx, dz)
      fine.box(...point(lock - 0.064, 1.046, 0.1), 0.16, 0.027, 0.028, 0xa39479, dx, dz, true)
    }
    line(start, hinge, start + width * dx, hinge + width * dz, 0.07)
  }

  fittings(shell, fine, x, base, centre)
}

// Wall plates face east. Keep the front-most edge of the rain hood
// within the original intercom depth, clear of the tiled walk.
function fittings(shell: Batch, fine: Batch, x: number, base: number, centre: number) {
  const face = (z: number, y: number, w: number, h: number, d: number, color: number, foot = 1, top = 1) => {
    const a = x + d,
      b = base + y
    fine.quad(
      [a, b, z + w / 2],
      [a, b, z - w / 2],
      [a, b + h, z - w / 2],
      [a, b + h, z + w / 2],
      color,
      1,
      1,
      0,
      0,
      foot,
      top,
    )
  }
  const z = centre - 1.54
  fine.box(x + 0.252, base + 1.313, z, 0.036, 0.452, 0.251, dark)
  face(z, 1.101, 0.225, 0.422, 0.273, 0xb2ac98, 0.95, 0.68)
  fine.box(x + 0.266, base + 1.538, z, 0.054, 0.017, 0.271, 0x4b4a40, 1, 0, true)
  face(z, 1.416, 0.181, 0.078, 0.276, 0x24282a)
  face(z, 1.434, 0.041, 0.041, 0.279, 0x47575a)
  face(z + 0.008, 1.458, 0.011, 0.009, 0.281, 0xa3bbc2)
  for (let i = 0; i < 4; i++) face(z, 1.343 + i * 0.016, 0.142, 0.008, 0.277, dark)
  for (let i = 0; i < 4; i++)
    for (let j = -1; j <= 1; j++) face(z + j * 0.042, 1.14 + i * 0.041, 0.034, 0.032, 0.278, 0x474946, 0.5)

  // Hooded through-wall post slots. Read the folded lips and recessed
  // shadow lines at pedestrian distance without any resident labels.
  const mail = z - 1.64
  shell.box(x + 0.141, base + 0.976, mail, 0.054, 0.632, 1.475, 0x55554c)
  shell.box(x + 0.163, base + 1.302, mail, 0.097, 0.027, 1.514, 0x867e6b, 1, 0, true)
  const tones = [0xbaaf95, 0xb3a990, 0xbab199, 0xc0b59b]
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 4; j++) {
      const h = 0.677 + i * 0.202,
        u = mail + 0.355 * (j - 1.5)
      face(u, h, 0.347, 0.194, 0.174, tones[(j + i * 3) % 4], 0.88, i === 2 ? 0.65 : 1)
      face(u, h + 0.101, 0.293, 0.045, 0.18, 0x343733)
      const l = u + 0.15,
        r = u - 0.15
      fine.quad(
        [x + 0.198, base + h + 0.122, l],
        [x + 0.198, base + h + 0.122, r],
        [x + 0.175, base + h + 0.158, r],
        [x + 0.175, base + h + 0.158, l],
        0xb6ac94,
      )
    }

  // Flush, keyed meter door in the shorter garden return.
  const service = centre + 3.78
  shell.box(x + 0.128, base + 0.715, service, 0.027, 0.609, 0.52, 0x787468)
  face(service, 0.428, 0.49, 0.574, 0.144, 0xc3bfb1, 0.83)
  face(service - 0.183, 0.677, 0.033, 0.059, 0.148, dark)
  for (let i = 0; i < 4; i++) face(service, 0.493 + i * 0.029, 0.28, 0.012, 0.148, 0x7d786d)
}
