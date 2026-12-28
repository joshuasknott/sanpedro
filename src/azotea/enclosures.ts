import {
  DataTexture,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshLambertMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'
import { clamp, distance, mix, random, type Point } from '../math.ts'
import type { Assets } from '../world/assets.ts'
import { Batch, type V } from '../world/batch.ts'
import { trimLocalBatch } from '../world/localBatch.ts'

// DGC lot 471. Obra derivada de PNOA MA, July 2025 (scne.es, CC BY 4.0).
// Follow the bends east of the chapel, then the inside of Calle 7C. The
// game road is wider than the photo here, so pull the wall into the gardens.
// First point meets the retained garden hedge. Distances in world metres.
const line: Point[] = [
  [-1395, 898.5],
  [-1396.59, 890.29],
  [-1395.54, 881.09],
  [-1392.51, 877.03],
  [-1379.08, 864.02],
  [-1369.64, 854.81],
  [-1365.35, 847.09],
  [-1359.68, 833.82],
  [-1356.83, 824.23],
  [-1353.07, 804.84],
  [-1350.28, 802.82],
  [-1290.51, 834.06],
  [-1274.77, 861.35],
  [-1269.27, 870.46],
].map(([x, z]) => ({ x, z }))
export const enclosureRuns = [line]

// Segment, metres from its start, clear driveway, recessed house entrance.
// Gate centres inferred from the paving, parked vehicles and hedge returns.
const drives = [
  [1, 4.78, 3.62, -1387.56, 894.06],
  [3, 3.48, 3.86, -1378.75, 888.93],
  [3, 12.33, 3.84, -1373.92, 880],
  [4, 3.4, 3.72, -1367.15, 874.37],
  [4, 10.17, 3.65, -1360.52, 867.7],
  [5, 6.1, 3.79, -1354.33, 860.29],
  [6, 10.3, 3.92, -1349.74, 851.51],
  [7, 6.22, 3.78, -1344.77, 842.76],
  [8, 5.8, 3.84, -1339.03, 836.63],
  [10, 21.34, 3.92, -1333.22, 833.27],
  [10, 33, 3.88, -1319.58, 837.12],
  [10, 49.24, 3.8, -1307.5, 841.53],
  [10, 63.4, 3.66, -1295, 845.88],
]

// Increasing u goes from the chapel to the east bend. Positive d faces out.
export const enclosureAccess = drives.map(([segment, along, width, x, z]) => {
  const a = line[segment],
    b = line[segment + 1],
    length = distance(a, b)
  const ux = (b.x - a.x) / length,
    uz = (b.z - a.z) / length
  return { x: a.x + ux * along, z: a.z + uz * along, ux, uz, width, door: { x, z } }
})

export function nearEnclosure(x: number, z: number, margin = 0) {
  if (x < -1401 - margin || x > -1265 + margin || z < 798 - margin || z > 903 + margin) return false
  function near(a: Point, b: Point, start: number, end = start) {
    const u = b.x - a.x,
      v = b.z - a.z
    const t = clamp(((x - a.x) * u + (z - a.z) * v) / (u * u + v * v))
    return (x - a.x - u * t) ** 2 + (z - a.z - v * t) ** 2 <= (margin + mix(start, end, t)) ** 2
  }
  for (let i = 1; i < line.length; i++) if (near(line[i - 1], line[i], 0.29)) return true
  for (const g of enclosureAccess) {
    const w = g.width / 2
    if (near(g, g.door, w, 0.76)) return true
    const dx = x - g.x,
      dz = z - g.z,
      d = dx * g.uz - dz * g.ux
    if (d >= 0 && d <= 2.8 + margin && Math.abs(dx * g.ux + dz * g.uz) <= w + margin) return true
  }
  return false
}

const cream = 0xf2deba,
  stone = 0xe3c69b,
  shade = 0xc1a27e,
  clay = 0xc97e4e
// One wrapping strip per finish. Keep the triangular openings in the
// shadow pass too, without making hundreds of individual diagonal bars.
// Texel rows 0..15 are reserved for plain paint and the lantern glass.
function material() {
  const pixels = new Uint8ClampedArray(256 * 256 * 4)
  const rand = random(471)
  const boards = Array.from({ length: 16 }, () => rand() * 33)
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4
      let light = 255,
        alpha = 255
      if (y >= 16 && y < 64) {
        const centre = 16 - Math.abs((x % 32) - 15.5)
        const r = (y - 23) * 0.5 - centre
        alpha = Math.abs(r) < 3.6 ? 255 : 0
        light = r > 2 ? 244 : r < -2 ? 164 : 215 + (x % 32 < 16 ? 20 : -10)
      } else if (y >= 64 && y < 144) {
        const u = x % 16,
          v = y - 64
        const joint = u === 0 || u === 15
        const rail = v < 9 || v > 70 || Math.abs(v - 49) < 3
        light = rail ? 209 : joint ? 94 : u === 1 ? 253 : 177 + boards[x >> 4] + rand() * 13
        if (v === 70 || v === 46 || v === 9) light = 106
        if (v === 71 || v === 52 || v === 10) light = 237
        if (x < 5 || x > 250) light = x === 4 || x === 251 ? 115 : 209
      } else if (y >= 144) {
        const v = y - 144,
          vein = Math.sin((x * Math.PI) / 32) + Math.sin(((x + v) * Math.PI) / 64)
        const stain = Math.max(0, 1 - v / (27 + vein * 6))
        const drip = Math.max(0, 1 - Math.abs((x % 32) - 16) / 2.5) * Math.max(0, (v - 79 - vein * 7) / 32)
        light = 247 + rand() * 13 - 6 + vein * 2 - 45 * stain ** 2 - 29 * drip
      }
      pixels[i] = pixels[i + 1] = pixels[i + 2] = light
      pixels[i + 3] = alpha
    }
  const map = new DataTexture(new Uint8Array(pixels.buffer), 256, 256)
  map.wrapS = RepeatWrapping
  map.colorSpace = SRGBColorSpace
  map.generateMipmaps = true
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.needsUpdate = true
  const mask = new Uint8Array(32 * 4)
  mask.fill(255, 4, 8)
  const glow = new DataTexture(mask, 1, 32)
  glow.needsUpdate = true
  return new MeshLambertMaterial({
    vertexColors: true,
    map,
    side: DoubleSide,
    alphaTest: 0.32,
    emissiveMap: glow,
    emissive: 0xffbd6b,
    emissiveIntensity: 0,
  })
}

