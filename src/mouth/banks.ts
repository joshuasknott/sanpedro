import { ease, mix, random, TAU } from '../math.ts'
import type { Batch, V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { shingle } from '../golf/survey.ts'

// [south, west, east] sections through the compiled CURRENT faces, metres.
// Retain the asymmetric pool and the sharp turn back out to sea. Leave the
// break in the mesh where the public track crosses both banks.
const sections = [
  [2020, -1572.91, -1555.56],
  [2026, -1570.41, -1553.86],
  [2030, -1568.65, -1553.41],
  [2036, -1566.92, -1552.65],
  [2044, -1564.86, -1549.98],
  [2054, -1564.43, -1545.96],
  [2058, -1564.09, -1543.74],
  [2068, -1561.91, -1540.58],
  [2072, -1560.71, -1538.78],
  [2084, -1554.94, -1529.44],
  [2088, -1553.91, -1526.54],
  [2094, -1553.54, -1523.54],
  [2104, -1553.13, -1523.19],
  [2108, -1552.2, -1522.02],
  [2114, -1549.78, -1518.55],
  [2118, -1546.63, -1515.93],
  [2120, -1545.06, -1515.71],
  [2124, -1542.23, -1515.6],
  [2128, -1539.86, -1515.95],
  [2140, -1533.49, -1517.88],
  [2146, -1530.19, -1518.22],
  [2152, -1526.81, -1517.73],
  [2156, -1526.19, -1517.49],
  [2160, -1525.15, -1517.76],
  [2164, -1524.63, -1518.03],
  [2178, -1523.83, -1518.99],
  [2180, -1523.72, -1517.87],
  [2184, -1521.08, -1515.17],
  [2188, -1517.82, -1511.38],
  [2194, -1511.37, -1504.68],
  [2198, -1507.02, -1500.92],
]
export function bank(z: number, side: number) {
  const k = side < 0 ? 1 : 2
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1],
      b = sections[i]
    if (z <= b[0]) return mix(a[k], b[k], (z - a[0]) / (b[0] - a[0]))
  }
  throw Error('Outside the Guadalmina mouth survey')
}

const greys = [0x71685b, 0x918574, 0x635f58, 0x9c927d, 0xc1b39e, 0x89857c, 0x706a62, 0xa88566]
const reserved = shingle.filter(([, z]) => z > 2010)

