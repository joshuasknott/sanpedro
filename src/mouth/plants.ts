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

// Stagger the two margins of a curved blade. A narrow, lighter margin
// follows the roll all the way to the tip. Roots sit on the culm axis
// (or below the soil for rushes), including where the stem leans.
function ribbon(
  b: Batch,
  root: V,
  bearing: number,
  reach: number,
  rise: number,
  arch: number,
  width: number,
  roll: number,
  tone: number,
  pairs: number,
) {
  const c = Math.cos(bearing),
    s = Math.sin(bearing)
  b.vertex(root, tone, 0, 0, 0.28)
  let point = root,
    j = 0
  for (let i = 1; i <= 2 * pairs + 1; i++) {
    const tip = i === 2 * pairs + 1
    const side = i % 2 ? -1 : 1
    const t = tip ? 1 : (Math.ceil(i / 2) + side * 0.14) / (pairs + 1)
    const bend = 4 * t * (1 - t)
    const along = reach * t * (0.72 + 0.28 * t)
    const half = width * 0.5 * (1 - t) * (0.54 + 2.86 * t)
    const turn = roll * (t * 1.7 - 0.39)
    const across = reach * roll * t * t * (0.48 * t - 0.37) + side * half * Math.cos(turn)
    const y = rise * t + arch * bend + side * half * Math.sin(turn)
    const light = tip ? 1.08 : (side === 1 ? 1.18 : 0.73) * (0.58 + 0.58 * t)
    point = [root[0] + along * c - across * s, root[1] + y, root[2] + along * s + across * c]
    j = b.vertex(point, tone, 0, 0, light)
    if (i >= 2) {
      if (i % 2) b.triangle(j - 1, j - 2, j)
      else b.triangle(j - 2, j - 1, j)
    }
  }
  return { index: j, point }
}

