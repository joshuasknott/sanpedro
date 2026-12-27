import { random } from '../math.ts'
import { chopoBridge } from '../game/paths/chopo.ts'
import type { Batch, V } from '../world/batch.ts'
import { placeChopo } from './chopo.ts'
import type { Sites } from './course.ts'
import { shingle } from './survey.ts'

// A closed beam follows the rise between two surveyed supports. A horizontal
// box would leave gaps at both ends on the approaches to the river.
function beam(b: Batch, a: V, c: V, depth: number, height: number, color: number) {
  const dx = c[0] - a[0],
    dz = c[2] - a[2],
    s = (depth * 0.5) / Math.hypot(dx, dz)
  const v = ([x, y, z]: V, side: number, top: number): V => [
    x - side * dz * s,
    y + top * height * 0.5,
    z + side * dx * s,
  ]
  const p = v(a, 1, -1),
    q = v(c, 1, -1),
    r = v(c, -1, -1),
    t = v(a, -1, -1)
  const pp = v(a, 1, 1),
    qq = v(c, 1, 1),
    rr = v(c, -1, 1),
    tt = v(a, -1, 1)
  b.quad(p, q, qq, pp, color, 1, 1, 0, 0, 0.76)
  b.quad(r, t, tt, rr, color, 1, 1, 0, 0, 0.76)
  b.quad(pp, qq, rr, tt, color)
  b.quad(t, r, q, p, color)
  b.quad(q, r, rr, qq, color)
  b.quad(t, p, pp, tt, color)
}

type Edge = 'timber' | 'planter' | 'aluminium' | 'motorway' | 'footbridge'
function rail(site: Sites, path: number[], kind: Edge) {
  const timber = kind === 'timber' || kind === 'footbridge'
  const wall = kind === 'planter'
  const highway = kind === 'motorway'
  const space = wall ? 3.4 : timber ? 2.54 : 2.9
  const rng = random(347)
  for (let i = 2; i < path.length; i += 2) {
    const x = path[i - 2],
      z = path[i - 1]
    const dx = path[i] - x,
      dz = path[i + 1] - z,
      length = Math.hypot(dx, dz)
    const ux = dx / length,
      uz = dz / length
    const count = Math.ceil(length / space)
    const segments = Math.ceil(length / 0.89)
    const radius = kind === 'footbridge' ? 0.24 : 0.455
    for (let k = 0; k <= segments; k++) {
      if (k || i === 2) site.solid(x + (dx * k) / segments, z + (dz * k) / segments, radius)
    }
    const point = (u: number): V => {
      const a = x + dx * u,
        c = z + dz * u
      return [a, site.streets.surface(a, c), c]
    }
    const lift = (p: V, h: number): V => [p[0], p[1] + h, p[2]]
    for (let j = 0; j < count; j++) {
      const a = point(j / count),
        c = point((j + 1) / count)
      const post = rng() < 0.52 ? 0x755739 : 0x816045
      const wood = rng() < 0.5 ? 0x9c7651 : 0x927053
      site.main(a[0], a[2], (b) => {
        if (wall) {
          beam(b, lift(a, 0.248), lift(c, 0.248), 0.36, 0.615, 0xdfd6bb)
          beam(b, lift(a, 0.582), lift(c, 0.582), 0.426, 0.075, 0xb37554)
          beam(b, lift(a, 0.506), lift(c, 0.506), 0.38, 0.035, 0x966743)
          return
        }
        if (highway) {
          beam(b, lift(a, 0.197), lift(c, 0.197), 0.435, 0.522, 0xc4bfb1)
          beam(b, lift(a, 0.264), lift(c, 0.264), 0.452, 0.083, 0x8a9391)
        }
        const supports = j + 1 === count && i + 2 === path.length ? [a, c] : [a]
        for (const [xx, y, zz] of supports) {
          if (timber) {
            b.box(xx, y + 0.495, zz, 0.145, 1.094, 0.145, post, ux, uz)
            b.box(xx, y + 1.056, zz, 0.153, 0.032, 0.153, 0xa58a63, ux, uz)
          } else {
            b.box(xx, y + 0.53, zz, 0.09, 1.128, 0.106, 0x526565, ux, uz)
            b.box(xx, y + 0.044, zz, 0.23, 0.099, 0.214, 0xa5a69f, ux, uz)
          }
        }
        if (timber) {
          for (const h of [0.414, 0.894]) beam(b, lift(a, h), lift(c, h), 0.088, 0.126, wood)
        } else {
          beam(b, lift(a, 1.077), lift(c, 1.077), 0.137, 0.079, 0xb0b9b6)
          beam(b, lift(a, 0.704), lift(c, 0.704), 0.089, 0.051, 0x829090)
          if (!highway) {
            beam(b, lift(a, 0.302), lift(c, 0.302), 0.083, 0.047, 0x829090)
            beam(b, lift(a, 0.042), lift(c, 0.042), 0.38, 0.167, 0xb2ae9e)
            for (let u = 1; u < 9; u++) {
              b.box(
                a[0] + ((c[0] - a[0]) * u) / 9,
                a[1] + ((c[1] - a[1]) * u) / 9 + 0.666,
                a[2] + ((c[2] - a[2]) * u) / 9,
                0.03,
                0.752,
                0.035,
                0x607575,
                ux,
                uz,
              )
            }
          }
        }
      })
    }
  }
}

