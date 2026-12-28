import * as THREE from 'three'
import { centroid, distance, inside, mix } from '../math.ts'
import type { Point } from '../math.ts'
import type { Streets } from '../world/town.ts'
import type { Batch, V } from '../world/batch.ts'
import corner from '../recent/triangulo.json' with { type: 'json' }
import { aerialWidths } from './aerial-pools.ts'
import { basins } from './basins.ts'
import { courtSpace } from './courts.ts'
import { finish, Work } from './finishes.ts'
import type { Solid } from './layout.ts'

interface Corner extends Point {
  nx: number
  nz: number
}
export interface Pool extends Point {
  ring: Corner[]
  width: number
  long: number
  tone: number
  level?: number
  waterline?: number
}

function rim(a: Corner, d: number, y: number): V {
  return [a.x + a.nx * d, y, a.z + a.nz * d]
}

// Town owns the waterlines used by navigation, planting and the map. Only
// the estate layer needs the checked widths and older OSM clipping overrides.
const space = new Map<string, number[]>()
// The narrow coping must not extend into the covered terrace or the planted strip.
const [cornerX, cornerZ] = corner.pool
space.set(cornerX + ',' + cornerZ, [cornerX, cornerZ, 0.55])
for (const survey of [courtSpace, basins, aerialWidths]) {
  for (const row of survey) space.set(row[0] + ',' + row[1], row)
}

// Match the shallow garden rill and the depth contrast of the two
// adjoining basins to the July 2025 PNOA image. Key by the original DGC
// vertex, before winding correction or the mitres of the stone surround.
const measuredWater = new Map([
  ['-1443.06,963.86', 0x70c1c9],
  ['-1415.72,1131.09', 0x799783],
  ['-1417.26,1234', 0x468c98],
  ['-1287.63,808.09', 0x409ab8],
  ['-1289.79,809.27', 0x89bdcf],
])

// In the two round basins the survey records chords. Retain every
// measured vertex, including the flat join between the pools. Insert
// points on the fitted arcs, keeping deviations below the survey chord.
function curvedEdge(shape: number[], cx: number, cz: number) {
  const outline: number[] = []
  for (let i = 0; i < shape.length; i += 2) {
    const j = (i + 2) % shape.length
    const x = shape[i] - cx,
      z = shape[i + 1] - cz,
      dx = shape[j] - cx,
      dz = shape[j + 1] - cz
    outline.push(shape[i], shape[i + 1])
    const a = Math.hypot(x, z),
      b = Math.hypot(dx, dz)
    if (Math.abs(b - a) > 0.08) continue
    const count = Math.ceil(Math.hypot(x - dx, z - dz) / 0.54)
    for (let k = 1; k < count; k++) {
      const t = k / count,
        u = mix(x, dx, t),
        v = mix(z, dz, t)
      const scale = mix(a, b, t) / Math.hypot(u, v)
      outline.push(cx + u * scale, cz + v * scale)
    }
  }
  return outline
}

// Ground cover and the renderer share the same clipped waterlines.
const poolPlans = new WeakMap<Streets, Pool[]>()
function plans(streets: Streets) {
  const cached = poolPlans.get(streets)
  if (cached) return cached
  const result: Pool[] = []
  for (const shape of streets.data.pools) {
    const key = shape[0] + ',' + shape[1]
    const row = space.get(key)
    if (!row) continue
    const width = row[2]
    let poly = row.length > 3 ? row.slice(3) : shape
    if (key === '-1287.63,808.09') poly = curvedEdge(poly, -1289.449, 802.083)
    if (key === '-1289.79,809.27') poly = curvedEdge(poly, -1287.054, 811.367)
    const pts: Point[] = []
    let area = 0
    for (let i = 0; i < poly.length; i += 2) {
      const j = (i + 2) % poly.length
      area += poly[i] * poly[j + 1] - poly[j] * poly[i + 1]
      pts.push({ x: poly[i], z: poly[i + 1] })
    }
    if (area < 0) pts.reverse()
    const ring: Corner[] = []
    let longest = 0,
      long = 0
    for (let i = 0; i < pts.length; i++) {
      const a = pts[(i + pts.length - 1) % pts.length],
        b = pts[i],
        c = pts[(i + 1) % pts.length]
      const ab = distance(a, b),
        bc = distance(b, c)
      const ax = (b.z - a.z) / ab,
        az = (a.x - b.x) / ab
      const bx = (c.z - b.z) / bc,
        bz = (b.x - c.x) / bc
      const d = Math.max(0.65, 1 + ax * bx + az * bz)
      ring.push({ ...b, nx: (ax + bx) / d, nz: (az + bz) / d })
      if (bc > longest) {
        longest = bc
        long = i
      }
    }

    const center = centroid(poly)
    result.push({
      ...center,
      ring,
      width,
      long,
      waterline: measuredWater.get(key),
      tone: Math.abs(Math.round(center.x * 117 + center.z * 13)),
    })
  }
  poolPlans.set(streets, result)
  return result
}

