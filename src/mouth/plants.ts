import { mix, random, TAU } from '../math.ts'
import type { Batch, V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { bank } from './banks.ts'

// Triangular tapered culms and woody branches. The second ring is offset
// laterally so leaves attach to the actual leaning axis at every node.
function stem(b: Batch, a: V, end: V, r: number, tip: number, color: number, sides = 3) {
  for (let i = 0; i < sides; i++) {
    const t = (i * TAU) / sides,
      x = Math.cos(t),
      z = Math.sin(t)
    const j = b.vertex([a[0] + r * x, a[1], a[2] + r * z], color, 0, 0, 0.42)
    b.vertex([end[0] + tip * x, end[1], end[2] + tip * z], color)
    const next = i + 1 === sides ? j - i * 2 : j + 2
    b.triangle(j, j + 1, next)
    b.triangle(next, j + 1, next + 1)
  }
}

export function reeds(streets: Streets, canes: Batch, blades: Batch) {
  const rng = random(1414591554)
  const greens = [0x748846, 0x60733e, 0x8b984e, 0x98a65d]
  const straw = [0xb39b64, 0xc7ad74, 0x967644, 0x9d914e]
  // Clumps of Arundo at the pool, short and wind-combed at its southern
  // lip. A sheltered low pocket on the tip of the gravel spit is isolated.
  for (const [side, z0, length, offset, depth, height] of [
    [1, 2027, 15, 2.5, 2.2, 3.3],
    [1, 2044, 12, 1.9, 1.7, 2.7],
    [1, 2059, 21, 2.6, 2.35, 3.8],
    [1, 2085, 11, 2.4, 1.9, 2.5],
    [1, 2104, 5, 2.5, 1.5, 1.6],
    [1, 2114, 15, 2.7, 2.2, 2.25],
    [1, 2130, 4, 1.9, 1.6, 1.4],
    [-1, 2032, 18, 2.6, 2.1, 3],
    [-1, 2120, 10, 3.6, 1.7, 2.3],
    [-1, 2132, 9, 3.4, 2, 1.85],
    [-1, 2161, 6, 3.5, 1.1, 1.05],
  ]) {
    for (let i = 0; i < length * 1.05; i++) {
      const u = (i + rng()) / Math.ceil(length * 1.05)
      const z = z0 + u * length,
        x = bank(z, side) + side * (offset + (rng() - 0.5) * depth)
      // Vary whole tussocks together. Short gaps expose the older dry
      // leaves around the feet of the taller, greener stands.
      const vigour = rng()
      const h = height * (0.59 + 0.41 * Math.sin(Math.PI * u)) * (0.54 + 0.63 * vigour)
      const angle = rng() * TAU,
        count = 3 + Math.floor(4 * vigour)
      for (let j = 0; j < count; j++) {
        const a = angle + j * 2.4,
          radius = 0.12 + 0.34 * rng()
        const px = x + radius * Math.cos(a),
          pz = z + radius * Math.sin(a)
        const y = streets.surface(px, pz) - 0.08,
          tall = h * (0.74 + 0.36 * rng())
        const spread = 0.04 + 0.57 * radius
        const dx = (spread * Math.cos(a) - 0.087) * tall,
          dz = (spread * Math.sin(a) + 0.046) * tall
        const node = (t: number): V => [px + t * dx, y + t * tall, pz + t * dz]
        stem(canes, node(0), node(1), 0.021, 0.011, rng() < 0.44 ? 0xa1974a : 0xb7a366)
        // Alternate sides, broad at the elbow and tapering to a drooping tip.
        const leaves = 7 + Math.floor(rng() * 3)
        for (let k = 0; k < leaves; k++) {
          const t = 0.14 + (0.78 * (k + rng() * 0.42)) / leaves,
            origin = node(t),
            bearing = a + k * 2.82 + rng() * 0.51
          const c = Math.cos(bearing),
            s = Math.sin(bearing)
          const len = (0.41 + 0.41 * rng()) * Math.min(1, tall * 0.71),
            w = (0.058 + rng() * 0.046) * len
          const dry = t < 0.47 - 0.21 * vigour + rng() * 0.1
          const color = (dry ? straw : greens)[Math.floor(rng() * 4)]
          const arch = dry ? 0.035 : 0.13 + t * 0.27
          const tip = dry ? -0.23 - 0.35 * rng() : t * 0.89 - 0.38 + 0.19 * (rng() - 0.5)
          const point = (r: number, up: number, side: number): V => [
            origin[0] + len * r * c - w * side * s,
            origin[1] + len * up,
            origin[2] + len * r * s + w * side * c,
          ]
          const batch = k % 3 === 0 ? blades : canes
          // A pointed base keeps the elbow in silhouette with two faces.
          // Drop only the buried first leaf in the dense inland stands.
          if (k === 0 && z < 2130) continue
          const id = batch.vertex(origin, color, 0, 0, t * 0.45 + 0.31)
          batch.vertex(point(0.46, arch, 1), color)
          batch.vertex(point(0.46, arch + 0.04, -1), color, 0, 0, 1.11)
          batch.vertex(point(dry ? 0.66 : 0.9, tip, 0), color, 0, 0, 1.06)
          batch.triangle(id, id + 1, id + 2)
          batch.triangle(id + 2, id + 1, id + 3)
        }
        // A loose, wind-bent panicle. Split the silhouette into awns
        // around the actual stem tip instead of capping it with a cone.
        if (tall > 1 && rng() < 0.38) {
          const size = Math.min(0.49, tall * (0.12 + rng() * 0.11))
          const [tx, ty, tz] = node(1)
          const base = canes.vertex(node(0.96), 0x98724b)
          for (let k = 0; k < 4; k++) {
            const theta = a + k * 2.4,
              reach = size * (0.61 + rng() * 0.45)
            const ox = Math.cos(theta) * size,
              oz = Math.sin(theta) * size
            const id = canes.vertex([tx - reach * 0.12 + ox * 0.11, ty + reach * 0.39, tz + oz * 0.11], 0xd1b380)
            canes.vertex(
              [tx - reach * 0.12 + ox * 0.11 - oz * 0.12, ty + reach * 0.46, tz + oz * 0.11 + ox * 0.12],
              0xe7ca95,
            )
            canes.vertex([tx - reach * 0.43 + ox * 0.22, ty + reach, tz + oz * 0.22], 0xf4e0b5)
            canes.triangle(base, id, id + 1)
            canes.triangle(id + 1, id, id + 2)
          }
        }
      }
    }
  }

  // Pockets at the waterline, distinct from the tall canes on dry ground.
  // The Casasola side is sheltered, with a last short stand on the spit.
  // Keep the eastern gravel tongue mostly open beyond the crossing.
  const rush = random(53794091)
  const rushes = [0x778052, 0x949658, 0x576448, 0x879563]
  for (const [side, centre, spread, height, inset] of [
    [-1, 2094, 2.7, 1.26, 0.36],
    [-1, 2113, 1.9, 0.95, 0.1],
    [-1, 2127, 3.4, 1.33, 0.34],
    [-1, 2135, 1.4, 0.86, -0.16],
    [-1, 2140, 2.7, 1.44, 0.21],
    [-1, 2145, 1.2, 0.82, -0.18],
    [-1, 2158, 1.7, 0.63, 0.25],
    [-1, 2163, 2.6, 1.03, 0.08],
    [-1, 2168, 1.5, 0.57, 0.82],
    [1, 2106, 2.5, 0.84, -0.15],
    [1, 2118, 2.9, 1.41, 0.63],
    [1, 2124, 1.3, 0.79, -0.05],
    [1, 2132, 2.3, 1.19, 0.28],
    [1, 2136, 0.95, 0.69, -0.13],
    [1, 2148, 1.55, 0.46, 0.7],
    [1, 2156, 1.2, 0.36, 1.27],
  ]) {
    for (let i = 0; i < spread * 4; i++) {
      const u = rush() - rush()
      const z = centre + u * spread
      const x = bank(z, side) + side * (inset + 0.52 * (rush() - rush()))
      const h = height * (1 - 0.55 * Math.abs(u)) * (0.62 + 0.57 * rush())
      const count = 6 + Math.floor(6 * rush())
      const tone = rushes[Math.floor(4 * rush())]
      for (let j = 0; j < count; j++) {
        const angle = j * 2.4 + i * 0.69
        const c = Math.cos(angle),
          s = Math.sin(angle)
        const dry = rush() < 0.32
        const dx = h * (c * (dry ? 0.59 : 0.28) - 0.1)
        const dz = h * (s * (dry ? 0.59 : 0.28) + 0.05)
        const px = x + 0.15 * c,
          pz = z + 0.15 * s
        const y = streets.surface(px, pz) - 0.043
        const bend = h * (dry ? 0.36 : 0.61)
        const top = h * (dry ? 0.15 + 0.4 * rush() : 0.74 + 0.51 * rush())
        const w = 0.012 + 0.017 * rush()
        const tint = dry ? straw[Math.floor(4 * rush())] : tone
        const b = j % 3 === 0 ? canes : blades
        const root = b.vertex([px, y, pz], tint, 0, 0, 0.15)
        b.vertex([px + 0.4 * dx - w * s, y + bend, pz + 0.4 * dz + w * c], tint, 0, 0, 0.82)
        b.vertex([px + 0.4 * dx + w * s, y + bend + 0.02, pz + 0.4 * dz - w * c], tint, 0, 0, 0.74)
        b.vertex([px + dx, y + top, pz + dz], tint, 0, 0, 1.22)
        b.triangle(root, root + 1, root + 2)
        b.triangle(root + 2, root + 1, root + 3)
        if (!dry && top > 0.66 && rush() < 0.21) {
          const head = b.vertex([px + dx - 0.01, y + top + 0.08, pz + dz - 0.022], 0xb89963)
          b.vertex([px + dx + 0.018, y + top + 0.063, pz + dz + 0.022], 0xcab67d)
          b.vertex([px + dx - 0.05, y + top + 0.18, pz + dz + 0.03], 0xe2ce9c)
          b.triangle(root + 3, head, head + 1)
          b.triangle(head + 1, head, head + 2)
        }
      }
    }
  }

  // Low, wind-combed rushes break up the bare strip between the tall
  // canes and the tide line. The drier strand carries broken cane too.
  const fringe = random(46639873)
  for (const [cx, cz, reach, height] of [
    [-1514.2, 2115, 2.2, 0.71],
    [-1514, 2121, 1.4, 0.82],
    [-1510, 2130, 2, 0.58],
    [-1508, 2131, 1.3, 0.43],
    [-1503, 2128, 1.2, 0.37],
    [-1541, 2135, 1.7, 0.76],
    [-1537, 2142, 1.8, 0.52],
    [-1536, 2152, 1.1, 0.41],
    [-1531, 2165, 1.4, 0.55],
    [-1504, 2140, 1.5, 0.28],
    [-1509, 2144, 1.7, 0.35],
    [-1511, 2148, 1.2, 0.42],
    [-1510, 2158, 1.7, 0.3],
    [-1514, 2165, 1.4, 0.44],
  ]) {
    for (let i = 0; i < 7; i++) {
      const theta = i * 2.4,
        r = reach * fringe()
      const x = cx + r * Math.cos(theta),
        z = cz + r * Math.sin(theta)
      const y = streets.surface(x, z)
      const h = height * (1.17 - (r * 0.48) / reach)
      if (i % 2 === 0) {
        const len = 0.14 + 0.31 * fringe()
        const dx = len * Math.cos(theta),
          dz = len * Math.sin(theta)
        const u = 0.023 * dz,
          v = 0.023 * dx
        const tip = streets.surface(x + dx, z + dz)
        blades.quad(
          [x + u, y - 0.008, z - v],
          [x + dx + u, tip + 0.01, z + dz - v],
          [x + dx - u, tip + 0.027, z + dz + v],
          [x - u, y + 0.024, z + v],
          0xb28c55,
          1,
          1,
          0,
          0,
          0.38,
          1,
        )
      }
      for (let j = 0; j < 5; j++) {
        const a = j * 2.4 + theta
        const c = Math.cos(a),
          s = Math.sin(a)
        const dry = j < 2,
          w = 0.009 + fringe() * 0.014
        const color = (dry ? straw : greens)[Math.floor(fringe() * 4)]
        const len = h * (dry ? 0.83 : 0.42) * (0.68 + 0.6 * fringe())
        // Bent blades, with the outer straw folding over the low gravel.
        const tip = h * (dry ? 0.22 : 0.63 + 0.44 * fringe())
        const arch = Math.max(h * 0.45, tip * 0.72)
        const point = (t: number, up: number, side: number): V => [
          x + t * (c * len - 0.09) - w * s * side,
          y + up,
          z + t * s * len + w * c * side,
        ]
        const base = blades.vertex(point(0, -0.035, 1), color, 0, 0, 0.28)
        blades.vertex(point(0, -0.035, -1), color, 0, 0, 0.24)
        blades.vertex(point(0.43, arch, 0.84), color, 0, 0, 0.86)
        blades.vertex(point(0.43, arch, -0.84), color, 0, 0, 0.8)
        blades.vertex(point(1, tip, 0), color, 0, 0, 1.19)
        blades.triangle(base, base + 1, base + 2)
        blades.triangle(base + 2, base + 1, base + 3)
        blades.triangle(base + 2, base + 3, base + 4)
      }
    }
  }
}

// Layer the original cutouts around each branch end, including sloping
// upper surfaces. The centre stays dense when seen from above the crown.
function spray(b: Batch, rng: () => number, center: V, width: number, height: number, tile: number, tone: number) {
  const [x, y, z] = center,
    angle = rng() * TAU
  for (let i = 0; i < 4; i++) {
    const a = angle + i * 2.4,
      c = Math.cos(a),
      s = Math.sin(a)
    const w = width * (0.4 + 0.13 * rng()),
      h = height * (0.43 + 0.09 * rng())
    const point = (u: number, v: number): V => {
      const lean = (i === 3 ? -0.87 : 0.14 + rng() * 0.09) * w * v
      return [x + w * c * u - s * lean, y + h * v * (i === 3 ? 0.25 : 1), z + w * s * u + c * lean]
    }
    b.quad(
      point(-1, -1),
      point(1, -1),
      point(1, 1),
      point(-1, 1),
      tone,
      0.488,
      0.488,
      (tile % 2) * 0.5 + 0.006,
      tile < 2 ? 0.506 : 0.006,
      0.47,
      0.96 + rng() * 0.2,
    )
  }
}

export function gardens(streets: Streets, wood: Batch, leaves: Batch) {
  const solids: { x: number; z: number; r: number }[] = []
  const rng = random(537940956)
  // Broken garden screens, including returns onto the side lawns. Keep
  // the villa pool terraces, mature mapped palms and public trail outside.
  for (const [x, z, xx, zz, h] of [
    [-1570, 2074, -1563, 2088, 1.8],
    [-1561, 2108, -1555, 2119, 1.4],
    [-1554, 2120, -1547, 2134, 2.05],
    [-1547, 2134, -1545, 2151, 1.65],
    [-1545, 2151, -1553, 2165, 1.95],
    [-1555, 2169, -1565, 2186, 1.25],
    [-1565, 2186, -1577, 2190, 1.6],
    [-1569, 2194, -1582, 2211, 1.35],
    [-1584, 2211, -1596, 2203, 1.4],
    [-1587, 2215, -1590, 2220, 2.05],
    [-1618, 2229, -1630, 2236, 1.55],
    [-1632, 2241, -1659, 2251, 1.9],
    [-1659, 2251, -1658, 2242, 1.8],
    [-1666, 2252, -1675, 2255, 1.5],
  ]) {
    const n = Math.ceil(Math.hypot(xx - x, zz - z) / 1.36),
      tone = rng() < 0.5 ? 0xc6daaa : 0xc8e0d1
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n,
        px = mix(x, xx, t),
        pz = mix(z, zz, t),
        y = streets.surface(px, pz)
      const size = h * (0.86 + rng() * 0.24)
      spray(leaves, rng, [px, y + size * 0.41, pz], 2.3, size * 1.25, 2, tone)
      if (rng() < 0.24) spray(leaves, rng, [px + 0.42, y + size * 0.72, pz + 0.28], 1.66, size * 0.74, 0, 0xabc091)
    }
  }
  // Multi-stemmed tamarisk beside the pool and taller canopies within
  // Casasola. Only substantial garden trunks are hard obstacles.
  for (const [x, z, h, tile] of [
    [-1548, 2028, 4.1, 0],
    [-1536, 2066, 3.3, 0],
    [-1520, 2091, 3.7, 0],
    [-1512, 2125, 2.85, 0],
    [-1549, 2128, 3.5, 0],
    [-1541, 2145, 3.1, 0],
    [-1534, 2170, 2.05, 0],
    [-1567, 2118, 7.1, 1],
    [-1548, 2140, 8.7, 1],
    [-1554, 2172, 6.6, 0],
    [-1577, 2201, 8.8, 1],
    [-1591, 2208, 5.8, 0],
    [-1619, 2228, 9.6, 1],
    [-1628, 2233, 7.6, 1],
    [-1643, 2240, 6.5, 0],
    [-1675, 2249, 9.1, 1],
  ]) {
    const tall = h > 5,
      y = streets.surface(x, z),
      fork = tall ? h * 0.37 : 0.16
    const base: V = [x, y + fork, z]
    if (tall) {
      stem(wood, [x, y - 0.22, z], base, 0.24, 0.155, 0x756043, 8)
      solids.push({ x, z, r: 0.23 })
    }
    const angle = rng() * TAU
    for (let j = 0; j < 7; j++) {
      const a = angle + j * 2.4,
        radial = h * (0.1 + (0.29 * j) / 6)
      const top: V = [
        x + radial * Math.cos(a),
        y + h * (0.82 - (0.24 * j) / 6 + 0.07 * rng()),
        z + radial * Math.sin(a),
      ]
      stem(wood, tall ? base : [x, y - 0.12, z], top, tall ? 0.115 : 0.05, 0.016, tall ? 0x685135 : 0x80644c, 5)
      spray(leaves, rng, top, h * (0.49 + 0.21 * rng()), h * (tile ? 0.34 : 0.54), tile, tall ? 0xf0efdc : 0xc3e7ea)
    }
  }
  // A ragged, low scrub layer under the taller canes. Leave the south
  // face of the east-bank spit exposed as it is in the PNOA orthophoto.
  const scrub = random(20262128)
  for (const [side, start, end, inset, height] of [
    [1, 2057, 2081, 3.2, 1.6],
    [1, 2085, 2096, 2.8, 1.3],
    [1, 2109, 2128, 3.4, 1.9],
    [1, 2123, 2134, 4.8, 1.3],
    [-1, 2095, 2116, 2.6, 1.35],
    [-1, 2119, 2144, 3.6, 1.6],
    [-1, 2161, 2173, 3.8, 0.93],
  ]) {
    for (let z = start; z < end; z += 0.64 + 0.76 * scrub()) {
      const x = bank(z, side) + side * (inset + 2.4 * scrub() - 1.2)
      const h = height * (0.51 + 0.54 * scrub()) * (0.48 + 0.54 * Math.sin((Math.PI * (z - start)) / (end - start)))
      const y = streets.surface(x, z)
      spray(
        leaves,
        scrub,
        [x, y + h * 0.31, z],
        1.54 * h + 0.51,
        1.27 * h,
        z % 1 < 0.31 ? 0 : 2,
        scrub() < 0.37 ? 0xf6beac : 0xdfbada,
      )
    }
  }
  // Low mats in the gaps behind the rushes. Bury the card centres so
  // the lower leaves disappear into the grit instead of hovering over it.
  const herbs = random(20262129)
  for (const [side, centre, inset, length, height] of [
    [-1, 2123, 1.48, 3.8, 0.44],
    [-1, 2138, 1.18, 4.2, 0.37],
    [-1, 2144, 1.56, 1.7, 0.52],
    [-1, 2161, 1.65, 3.8, 0.34],
    [-1, 2169, 2.1, 2.5, 0.27],
    [1, 2118, 1.7, 3.5, 0.48],
    [1, 2132, 1.16, 3.2, 0.54],
    [1, 2135, 1.08, 1.3, 0.41],
    [1, 2147, 2.7, 1.9, 0.34],
    [1, 2153, 4.5, 1.6, 0.24],
  ]) {
    const count = 2 + Math.ceil(length)
    for (let j = 0; j < count; j++) {
      const z = centre + (herbs() - herbs()) * length * 0.66
      const x = bank(z, side) + side * (inset + 0.9 * (herbs() - herbs()))
      const h = height * (0.62 + 0.56 * herbs())
      const y = streets.surface(x, z) + 0.05
      spray(
        leaves,
        herbs,
        [x, y + h * 0.19, z],
        h * (1.62 + herbs()),
        h * 1.58,
        herbs() < 0.71 ? 0 : 2,
        herbs() < 0.47 ? 0xefbd95 : 0xcaafcc,
      )
    }
  }
  return solids
}