function crossings(site: Sites) {
  // Keep the road compiler's actual decks and kerbs. The twin A-7 ways
  // point in opposite directions so their positive outside offsets differ.
  for (const road of site.streets.data.roads) {
    if (![77958890, 77958896, 147414635].includes(road.id)) continue
    const [x, z, xx, zz] = road.p
    const len = Math.hypot(xx - x, zz - z),
      nx = (z - zz) / len,
      nz = (xx - x) / len
    const highway = road.id !== 147414635
    for (const side of highway ? [1] : [-1, 1]) {
      const off = side * (road.width * 0.5 + (highway ? 0.84 : 0.91))
      // Stop before the cart underpass on the east bank, the western path
      // landing on the opposite carriageway, and the tight Casasola bend.
      const end = road.id === 77958890 ? 22.8 : highway ? 3.1 : 2.85
      rail(
        site,
        [x + nx * off, z + nz * off, xx + nx * off - nz * end, zz + nz * off + nx * end],
        highway ? 'motorway' : 'aluminium',
      )
    }
  }
  // Foot/cart bridges across the open sections of the Arroyo del Chopo.
  for (const [x, z, xx, zz] of [
    [-1249.31, -606.96, -1238.49, -610.32],
    [-1230.74, -554.26, -1238.13, -544.55],
    [-1267.58, -329.51, -1262.65, -311.42],
    [-1058.89, 152.86, -1061.74, 146.94],
    [-1027.93, 297.89, -1024.93, 292.58],
    [-678.08, 806.23, -670.38, 805.66],
    chopoBridge,
  ]) {
    const len = Math.hypot(xx - x, zz - z),
      nx = (z - zz) / len,
      nz = (xx - x) / len
    for (const side of [-1.25, 1.25])
      rail(site, [x + nx * side, z + nz * side, xx + nx * side, zz + nz * side], 'footbridge')
    site.main(x, z, (b) => {
      const n = Math.ceil(len / 0.33)
      for (let j = 0; j < n; j++) {
        const px = x + ((xx - x) * (j + 0.5)) / n,
          pz = z + ((zz - z) * (j + 0.5)) / n
        const y = site.streets.surface(px, pz)
        b.box(px, y + 0.013, pz, 2.57, 0.121, len / n - 0.009, j % 3 ? 0xaa916f : 0x9f8465, nx, nz)
      }
    })
  }
  // Two low diversion sills upstream, OSM ways 596114604 and 596114605.
  for (const [x, z, xx, zz] of [
    [-2311.67, -616.43, -2281.86, -622.18],
    [-2230.79, -1071.04, -2208.31, -1067.56],
  ]) {
    site.main(x, z, (b) => {
      let before: V = [x, site.streets.surface(x, z), z]
      for (let j = 1; j <= 10; j++) {
        const px = x + ((xx - x) * j) / 10,
          pz = z + ((zz - z) * j) / 10
        const after: V = [px, site.streets.surface(px, pz), pz]
        beam(b, before, after, 0.94, 0.263, 0xa39d8a)
        before = after
      }
    })
  }
}

