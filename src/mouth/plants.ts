import { mix, random, TAU } from '../math.ts'
import type { Batch, V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { bank } from './banks.ts'

// Triangular tapered culms and woody branches. The second ring is offset
// laterally so leaves attach to the actual leaning axis at every node.
function stem(b: Batch, a: V, end: V, r: number, tip: number, color: number, sides = 3) {
  for (let i = 0; i <= sides; i++) {
    const t = (i * TAU) / sides,
      x = Math.cos(t),
      z = Math.sin(t)
    const j = b.vertex([a[0] + r * x, a[1], a[2] + r * z], color, 0, 0, 0.42)
    b.vertex([end[0] + tip * x, end[1], end[2] + tip * z], color)
    if (i) {
      b.triangle(j - 2, j - 1, j)
      b.triangle(j, j - 1, j + 1)
    }
  }
}

export function reeds(streets: Streets, canes: Batch, blades: Batch) {
  const rng = random(1414591554)
  const greens = [0x93a051, 0x888e3b, 0x70823c, 0x95a457, 0xb6aa63, 0x9c9b4a]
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
      const h = height * (0.56 + 0.44 * Math.sin(Math.PI * u)) * (0.75 + 0.38 * rng())
      const angle = rng() * TAU
      for (let j = 0; j < 5; j++) {
        const a = angle + j * 2.4
        const px = x + 0.31 * Math.cos(a),
          pz = z + 0.31 * Math.sin(a)
        const y = streets.surface(px, pz) - 0.08,
          tall = h * (0.74 + 0.36 * rng())
        const dx = (0.117 * Math.cos(a) - 0.087) * tall,
          dz = (0.14 * Math.sin(a) + 0.046) * tall
        const node = (t: number): V => [px + t * dx, y + t * tall, pz + t * dz]
        stem(canes, node(0), node(1), 0.021, 0.011, rng() < 0.44 ? 0xa1974a : 0xb7a366)
        // Alternate sides, broad at the elbow and tapering to a drooping tip.
        for (let k = 0; k < 10; k++) {
          const t = 0.17 + 0.082 * k,
            origin = node(t),
            bearing = a + k * 2.82 + rng() * 0.51
          const c = Math.cos(bearing),
            s = Math.sin(bearing)
          const len = (0.35 + 0.35 * rng()) * Math.min(1, tall * 0.63),
            w = 0.054 * len
          const color = k < 3 ? 0xb09a5d : greens[Math.floor(rng() * greens.length)]
          const point = (r: number, up: number, side: number): V => [
            origin[0] + len * r * c - w * side * s,
            origin[1] + len * up,
            origin[2] + len * r * s + w * side * c,
          ]
          const batch = k % 3 === 0 ? blades : canes
          const id = batch.vertex(point(0, 0, -0.43), color, 0, 0, t * 0.45 + 0.31)
          batch.vertex(point(0, 0, 0.43), color, 0, 0, t * 0.45 + 0.31)
          batch.vertex(point(0.48, 0.17 + t * 0.27, 1), color, 0, 0, 1.11)
          batch.vertex(point(0.48, 0.13 + t * 0.27, -1), color)
          batch.vertex(point(0.87, t * 0.87 - 0.38, 0), color, 0, 0, 1.06)
          batch.triangle(id, id + 1, id + 2)
          batch.triangle(id, id + 2, id + 3)
          batch.triangle(id + 3, id + 2, id + 4)
        }
        if (rng() < 0.32) {
          const size = Math.min(0.059, tall * 0.026)
          stem(canes, node(0.94), node(1.065), 0.009, size, 0xb49869)
          stem(canes, node(1.065), node(1.17), size, 0.003, 0xe0c69b)
        }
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
  return solids
}