class Masonry extends Batch {
  override quad(
    a: V,
    b: V,
    c: V,
    d: V,
    hex: number,
    across = 0,
    rows = 0,
    offset = 0,
    start = 4,
    foot = 1,
    top = 1,
  ) {
    super.quad(a, b, c, d, hex, across, rows / 256, offset, start / 256, foot, top)
  }
}

type Local = (u: number, h: number, d: number) => V

// Each tier shares its corners with the adjacent one. The sloped cap is
// truncated, leaving a small square table for a pierced terracotta lantern.
function pier(main: Masonry, near: Masonry, p: Local, u: number, gate: boolean, lamp = false) {
  const corners = (h: number, r: number) =>
    [p(u - r, h, r), p(u + r, h, r), p(u + r, h, -r), p(u - r, h, -r)] as const
  const w = gate ? 0.207 : 0.168
  const foot = corners(-0.2, w),
    shaft = corners(1.975, w)
  const lower = corners(1.975, w + 0.057),
    rim = corners(2.045, w + 0.057),
    top = corners(2.045 + (gate ? 0.256 : 0.142), 0.09)
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    main.quad(foot[i], foot[j], shaft[j], shaft[i], cream, w / 2, 100, 0.21, 150, 0.72)
    main.quad(lower[i], lower[j], rim[j], rim[i], stone)
    main.quad(rim[i], rim[j], top[j], top[i], cream)
  }
  main.quad(...top, stone)
  near.quad(...lower, shade)
  if (!lamp) return
  const base = corners(2.301, 0.082),
    cup = corners(2.48, 0.094),
    lid = corners(2.52, 0.113)
  const glass = corners(2.322, 0.087),
    high = corners(2.454, 0.096)
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    near.quad(base[i], base[j], cup[j], cup[i], clay)
    near.quad(cup[i], cup[j], lid[j], lid[i], 0xe6a274)
    // Open slit on the centre of each face.
    const mid = (a: V, b: V, t: number): V => [mix(a[0], b[0], t), a[1], mix(a[2], b[2], t)]
    near.quad(
      mid(glass[i], glass[j], 0.24),
      mid(glass[i], glass[j], 0.76),
      mid(high[i], high[j], 0.72),
      mid(high[i], high[j], 0.28),
      0x493025,
      0,
      0,
      0,
      12,
    )
  }
  near.quad(...lid, clay)
}

