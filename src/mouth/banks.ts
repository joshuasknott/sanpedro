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

export function deposits(streets: Streets, bed: Batch, stones: Batch, grit: Batch, coverage?: number[]) {
  const rng = random(46639872)
  const floor = streets.surface
  const scatter = random(21008)
  const bar: { x: number; y: number; z: number; r: number; wet: boolean }[] = []

  // Broken gravel ridges on the wet foreshore. Darken the water-side toe
  // and roll the landward edge back under the surveyed ground, with the
  // crest no higher than a shoe. The sand UVs are in absolute metres.
  function ridge(side: number, start: number, end: number, span: number) {
    const n = Math.ceil((end - start) / 0.54)
    let previous: V[] = []
    for (let i = 0; i <= n; i++) {
      const row: V[] = []
      const z = mix(start, end, i / n),
        edge = bank(z, side)
      // Taper each end in plan as well as in height. Shift the crest
      // with the toe so the shingle fans project into the water.
      const taper = ease(Math.min(i, n - i) / 4)
      const shoulder =
        side === 1 && z > 2134 && z < 2139
          ? ease((2138 - z) / 3.7)
          : side === -1 && z > 2155 && z < 2159
            ? ease((z - 2155) / 4)
            : 1
      const width = span * shoulder * (0.74 + 0.19 * Math.sin(z * 0.48) + 0.27 * rng()) * (0.12 + taper * 0.88)
      const pocket = ease(0.41 + 0.48 * Math.sin(z * 0.81 + side * 2.3) + 0.31 * Math.cos(z * 1.93))
      const reach = pocket * (z < 2164 ? 0.94 : 0.51)
      const toe = -0.18 - (0.04 + 0.37 * rng() + reach) * taper
      for (let k = 0; k < 5; k++) {
        const u = [toe, toe + 0.19, 0.14 + width * 0.1 - reach * 0.51 * taper, 0.22 + width * 0.64, 0.28 + width][k]
        const x = edge + side * u
        const y =
          floor(x, z) + [-0.055, 0.05, 0.085 + 0.076 * rng(), 0.042 + 0.049 * rng(), -0.054][k] - 0.17 * (1 - taper)
        row.push([x, y, z])
        // Only the crest is opaque. Let the last ripples cross the toe
        // and the sand under the ridge show through at its landward edge.
        coverage?.push(Math.round([0, 29, 236, 178, 0][k] * taper))
        const j = bed.vertex(
          row[k],
          [0x827f6b, 0xb7b098, 0xe9dccc, 0xfff7f0, 0xfff9f3][k],
          x * 0.42,
          z * 0.42,
          [0.35, 0.55, 1.03, 1.37, 1.43][k] * (1 + (rng() - 0.5) * (k < 3 ? 0.53 : 0.15)),
        )
        if (i && k) {
          bed.triangle(j - 6, j - 1, j)
          bed.triangle(j - 6, j, j - 5)
        }
      }
      // Scatter in pockets on either side of the crest. Interpolate on
      // the same diagonal as the mesh, well above the bare terrain here.
      if (taper === 1) {
        const count = Math.floor(10 * scatter() ** 4.5)
        for (let j = 0; j < count; j++) {
          const k = scatter() < 0.58 ? 2 : 3
          const u = scatter(),
            v = scatter()
          const a = previous[k - 1],
            b = v > u ? row[k - 1] : previous[k],
            c = row[k]
          const at = (axis: number) =>
            a[axis] * (1 - Math.max(u, v)) + b[axis] * Math.abs(u - v) + c[axis] * Math.min(u, v)
          bar.push({ x: at(0), y: at(1), z: at(2), r: 0.043 + 0.084 * scatter() ** 2, wet: k === 2 && u < 0.6 })
        }
      }
      previous = row
    }
  }
  // Protected west bank and the broad shingle fan opposite it. The latter
  // spreads across the open beach before pinching in at the last bend.
  ridge(-1, 2087, 2110, 2.2)
  ridge(-1, 2111, 2147.65, 3.1)
  ridge(1, 2089, 2115, 2.7)
  ridge(1, 2114, 2137.6, 4.1)
  ridge(-1, 2155.35, 2171, 3.12)
  ridge(-1, 2170.5, 2197, 3.9)
  ridge(1, 2145.45, 2164, 6.35)
  ridge(1, 2163.5, 2179, 6.2)
  ridge(1, 2179.5, 2193, 3.2)

  // Flattened cobbles with an off-axis crown. Follow the local slope on
  // every vertex, even at a crease between adjacent terrain triangles.
  const rows = new Map<number, { x: number; z: number; r: number }[]>()
  function rock(b: Batch, x: number, z: number, r: number, wet: boolean, lift = 0) {
    if (
      streets.shore(x) - z < 11 + r ||
      reserved.some(([px, pz]) => (px - x) ** 2 + (pz - z) ** 2 < (1.9 + r) ** 2)
    )
      return
    // Check the nearby rows for the larger pairs before
    // settling another stone against the bank.
    const row = Math.floor(z)
    for (let j = row - 2; j <= row + 2; j++) {
      if (rows.get(j)?.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < (r + p.r) ** 2)) return
    }
    if (!rows.has(row)) rows.set(row, [])
    rows.get(row)!.push({ x, z, r })
    const base = greys[Math.floor(rng() * greys.length)]
    const a = TAU * rng(),
      c = Math.cos(a),
      s = Math.sin(a),
      ratio = 0.38 + 0.55 * rng()
    const chip = r < 0.13
    const h = r * (0.25 + 0.54 * rng()) * (chip ? 0.56 : 1),
      tint = (wet ? 0.64 : 0.97) * (0.86 + 0.32 * rng())
    // A single ring suffices for the small chips. Keep the second
    // shoulder and a flatter, chipped crown on the larger riprap.
    const sides = r > 0.24 ? 7 : 5
    const center = b.vertex(
      [x + r * c * 0.13, floor(x, z) + lift + h + (chip ? 0.006 : 0.014), z + r * s * 0.13],
      base,
      0,
      0,
      tint,
    )
    for (let i = 0; i < sides; i++) {
      const angle = ((i + rng() * 0.28) * TAU) / sides,
        radius = r * (0.78 + 0.22 * rng())
      const u = radius * Math.cos(angle),
        v = radius * ratio * Math.sin(angle)
      const dx = c * u - s * v,
        dz = s * u + c * v,
        t = 0.41 + rng() * 0.43
      if (chip) {
        b.vertex([x + dx, floor(x + dx, z + dz) + lift - 0.029, z + dz], base, 0, 0, tint * 0.34)
        b.triangle(center + 1 + i, center, center + 1 + ((i + 1) % sides))
        continue
      }
      b.vertex([x + dx, floor(x + dx, z + dz) - 0.024, z + dz], base, 0, 0, tint * 0.23)
      b.vertex(
        [x + dx * t, floor(x + dx * t, z + dz * t) + lift + h * (0.44 + rng() * 0.56) + 0.009, z + dz * t],
        base,
        0,
        0,
        tint * 0.79,
      )
    }
    if (chip) return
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
    [-1, 2092, 2142, 0.61],
    [1, 2093, 2112, 0.27],
    [1, 2116, 2135, 0.42],
    [-1, 2156, 2196, 0.26],
    [1, 2146, 2191, 0.32],
  ]) {
    for (let mid = start + 1; mid < end - 1; mid += 0.65 + rng() ** 1.4 * 6.2) {
      const spread = 0.63 + rng() * 1.15,
        offset = rng() * 1.39 - 0.28,
        largeCount = 3 + Math.floor(rng() ** 2 * 12)
      for (let i = 0; i < 32; i++) {
        const z = mid + (rng() - rng()) * spread
        const d = offset + (rng() - rng()) * 1.38 + 0.27
        const x = bank(z, side) + side * d
        const large = i < largeCount
        if (!large && z >= 2146 && d > -0.2 && d < 1.3) continue
        const r = large ? Math.max(0.13, scale * (0.28 + 0.72 * rng() ** 1.42)) : 0.035 + 0.086 * rng() ** 2
        rock(large ? stones : grit, x, z, r, d < 0.45)
      }
    }
  }
  // Half-buried clusters of larger wet stones just beyond the toe.
  // They break the shadow line without continuing across the channel.
  const washout = random(214013)
  for (const [side, z0, reach, size] of [
    [1, 2118, 1.46, 0.27],
    [1, 2134, 0.87, 0.38],
    [-1, 2125, 1.36, 0.51],
    [-1, 2138, 1.22, 0.43],
    [-1, 2144, 1.31, 0.32],
    [1, 2148, 0.82, 0.24],
    [1, 2157, 1.29, 0.32],
    [-1, 2161, 1.17, 0.39],
    [-1, 2173, 0.72, 0.23],
  ]) {
    for (let j = 0; j < 15; j++) {
      const t = washout() - washout()
      const z = z0 + t * 1.78
      const x = bank(z, side) - side * reach * (0.5 + 0.64 * t + 0.66 * (washout() - washout()))
      const r = j === 0 ? size : 0.046 + (size - 0.046) * washout() ** 2.4
      rock(r > 0.13 ? stones : grit, x, z, r, true)
    }
  }
  for (const { x, y, z, r, wet } of bar) rock(grit, x, z, r, wet, y - floor(x, z))
}