export function poolTerraces(streets: Streets) {
  return plans(streets).map(({ ring, width }) =>
    ring.flatMap(({ x, z, nx, nz }) => [x + nx * width, z + nz * width]),
  )
}

export function pools(streets: Streets, solids: Solid[]) {
  const result = plans(streets)
  for (const { ring, width } of result) {
    // Put the discs inside the retaining skirt. SurfaceIndex has no water holes.
    const pad = Math.min(width, 0.72),
      d = width - pad
    for (let i = 0; i < ring.length; i++) {
      const a = rim(ring[i], d, 0),
        b = rim(ring[(i + 1) % ring.length], d, 0)
      const n = Math.ceil(Math.hypot(a[0] - b[0], a[2] - b[2]) / (pad * 1.72))
      for (let j = 0; j < n; j++) {
        solids.push({ x: mix(a[0], b[0], j / n), z: mix(a[2], b[2], j / n), r: pad })
      }
    }
  }
  return result
}

export function waterMaterial(map: THREE.Texture) {
  // A seamless interference pattern and a separate normal field drift in
  // different directions. The specular highlight follows the game's sun.
  const n = 96,
    ripple = new Uint8Array(n * n * 4)
  for (let z = 0; z < n; z++)
    for (let x = 0; x < n; x++) {
      const u = (2 * Math.PI * x) / n,
        v = (2 * Math.PI * z) / n
      const a = Math.sin(u * 4 + 2 * Math.cos(v * 5) + v)
      const b = Math.sin(v * 6 + 1.9 * Math.cos(u * 3 + v))
      const c = Math.sin(u * 8 - v * 5 + a + b)
      const k = 4 * (z * n + x)
      ripple.set([128 + 48 * a + 24 * c, 128 + 46 * b - 21 * c, 239, 255], k)
    }
  const normalMap = new THREE.DataTexture(ripple, n, n)
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping
  normalMap.generateMipmaps = true
  normalMap.minFilter = THREE.LinearMipmapLinearFilter
  normalMap.magFilter = THREE.LinearFilter
  normalMap.needsUpdate = true
  normalMap.repeat.set(1.3, 1.6)
  return new THREE.MeshPhongMaterial({
    name: 'Guadalmina · agua',
    vertexColors: true,
    map,
    normalMap,
    normalScale: new THREE.Vector2(0.089, 0.076),
    specular: 0x88c9cf,
    shininess: 84,
  })
}

// Survey slopes sometimes cross a court. Keep the water horizontal, sample the
// interior as well as the coping and close the downhill side with a stone skirt.
function level(streets: Streets, pool: Pool) {
  if (pool.level !== undefined) return pool.level
  let top = -Infinity
  const points = pool.ring.map((c) => rim(c, pool.width, 0))
  const outline = points.flatMap((v) => [v[0], v[2]])
  const xs = points.map((v) => v[0]),
    zs = points.map((v) => v[2])
  const floor = (x: number, z: number) => {
    top = Math.max(top, streets.index ? streets.surface(x, z) : streets.height(x, z) + 0.135)
  }
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length]
    const n = Math.ceil(Math.hypot(a[0] - b[0], a[2] - b[2]) / 2.4)
    for (let j = 0; j < n; j++) floor(mix(a[0], b[0], j / n), mix(a[2], b[2], j / n))
  }
  const xMax = Math.max(...xs),
    zMax = Math.max(...zs)
  for (let x = Math.min(...xs) + 1.5; x < xMax; x += 3) {
    for (let z = Math.min(...zs) + 1.5; z < zMax; z += 3) if (inside(x, z, outline)) floor(x, z)
  }
  return (pool.level = top + (pool.waterline ? 0.125 : 0.19))
}