// Thin projecting limestone courses cast the long shadows below the
// openwork band. Ends are concealed inside piers, including on the bends.
function screen(main: Masonry, near: Masonry, p: Local, a: number, b: number) {
  const width = b - a
  for (const sign of [-1, 1]) {
    const d = sign * 0.115
    main.quad(
      p(a, -0.18, d),
      p(b, -0.18, d),
      p(b, 1.491, d),
      p(a, 1.491, d),
      cream,
      width / 4,
      100,
      a / 4,
      150,
      0.73,
    )
    for (const h of [1.492, 1.838]) {
      const z = sign * 0.144
      main.quad(p(a, h - 0.015, z), p(b, h - 0.015, z), p(b, h + 0.059, z), p(a, h + 0.059, z), stone)
      if (h === 1.492)
        near.quad(p(a, h - 0.025, d), p(b, h - 0.025, d), p(b, h - 0.015, z), p(a, h - 0.015, z), shade)
    }
  }
  for (const h of [1.551, 1.897]) main.quad(p(a, h, -0.144), p(b, h, -0.144), p(b, h, 0.144), p(a, h, 0.144), cream)
  const count = Math.max(1, Math.round(width / 0.36))
  const lattice = (m: Masonry, d: number, tint: number) =>
    m.quad(p(a, 1.545, d), p(b, 1.545, d), p(b, 1.83, d), p(a, 1.83, d), tint, count / 8, 32, 0, 23, 0.88, 0.78)
  lattice(main, 0.026, cream)
  lattice(near, -0.013, stone)
  near.quad(p(a, 1.823, -0.144), p(b, 1.823, -0.144), p(b, 1.823, 0.144), p(a, 1.823, 0.144), shade)
}