export function reeds(streets: Streets, canes: Batch, blades: Batch) {
  const rng = random(1414591554)
  const greens = [0x75834e, 0x617147, 0x879759, 0x91a569]
  const straw = [0xb39767, 0xc2ac7e, 0x927347, 0xa28e55]
  // Clumps of Arundo at the pool, short and wind-combed at its southern
  // lip. A sheltered low pocket on the tip of the gravel spit is isolated.
  for (const [side, z0, length, offset, depth, height] of [
    [1, 2027, 15, 2.5, 2.2, 3.3],
    [1, 2044, 12, 1.9, 1.7, 2.7],
    [1, 2059, 21, 2.6, 2.35, 3.8],
    [1, 2084.5, 10.4, 1.06, 0.86, 2.5],
    [1, 2104, 5, 2.5, 1.5, 1.6],
    [1, 2114, 15, 2.7, 2.2, 2.25],
    [1, 2130, 4, 1.9, 1.6, 1.4],
    [-1, 2032, 18, 2.6, 2.1, 3],
    [-1, 2120, 10, 3.6, 1.7, 2.3],
    [-1, 2132, 9, 3.4, 2, 1.85],
    [-1, 2161, 6, 3.5, 1.1, 1.05],
  ]) {
    const clumps = Math.ceil(length * 0.78)
    for (let i = 0; i < clumps; i++) {
      const u = (i + rng()) / clumps
      const z = z0 + u * length,
        x = bank(z, side) + side * (offset + (rng() - 0.5) * depth)
      const vigour = rng()
      const h = height * (0.59 + 0.41 * Math.sin(Math.PI * u)) * (0.56 + 0.58 * vigour)
      const angle = rng() * TAU,
        count = 2 + Math.floor(3.2 * vigour)
      const green = greens[Math.floor(rng() * greens.length)]
      for (let j = 0; j < count; j++) {
        const a = angle + j * 2.4,
          radius = 0.09 + 0.25 * rng()
        const px = x + radius * Math.cos(a),
          pz = z + radius * Math.sin(a)
        const y = streets.surface(px, pz) - 0.08,
          tall = h * (0.79 + 0.32 * rng())
        const spread = 0.04 + 0.43 * radius
        const dx = (spread * Math.cos(a) - 0.061) * tall,
          dz = (spread * Math.sin(a) + 0.035) * tall
        const node = (t: number): V => [px + t * dx, y + t * tall, pz + t * dz]
        const girth = Math.min(0.016, 0.006 + tall * 0.0034)
        stem(canes, node(0), node(1), girth, girth * 0.32, rng() < 0.33 ? 0xa28e55 : 0x849056)
        // Alternate long, lax outer leaves and a tighter, still upright
        // terminal leaf. The lowest dry sheaths curl down the cane.
        const leaves = 5 + Math.floor(rng() * 3)
        const flower = tall > 1.13 && rng() < 0.37
        for (let k = 0; k < leaves; k++) {
          const t = 0.23 + (flower ? 0.72 : 0.77) * (k === leaves - 1 ? 1 : (k + 0.38 * rng()) / (leaves - 1))
          const dry = k === 0 || (k === 1 && rng() > vigour)
          const len = (0.39 + 0.31 * rng()) * Math.min(1, tall * 0.74)
          const width = (0.028 + 0.018 * rng()) * Math.min(1, tall)
          const reach = len * (dry ? 0.48 + 0.25 * rng() : 1.1 - 0.46 * t)
          const rise = len * (dry ? -0.38 - 0.24 * rng() : 1.05 * t - 0.58 + 0.22 * (rng() - 0.5))
          const curl = len * (dry ? 0.12 : 0.15 + 0.11 * rng())
          const tone = dry ? straw[Math.floor(rng() * 4)] : rng() < 0.65 ? green : greens[Math.floor(rng() * 4)]
          const b = k % 3 === 1 ? blades : canes
          ribbon(
            b,
            node(t),
            a + k * 2.94 + 0.45 * rng(),
            reach,
            rise,
            curl,
            width,
            2 * rng() - 1,
            tone,
            dry ? 2 : len > 0.55 ? 4 : 3,
          )
        }
        // Fine seed-bearing branches share their attachment to the stem.
        if (flower) {
          const size = Math.min(0.42, tall * (0.11 + 0.09 * rng()))
          const [tx, ty, tz] = node(1)
          const base = canes.vertex(node(0.98), 0x856f43)
          for (let k = 0; k < 4; k++) {
            const theta = a + k * 2.4
            const reach = size * (0.62 + 0.44 * rng())
            const ox = Math.cos(theta) * size,
              oz = Math.sin(theta) * size
            const id = canes.vertex([tx - reach * 0.09 + ox * 0.12, ty + reach * 0.43, tz + oz * 0.12], 0xad8b58)
            canes.vertex(
              [tx - reach * 0.09 + ox * 0.12 - oz * 0.067, ty + reach * 0.48, tz + oz * 0.12 + ox * 0.067],
              0xd1b784,
            )
            canes.vertex([tx - reach * 0.42 + ox * 0.21, ty + reach, tz + oz * 0.23], 0xe2ceb0)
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
        const reach = h * (dry ? 0.55 : 0.16 + 0.17 * rush())
        const px = x + 0.12 * c,
          pz = z + 0.12 * s
        const y = streets.surface(px, pz) - 0.043
        const top = h * (dry ? 0.15 + 0.4 * rush() : 0.74 + 0.51 * rush())
        const width = 0.011 + 0.013 * rush()
        const tint = dry ? straw[Math.floor(4 * rush())] : tone
        const b = j % 3 === 0 ? canes : blades
        const roll = 2 * rush() - 1
        const tip = ribbon(b, [px, y, pz], angle, reach, top, h * (dry ? 0.32 : 0.13), width, roll, tint, 2)
        if (!dry && top > 0.66 && rush() < 0.21) {
          const [tx, ty, tz] = tip.point
          const head = b.vertex([tx - 0.018, ty + 0.078, tz - 0.009], 0x91774e)
          b.vertex([tx + 0.003, ty + 0.061, tz + 0.013], 0xbba068)
          b.vertex([tx - 0.04, ty + 0.16, tz + 0.02], 0xd3be90)
          b.triangle(tip.index, head, head + 1)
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
        const dry = j < 2
        const width = 0.012 + 0.012 * fringe()
        const color = (dry ? straw : greens)[Math.floor(fringe() * 4)]
        const len = h * (dry ? 0.73 : 0.38) * (0.68 + 0.6 * fringe())
        const tip = h * (dry ? 0.22 : 0.63 + 0.44 * fringe())
        ribbon(blades, [x, y - 0.04, z], a, len, tip, h * (dry ? 0.37 : 0.17), width, 2 * fringe() - 1, color, 2)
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