export function waterHeight(streets: Streets, pool: Pool) {
  return level(streets, pool) - (pool.waterline ? 0.065 : 0.097)
}

export function court(streets: Streets, pool: Pool, m: Work, water: Batch) {
  const { ring, width, tone } = pool
  const y = level(streets, pool),
    coping = Math.min(width, 0.34)
  const shade = pool.waterline ?? [0x5ec8cb, 0x59c3c8, 0x6fcdd2, 0x60c6bc, 0x60bfd0][tone % 5]
  const stone = [0xeadbbf, 0xd0b798, 0xece4d6, 0xd4c7b5][tone % 4]
  const surface = waterHeight(streets, pool)
  const vertices = ring.map((a) => water.vertex([a.x, surface, a.z], shade, a.x / 3.7, a.z / 3.7))
  const shape = ring.map((a) => new THREE.Vector2(a.x, a.z))
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(shape, [])) {
    water.triangle(vertices[c], vertices[b], vertices[a])
  }
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length],
      w = distance(a, b)
    const A = (d: number, h = 0) => rim(a, d, y + h)
    const B = (d: number, h = 0) => rim(b, d, y + h)
    m.face(B(0, -0.126), A(0, -0.126), A(0), B(0), pool.waterline ?? 0x4799a7, finish.pavers, w / 0.88)
    m.face(A(0), B(0), B(coping), A(coping), 0xfff2d6, finish.pavers, w / 4.8)
    if (width > coping) {
      m.face(A(coping), B(coping), B(width, -0.018), A(width, -0.018), stone, finish.pavers, w / 3.75)
    }
    const q = A(width),
      r = B(width)
    const foot =
      Math.min(
        streets.height(q[0], q[2]),
        streets.height(r[0], r[2]),
        streets.height((q[0] + r[0]) / 2, (q[2] + r[2]) / 2),
      ) - 0.42
    if (pool.waterline) {
      // Keep the same scale of dressed stone as the plinth descends.
      // The overhanging lip and its drip recess cast a narrow shade band.
      const top = width > coping ? -0.018 : 0
      const run = w / 3.6
      m.course(
        B(width, foot - y),
        A(width, foot - y),
        A(width, top - 0.047),
        B(width, top - 0.047),
        stone,
        finish.stone,
        run,
        i * 0.33,
        6,
        Math.min(116, (y + top - foot) * 53),
        0.61,
      )
      m.quad(
        A(width, top - 0.047),
        B(width, top - 0.047),
        B(width + 0.023, top - 0.038),
        A(width + 0.023, top - 0.038),
        0x806e5a,
      )
      m.quad(
        A(width + 0.023, top - 0.038),
        B(width + 0.023, top - 0.038),
        B(width + 0.023, top),
        A(width + 0.023, top),
        0xddcfb7,
      )
      m.quad(A(width, top), B(width, top), B(width + 0.023, top), A(width + 0.023, top), stone)
      continue
    }
    m.face(
      B(width, foot - y),
      A(width, foot - y),
      A(width, width > coping ? -0.018 : 0),
      B(width, width > coping ? -0.018 : 0),
      stone,
      finish.stone,
      w / 3.6,
      0,
      0.57,
      0.91,
    )
  }
  return vertices[0]
}