// Fine sand over the edges of the existing 2.2 m trail. The municipal
// Casasola project doesn't establish a footbridge across this channel.
// Keep the low alignment and the worn centre clear through both bends.
export function wash(streets: Streets, bed: Batch, grit: Batch, coverage?: number[]) {
  const rng = random(214565)
  const atPool = (p: number[]) =>
    p.findIndex(
      (x, i) =>
        i % 2 === 1 &&
        i >= 5 &&
        i + 7 < p.length &&
        Math.abs(x + 1523.84) < 0.5 &&
        Math.abs(p[i + 1] - 2145.65) < 0.5,
    )
  const trail = streets.data.paths.find((p) => p[0] === 0 && atPool(p) >= 0)
  if (!trail) return
  const bend = atPool(trail)
  const normal = (i: number) => {
    const dx = trail[i + 2] - trail[i],
      dz = trail[i + 3] - trail[i + 1]
    const length = Math.hypot(dx, dz)
    return [-dz / length, dx / length, length]
  }
  const joint = (i: number) => {
    const [a, b] = normal(i - 2),
      [c, d] = normal(i)
    const scale = 1 / (1 + a * c + b * d)
    return [(a + c) * scale, (b + d) * scale]
  }
  for (const side of [-1, 1]) {
    let first = true
    for (let i = bend - 2; i <= bend + 2; i += 2) {
      const a = joint(i),
        b = joint(i + 2)
      const count = Math.ceil(normal(i)[2] / 0.46)
      for (let j = i === bend - 2 ? 0 : 1; j <= count; j++) {
        const t = j / count
        const x = mix(trail[i], trail[i + 2], t),
          z = mix(trail[i + 1], trail[i + 3], t)
        const wet = ease(Math.min(x - bank(z, -1), bank(z, 1) - x) / 2 + 0.5)
        const end = i === bend - 2 ? j : i === bend + 2 ? count - j : count
        const fade = 1 - ease(end / 6)
        const shore = 1 - Math.abs(2 * wet - 1)
        const width = (1.42 + 0.56 * Math.sin(z * 1.21 + side) + 0.76 * rng()) * (1 - 0.76 * wet) + 1.12 * shore
        const row: V[] = []
        // Let the outside of the shoulder slump below the water surface.
        for (const [u, h, light] of [
          [0.66 + 0.17 * rng(), -0.024, 1.31],
          [0.92 + 0.13 * rng(), 0.023, 1.45 - 0.5 * wet],
          [1.12 + 0.17 * rng(), 0.054 + 0.045 * rng(), 1.19 - 0.56 * wet],
          [1.24 + 0.53 * width, 0.044, 1.4 - 1.08 * wet],
          [1.3 + width, -0.05, 1.28 - 1.05 * wet],
        ]) {
          const px = x + side * u * mix(a[0], b[0], t),
            pz = z + side * u * mix(a[1], b[1], t)
          const p: V = [px, streets.surface(px, pz) + h - 0.13 * fade, pz]
          row.push(p)
          // Let the wash meet the channel at a different angle on each
          // shoulder, following the local water edge at this vertex.
          const margin = Math.min(px - bank(pz, -1), bank(pz, 1) - px)
          const soaked = ease(0.78 + margin * 0.72) * ease(u - 0.92)
          const tint = mix(light, 0.38, soaked)
          coverage?.push(Math.round([0, 110, 221, 130, 0][row.length - 1] * (1 - fade)))
          const k = bed.vertex(p, u > 1.3 ? 0xfff7f0 : 0xefe3d2, px * 0.42, pz * 0.42, tint * (0.9 + 0.2 * rng()))
          if (!first && row.length > 1) {
            bed.triangle(k - 6, k - 1, k)
            bed.triangle(k - 6, k, k - 5)
          }
        }
        // Flat shale washed into small pockets along the outside seam.
        if (!fade && rng() < 0.59 + 0.24 * Math.sin(x * 2.3)) {
          const radius = 0.049 + 0.12 * rng() ** 2
          const across = rng() ** 2
          const [px, py, pz] = row[2].map((v, i) => mix(v, row[3][i], across))
          const color = greys[Math.floor(rng() * greys.length)]
          const top = grit.vertex([px, py + radius * 0.31, pz], color, 0, 0, 1 - 0.48 * wet)
          for (let k = 0; k < 5; k++) {
            const angle = (k * TAU) / 5 + 0.27 * rng()
            grit.vertex(
              [px + radius * Math.cos(angle), py - 0.043, pz + 0.81 * radius * Math.sin(angle)],
              color,
              0,
              0,
              0.31,
            )
            grit.triangle(top + 1 + k, top, top + 1 + ((k + 1) % 5))
          }
        }
        first = false
      }
    }
  }
}