function pebble(b: Batch, x: number, y: number, z: number, r: number, rand: () => number) {
  const tones = [0x9f927f, 0x766d5c, 0x706c62, 0x938573, 0xada08b, 0x635d50]
  const color = tones[Math.floor(tones.length * rand())]
  const high = y + r * (0.27 + rand() * 0.48)
  const top = b.vertex([x + r * 0.17, high, z - r * 0.09], color, 0.5, 0.5, 1.03)
  const offset = rand() * 6.28
  const sides = 6
  for (let i = 0; i < sides; i++) {
    const a = offset + (i * 2 * Math.PI) / sides
    const radius = r * (0.76 + rand() * 0.34)
    const dx = Math.cos(a) * radius,
      dz = Math.sin(a) * radius * 0.75
    b.vertex([x + dx, y - 0.076, z + dz], color, 0, 0, 0.55)
    b.vertex([x + dx * 0.71, y + (high - y) * (0.49 + rand() * 0.4), z + dz * 0.65], color, 1, 0, 0.91)
  }
  for (let i = 0; i < sides; i++) {
    const n = top + 1 + i * 2,
      m = top + 1 + ((i + 1) % sides) * 2
    b.triangle(n, n + 1, m)
    b.triangle(n + 1, m + 1, m)
    b.triangle(n + 1, top, m + 1)
  }
}

// RCGG competition guide (2025, p.20): garden containers and piled cuttings
// right of South 10. PNOA MA places the collection strip at the west fork
// into Calle 9A. Set back behind the pavement, in front of the hedge.
function gardenWaste(site: Sites) {
  const x = -1483.8,
    z = 1903.14
  const ux = 0.58517,
    uz = -0.81091
  const y = site.streets.surface(x, z)
  const at = (u: number, h: number, v: number): V => [x + ux * u - uz * v, y + h, z + uz * u + ux * v]
  const centres = [-0.74, 0.74]
  for (const u of centres) {
    for (const side of [-0.31, 0.31]) {
      const [px, , pz] = at(u + side, 0, 0)
      site.solid(px, pz, 0.47)
    }
  }
  for (const u of [-1.97, -2.66]) {
    const [px, , pz] = at(u, 0, 0)
    site.solid(px, pz, 0.36)
  }
  site.close(x, z, (b) => {
    for (const u of centres) {
      const green = u < 0 ? 0x305443 : 0x375e50
      const bin = (du: number, h: number, v: number) => at(u + du, h, v)
      // Tapered shell, shaded at the foot. A raised lip and sun-faded lid
      // keep the two profiles legible against the hedge.
      const corners = [
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
      ]
      const foot = corners.map(([a, c]) => bin(a * 0.51, 0.13, c * 0.35))
      const rim = corners.map(([a, c]) => bin(a * 0.63, 1, c * 0.44))
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4
        b.quad(foot[i], foot[j], rim[j], rim[i], green, 1, 1, 0, 0, 0.43)
      }
      b.quad(foot[3], foot[2], foot[1], foot[0], 0x233e35)
      for (const s of [-1, 1]) {
        for (const v of [-0.29, 0.29]) {
          const [px, , pz] = bin(s * 0.43, 0, v)
          b.cylinder(px, y - 0.025, pz, 0.078, 0.078, 0.17, 5, 0x262b27, false)
        }
        const rib = s * 0.415
        b.quad(
          bin(rib - 0.022, 0.24, 0.366),
          bin(rib + 0.022, 0.24, 0.366),
          bin(rib + 0.022, 0.95, 0.443),
          bin(rib - 0.022, 0.95, 0.443),
          0x547363,
        )
      }
      const [px, , pz] = bin(0, 0, 0)
      b.box(px, y + 0.997, pz, 1.335, 0.087, 0.971, 0x233e35, ux, uz)
      b.box(px, y + 1.075, pz, 1.29, 0.083, 0.929, u < 0 ? 0x466853 : 0x547867, ux, uz)
      const [hx, , hz] = bin(0, 0, 0.483)
      b.box(hx, y + 1.063, hz, 0.34, 0.045, 0.078, 0x859080, ux, uz)
    }
    // Short, crossed forks with a few sprays of olive and drying leaves.
    const rng = random(109)
    for (let i = 0; i < 5; i++) {
      const v = (i - 2) * 0.14
      const h = 0.058 + (2 - Math.abs(i - 2)) * 0.081
      const cut = at(-1.54 - rng() * 0.18, 0.031, v)
      const fork = at(-2.3, h, -v * 0.65)
      const tip = at(-2.89 - rng() * 0.15, h + 0.034, v * 0.83)
      beam(b, cut, fork, 0.058, 0.056, i % 2 ? 0x80603f : 0x9d8058)
      beam(b, fork, tip, 0.04, 0.038, 0x75613f)
      const twig = at(-2.8, h + 0.14, -v)
      beam(b, fork, twig, 0.033, 0.031, 0x75613f)
      for (const s of [-1, 1]) {
        const d = v * 0.83 + s * 0.14
        b.quad(
          tip,
          at(-3.1, h + 0.07, d),
          at(-3.27 - rng() * 0.13, h * 0.61, d + s * 0.09),
          at(-3.19, h + 0.02, d - s * 0.08),
          i % 2 ? 0x8b8040 : 0x586438,
        )
      }
    }
  })
}