function entrance(main: Masonry, near: Masonry, p: Local, index: number, along: number) {
  const half = enclosureAccess[index].width / 2
  const a = along - half,
    b = along + half,
    h = 1.79 + 0.018 * (index % 3)
  const paint = [0x393932, 0x383b35, 0x414139, 0x363732][index % 4]
  const post = a - 0.207
  pier(main, near, p, post, true, index % 3 === 0)
  pier(main, near, p, b + 0.207, true)
  // Recessed pairs of vertical boarded leaves with one continuous head rail.
  main.quad(p(a, 0.055, -0.034), p(b, 0.055, -0.034), p(b, h, -0.034), p(a, h, -0.034), paint, 2, 68, 0, 70, 0.72)
  for (const y of [0.149, 0.055 + ((h - 0.055) * 43) / 68, h - 0.039]) {
    near.quad(p(a, y - 0.039, 0.005), p(b, y - 0.039, 0.005), p(b, y + 0.039, 0.005), p(a, y + 0.039, 0.005), paint)
    near.quad(
      p(a, y + 0.039, 0.005),
      p(b, y + 0.039, 0.005),
      p(b, y + 0.039, -0.035),
      p(a, y + 0.039, -0.035),
      0x535249,
    )
  }
  for (const u of [a + 0.041, along, b - 0.041]) {
    near.quad(
      p(u - 0.042, 0.05, 0.012),
      p(u + 0.042, 0.05, 0.012),
      p(u + 0.042, h, 0.012),
      p(u - 0.042, h, 0.012),
      paint,
    )
    for (const edge of [u - 0.042, u + 0.042])
      near.quad(p(edge, 0.05, 0.012), p(edge, 0.05, -0.035), p(edge, h, -0.035), p(edge, h, 0.012), 0x2f2c27)
  }
  // Utility hatch, entry phone with speaker grille, lens and push switch.
  const face = (u: number, h: number, w: number, high: number, d: number, tint: number) => {
    near.quad(p(u - w, h - high, d), p(u + w, h - high, d), p(u + w, h + high, d), p(u - w, h + high, d), tint)
  }
  near.quad(
    p(post - 0.128, 1.493, 0.205),
    p(post + 0.128, 1.493, 0.205),
    p(post + 0.128, 1.493, 0.215),
    p(post - 0.128, 1.493, 0.215),
    0x736954,
  )
  face(post, 1.307, 0.128, 0.186, 0.214, 0x4a4439)
  face(post, 1.31, 0.108, 0.157, 0.222, 0x908978)
  for (let j = 0; j < 4; j++) face(post, 1.366 - 0.019 * j, 0.068, 0.005, 0.227, 0x383631)
  face(post, 1.415, 0.033, 0.023, 0.228, 0x252624)
  face(post, 1.214, 0.053, 0.024, 0.228, 0xd7c490)
  if (index % 2 === 0) {
    const u = a - 0.94
    face(u, 0.68, 0.303, 0.338, 0.118, 0x625f56)
    face(u, 0.68, 0.282, 0.314, 0.124, 0xb2a791)
    face(u - 0.212, 0.71, 0.018, 0.03, 0.129, 0x5d554d)
    for (let i = 0; i < 3; i++) face(u, 0.469 + 0.032 * i, 0.145, 0.009, 0.129, 0x766e60)
  }
}

export function createEnclosures({ streets }: Assets) {
  const root = new Group()
  root.name = 'Guadalmina - jardines de las terrazas'
  root.visible = false
  const solids: { x: number; z: number; r: number }[] = []
  const main = new Masonry(),
    near = new Masonry()
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i],
      b = line[i + 1],
      length = distance(a, b)
    const ux = (b.x - a.x) / length,
      uz = (b.z - a.z) / length
    const p: Local = (u, h, d) => {
      const x = a.x + ux * u,
        z = a.z + uz * u
      return [x + uz * d, streets.surface(x, z) + h, z - ux * d]
    }
    const n = Math.ceil(length / 0.56)
    for (let j = 0; j < n; j++) {
      const [x, , z] = p((j * length) / n, 0, 0)
      solids.push({ x, z, r: 0.294 })
    }
    // Leave the original short hedge post in place at the chapel end.
    const startPier = i === 0 ? 0.367 : 0
    pier(main, near, p, startPier, false)
    if (i === line.length - 2) {
      pier(main, near, p, length, false)
      solids.push({ ...b, r: 0.294 })
    }
    let start = startPier
    function span(end: number) {
      const count = Math.ceil((end - start) / 6.6)
      const step = (end - start) / count
      for (let j = 0; j < count; j++) {
        const u = start + j * step
        if (j > 0) pier(main, near, p, u, false)
        screen(main, near, p, u, u + step)
      }
    }
    for (const [k, [segment, along, width]] of drives.entries()) {
      if (segment !== i) continue
      span(along - width / 2 - 0.207)
      entrance(main, near, p, k, along)
      start = along + width / 2 + 0.207
    }
    span(length)
  }
  const finish = material()
  const walls = main.addTo(root, finish, true)!,
    details = near.addTo(root, finish)!
  walls.renderOrder = -4
  trimLocalBatch(walls, { compact: true })
  trimLocalBatch(details, { compact: true })
  function update(x: number, z: number, _time: number, range: number, evening = false, detail = 105) {
    const d2 = (x + 1333) ** 2 + (z - 850) ** 2
    root.visible = d2 < (range + 82) ** 2
    details.visible = d2 < (detail + 82) ** 2
    finish.emissiveIntensity = evening ? 1.55 : 0
  }
  return { root, solids, update }
}