export function poolDetails(streets: Streets, pool: Pool, m: Work) {
  const { ring, width, long, tone } = pool
  const a = ring[long],
    b = ring[(long + 1) % ring.length]
  const len = distance(a, b)
  if (width < 0.39 || len < 3.8) return
  const dx = (b.x - a.x) / len,
    dz = (b.z - a.z) / len,
    y = level(streets, pool)
  const at = (u: number, h: number, d: number): V => [a.x + dx * u + dz * d, y + h, a.z + dz * u - dx * d]
  const outer = ring.flatMap((c) => [c.x + c.nx * width, c.z + c.nz * width])
  const inner = ring.flatMap((c) => [c.x, c.z])
  function clear(u: number, d: number) {
    const [x, , z] = at(u, 0, d)
    return inside(x, z, outer) && !inside(x, z, inner)
  }
  const steel = 0xb3bfc0
  // Two continuous bent handrails, each with a dark mounting foot.
  const u = Math.min(1.6, len / 3)
  if (clear(u - 0.3, 0.27) && clear(u + 0.3, 0.27)) {
    for (const offset of [-0.265, 0.265]) {
      const x = u + offset
      const base = at(x, 0, 0.22)
      m.cylinder(base[0], y - 0.012, base[2], 0.071, 0.068, 0.038, 6, 0x777d7b)
      const hoop = [
        [0.22, 0],
        [0.22, 0.32],
        [0.155, 0.456],
        [0.012, 0.512],
        [-0.137, 0.455],
        [-0.208, 0.32],
        [-0.208, -0.102],
      ]
      // Sweep a tube along the bend, sharing vertices across the sections
      // to keep the highlights continuous at eye level.
      let previous: number[] = []
      for (let i = 0; i < hoop.length; i++) {
        const [d, h] = hoop[i]
        const [v, s] = hoop[Math.max(0, i - 1)],
          [w, t] = hoop[Math.min(hoop.length - 1, i + 1)]
        const inv = 0.024 / Math.hypot(w - v, t - s)
        const next: number[] = []
        for (let j = 0; j < 6; j++) {
          const angle = (j * Math.PI) / 3,
            r = Math.sin(angle) * inv
          next.push(m.vertex(at(x + Math.cos(angle) * 0.024, h + (w - v) * r, d + (s - t) * r), steel, 0, 0.02))
        }
        for (let j = 0; j < previous.length; j++) {
          const k = (j + 1) % previous.length
          m.triangle(previous[j], next[j], next[k])
          m.triangle(previous[j], next[k], previous[k])
        }
        previous = next
      }
    }
  }
  if (len < 6 || width < 1.5 || tone % 4 === 0) return
  // Low teak frames, linen seat and a raised back on the wider sun decks.
  for (const u of [len - 1.69, len - 4.01]) {
    if (u < 2.9 || ![-1, 0, 1].every((i) => clear(u + i, 0.47) && clear(u + i, 1.26))) continue
    const p = at(u, 0.24, 0.87)
    const linen = tone % 3 ? 0xf7eed9 : 0xd4e0df
    m.box(p[0], p[1], p[2], 1.94, 0.07, 0.696, 0x94674b, dx, dz)
    for (const f of [-0.76, 0.76]) {
      const q = at(u + f, 0.092, 0.87)
      m.box(q[0], q[1], q[2], 0.085, 0.23, 0.565, 0x845d46, dx, dz)
    }
    const seat = at(u - 0.295, 0.307, 0.87)
    m.box(seat[0], seat[1], seat[2], 1.278, 0.083, 0.655, linen, dx, dz)
    const back = (d: number) => [
      at(u + 0.344, 0.346, d),
      at(u + 0.891, 0.674, d),
      at(u + 0.925, 0.612, d),
      at(u + 0.378, 0.284, d),
    ]
    const l = back(0.54),
      r = back(1.2)
    m.quad(l[0], l[1], l[2], l[3], linen)
    m.quad(r[3], r[2], r[1], r[0], linen)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      m.quad(l[i], l[j], r[j], r[i], i === 2 ? 0x94674b : linen)
    }
    const support = at(u + 0.752, 0.398, 0.87)
    m.box(support[0], support[1], support[2], 0.042, 0.27, 0.52, 0x916443, dx, dz)
  }
}