export function placeBanks(site: Sites, bed = site.main) {
  crossings(site)
  placeChopo(site, pebble, bed)
  // South 11: timber fence to the sea and a low capped planter on Calle 9A.
  // The west return ends before the public beach access, way 614282765.
  rail(
    site,
    [
      -1363.6, 1972.2, -1374.2, 1985.3, -1385.2, 2000.5, -1399.6, 2016.2, -1423.7, 2035.8, -1427.7, 2048.1, -1439.1,
      2066.5, -1459.2, 2090.6, -1464.2, 2091.3, -1494.3, 2084.6,
    ],
    'timber',
  )
  rail(site, [-1500, 2019.08, -1474, 2001.31, -1456.4, 1989.28, -1439.3, 1977.65], 'planter')

  for (let i = 0; i < shingle.length; i++) {
    const [x, z, radius] = shingle[i]
    site.close(x, z, (b) => {
      const rng = random(i * 71 + 603)
      for (let j = 0; j < 6; j++) {
        const xx = x + (rng() - 0.5) * 2.2,
          zz = z + (rng() - 0.5) * 1.94
        pebble(b, xx, site.streets.surface(xx, zz) + 0.01, zz, radius * (0.3 + 0.74 * rng()), rng)
      }
    })
  }

  gardenWaste(site)

  // White out-of-bounds stakes where 10 crosses Calle 9. Red marks the
  // penalty areas beside 8, 12 and the split pond in front of the 13th.
  for (const [x, z] of [
    [-1465, 1851],
    [-1469, 1862],
    [-1473, 1873],
    [-1477, 1884],
    [-1481, 1895],
    [-1458, 1871],
    [-1462, 1882],
    [-1466, 1893],
    [-1469, 1900],
    [-1645, 1832],
    [-1629, 1844],
    [-1611, 1856],
    [-1590, 1870],
    [-1574, 1888],
    [-1569, 1904],
    [-1564, 1923],
    [-1562, 1943],
    [-1687, 1423],
    [-1671, 1451],
    [-1657, 1470],
    [-1668, 1493],
    [-1678, 1529],
    [-1697, 1512],
    [-1713, 1480],
    [-1699, 1451],
  ]) {
    if ((site.streets.nearest(x, z)?.edge ?? 50) < 1.65) continue
    const white = x > -1510
    site.close(x, z, (b) =>
      b.box(x, site.streets.surface(x, z) + 0.31, z, 0.071, 0.683, 0.071, white ? 0xf9f6e8 : 0xc43e2d),
    )
  }
}