export function deposits(streets: Streets, bed: Batch, stones: Batch, grit: Batch) {
  const rng = random(46639872)
  const floor = streets.surface
  const scatter = random(21008)
  const bar: { x: number; y: number; z: number; r: number; wet: boolean }[] = []

  // Broken gravel ridges on the wet foreshore. Darken the water-side toe
  // and roll the landward edge back under the surveyed ground, with the
  // crest no higher than a shoe. The sand UVs are in absolute metres.
  function ridge(side: number, start: number, end: number, span: number) {
    const n = Math.ceil((end - start) / 0.45)
    let previous: V[] = []
    for (let i = 0; i <= n; i++) {
      const row: V[] = []
      const z = mix(start, end, i / n),
        edge = bank(z, side)
      const taper = ease(Math.min(i, n - i) / 4)
      const width = span * (0.58 + 0.19 * Math.sin(z * 1.17) + 0.31 * rng()) * (0.45 + taper * 0.55)
      const toe = -0.08 - (0.1 + 0.14 * rng() + 0.09 * Math.sin(z * 1.53)) * taper
      for (let k = 0; k < 5; k++) {
        const u = [toe, toe + 0.13, 0.12 + width * 0.18, 0.22 + width * 0.7, 0.28 + width][k]
        const x = edge + side * u
        const y = floor(x, z) + [-0.055, 0.05, 0.09 + 0.047 * rng(), 0.044, -0.054][k] - 0.18 * (1 - taper)
        row.push([x, y, z])
        const j = bed.vertex(
          row[k],
          [0x968166, 0xc3a98b, 0xe2cdb4, 0xf8e7cf, 0xfff6ec][k],
          x * 0.42,
          z * 0.42,
          [0.25, 0.39, 0.83, 1.05, 1.33][k] * (0.87 + 0.3 * rng()),
        )
        if (i && k) {
          bed.triangle(j - 6, j - 1, j)
          bed.triangle(j - 6, j, j - 5)
        }
      }
      // Scatter in pockets on either side of the crest. Interpolate on
      // the same diagonal as the mesh, well above the bare terrain here.
      if (taper === 1) {
        const count = Math.floor(10 * scatter() ** 2)
        for (let j = 0; j < count; j++) {
          const k = scatter() < 0.64 ? 2 : 3
          const u = scatter(),
            v = scatter()
          const a = previous[k - 1],
            b = v > u ? row[k - 1] : previous[k],
            c = row[k]
          const at = (axis: number) =>
            a[axis] * (1 - Math.max(u, v)) + b[axis] * Math.abs(u - v) + c[axis] * Math.min(u, v)
          bar.push({ x: at(0), y: at(1), z: at(2), r: 0.04 + 0.073 * scatter() ** 2, wet: k === 2 && u < 0.6 })
        }
      }
      previous = row
    }
  }
  ridge(-1, 2156, 2171, 1.3)
  ridge(-1, 2170.5, 2197, 2.1)
  ridge(1, 2146, 2164, 2.4)
  ridge(1, 2163.5, 2179, 1.25)
  ridge(1, 2179.5, 2193, 1.9)

  // Flattened cobbles with an off-axis crown. Follow the local slope on
  // every vertex, even at a crease between adjacent terrain triangles.
  const rows = new Map<number, { x: number; z: number; r: number }[]>()
  function rock(b: Batch, x: number, z: number, r: number, wet: boolean, lift = 0) {
    if (
      streets.shore(x) - z < 11 + r ||
      reserved.some(([px, pz]) => (px - x) ** 2 + (pz - z) ** 2 < (1.9 + r) ** 2)
    )
      return
    // Even the largest pair spans less than a metre. Check just
    // neighbouring rows before settling another stone against the bank.
    const row = Math.floor(z)
    for (let j = row - 1; j <= row + 1; j++) {
      if (rows.get(j)?.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < (r + p.r) ** 2)) return
    }
    if (!rows.has(row)) rows.set(row, [])
    rows.get(row)!.push({ x, z, r })
    const base = greys[Math.floor(rng() * greys.length)]
    const a = TAU * rng(),
      c = Math.cos(a),
      s = Math.sin(a),
      ratio = 0.49 + 0.44 * rng()
    const h = r * (0.32 + 0.42 * rng()),
      tint = (wet ? 0.64 : 0.97) * (0.86 + 0.32 * rng())
    const sides = r > 0.24 ? 7 : 5
    const center = b.vertex([x + r * c * 0.13, floor(x, z) + lift + h + 0.014, z + r * s * 0.13], base, 0, 0, tint)
    for (let i = 0; i < sides; i++) {
      const angle = ((i + rng() * 0.28) * TAU) / sides,
        radius = r * (0.78 + 0.22 * rng())
      const u = radius * Math.cos(angle),
        v = radius * ratio * Math.sin(angle)
      const dx = c * u - s * v,
        dz = s * u + c * v,
        t = 0.52 + rng() * 0.28
      b.vertex([x + dx, floor(x + dx, z + dz) - 0.024, z + dz], base, 0, 0, tint * 0.23)
      b.vertex(
        [x + dx * t, floor(x + dx * t, z + dz * t) + lift + h * (0.57 + rng() * 0.35) + 0.009, z + dz * t],
        base,
        0,
        0,
        tint * 0.79,
      )
    }
    for (let i = 0; i < sides; i++) {
      const j = center + 1 + 2 * i,
        k = center + 1 + 2 * ((i + 1) % sides)
      b.triangle(j, j + 1, k)
      b.triangle(k, j + 1, k + 1)
      b.triangle(j + 1, center, k + 1)
    }
  }

  // The protected villa edge ends before the beach. No continuous stone
  // wall across the open bar. Keep the much finer tail of each fan close.
  for (const [side, start, end, scale] of [
    [-1, 2059, 2089, 0.44],
    [-1, 2108, 2139, 0.49],
    [1, 2093, 2112, 0.27],
    [1, 2121, 2134, 0.31],
    [-1, 2156, 2196, 0.26],
    [1, 2148, 2191, 0.25],
  ]) {
    for (let mid = start + 1; mid < end - 1; mid += 1.2 + rng() * 4) {
      const spread = 0.63 + rng() * 1.15,
        offset = rng() * 0.95
      for (let i = 0; i < 38; i++) {
        const z = mid + (rng() - rng()) * spread
        const d = offset + (rng() - rng()) * 1.38 + 0.27
        const x = bank(z, side) + side * d
        const large = i < 12
        if (!large && z >= 2146 && d > -0.2 && d < 1.3) continue
        const r = large ? scale * (0.43 + 0.57 * rng()) : 0.035 + 0.086 * rng() ** 2
        rock(large ? stones : grit, x, z, r, d < 0.45)
      }
    }
  }
  for (const { x, y, z, r, wet } of bar) rock(grit, x, z, r, wet, y - floor(x, z))
}
