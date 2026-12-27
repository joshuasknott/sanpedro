import * as THREE from 'three'
import { bar, frame, tri, type Frame, type P, type Site } from '../heritage/site.ts'
import { clamp, mix, random, TAU } from '../math.ts'
import type { Batch, V } from '../world/batch.ts'
import { deck, island, mainPool, pockets, smallPool } from './basins.ts'
import { emitContact } from './shade.ts'

// One repeating sheet, 24 courses of 12 cm boards. Stagger the butt joints,
// split the grain around knots and leave slight bleaching at the bevels.
export function teakMaterial() {
  const width = 1024,
    height = 480,
    pixels = new Uint8ClampedArray(width * height * 4)
  const roll = random(40219)
  const fibre = Float32Array.from({ length: 256 }, () => roll() - 0.5)
  for (let row = 0; row < 24; row++) {
    const offset = Math.floor(roll() * width),
      joint = 370 + Math.floor(roll() * 235)
    const tone = [roll() * 27 - 13, roll() * 27 - 13]
    const knotX = 40 + roll() * 270,
      knotY = 6 + roll() * 8
    const faded = roll() * 14
    for (let i = 0; i < width; i++) {
      const x = (i + offset) % width,
        cut = x < joint ? 0 : 1
      const end = Math.min(x, Math.abs(x - joint), width - x)
      const dx = (x - knotX) * 0.109
      const bend = 1.4 * Math.sin(((x * TAU) / width) * 4 + row) + 1.9 * Math.cos((x * TAU) / width + row)
      for (let j = 0; j < 20; j++) {
        const dy = j - knotY,
          r2 = dx * dx + dy * dy
        const n = Math.floor(2 * (j + bend + (dy * 23) / (r2 + 6))) + row * 17
        const grain = 11 * fibre[n & 255] + 6 * fibre[(n * 3 + (x >> 6)) & 255]
        const edge = j === 0 || end === 0 ? -64 : j === 1 || end === 1 ? 21 : 0
        const nail = (end === 5 || end === 6) && (j === 4 || j === 15) ? -55 : 0
        const wet = clamp(1 - Math.abs(i - 597 - row * 5) / 130 - Math.abs(row - 8) / 4)
        const shade = tone[cut] + grain + edge + nail + roll() * 15 - 7 - 53 / (1 + r2) - wet * 15
        const k = 4 * ((row * 20 + j) * width + i)
        pixels[k] = 147 + shade + faded * 0.4
        pixels[k + 1] = 89 + shade * 0.8 + faded
        pixels[k + 2] = 60 + shade * 0.63 + faded
        pixels[k + 3] = 255
      }
    }
  }
  const map = new THREE.DataTexture(new Uint8Array(pixels.buffer), width, height)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.anisotropy = 4
  map.generateMipmaps = true
  map.needsUpdate = true
  return new THREE.MeshPhongMaterial({
    map,
    bumpMap: map,
    bumpScale: 0.006,
    vertexColors: true,
    side: THREE.DoubleSide,
    specular: 0x28201a,
    shininess: 24,
  })
}

function pairs(flat: number[]): P[] {
  const points: P[] = []
  for (let i = 0; i < flat.length; i += 2) points.push([flat[i], flat[i + 1]])
  return points
}
function circle({ x, z, r }: typeof island, count = 40): P[] {
  return Array.from({ length: count }, (_, i) => [
    x + r * Math.cos((TAU * i) / count),
    z + r * Math.sin((TAU * i) / count),
  ])
}
function fill(batch: Batch, ring: P[], holes: P[][], vertex: (x: number, z: number) => number) {
  const points = (a: P[]) => a.map(([x, z]) => new THREE.Vector2(x, z))
  const faces = THREE.ShapeUtils.triangulateShape(points(ring), holes.map(points))
  const indices = [ring, ...holes].flatMap((row) => row.map(([x, z]) => vertex(x, z)))
  for (const [a, b, c] of faces) batch.triangle(indices[c], indices[b], indices[a])
}

// Both pool rings run clockwise in local X/Z. The right normal points
// into the basin. Shared mitres keep even the tight lobes watertight.
function edgeFrame(path: P[], i: number) {
  const [x, z] = path[i]
  const [a, b] = path[(i + path.length - 1) % path.length]
  const [c, d] = path[(i + 1) % path.length]
  const before = Math.hypot(x - a, z - b),
    after = Math.hypot(c - x, d - z)
  const ux = (x - a) / before,
    uz = (z - b) / before,
    vx = (c - x) / after,
    vz = (d - z) / after
  const scale = 1 + ux * vx + uz * vz
  return (depth: number, h: number): V => [x + (depth * (uz + vz)) / scale, h, z - (depth * (ux + vx)) / scale]
}

function boards(site: Site, y: number, holes: P[][]) {
  const outline = pairs(deck)
  const timber = site.stone
  fill(timber, outline, holes, (x, z) => timber.vertex([x, y, z], 0xffffff, x / 6.14, z / 2.88))
  for (let i = 0; i < outline.length; i++) {
    const [x, z] = outline[i],
      [a, b] = outline[(i + 1) % outline.length]
    const foot = Math.min(y - 0.25, site.ground(x, z) - 0.18, site.ground(a, b) - 0.18)
    const length = Math.hypot(a - x, b - z)
    site.main.quad([x, foot, z], [a, foot, b], [a, y - 0.135, b], [x, y - 0.135, z], 0x937667, 1, 1, 0, 0, 0.52, 1)
    timber.quad([x, y - 0.135, z], [a, y - 0.135, b], [a, y, b], [x, y, z], 0xd4b79e, length / 6.14, 0.04, 0, 0.003)
  }
}

function gravel(site: Site, ring: P[], y: number, p: { x: number; z: number; r: number }, soil = false) {
  const rand = random(402)
  fill(site.main, ring, [], (x, z) => site.main.vertex([x, y - 0.035, z], soil ? 0x704834 : 0xe5dfcf))
  for (let i = 0; i < ring.length; i++) {
    const [x, z] = ring[i],
      [a, b] = ring[(i + 1) % ring.length]
    site.main.quad([x, y - 0.05, z], [a, y - 0.05, b], [a, y, b], [x, y, z], 0x624430)
  }
  if (soil) return
  for (let i = 0; i < 55; i++) {
    const t = TAU * rand(),
      d = (p.r - 0.05) * Math.sqrt(rand())
    const x = p.x + Math.sin(t) * d,
      z = p.z + Math.cos(t) * d,
      w = 0.017 + 0.023 * rand()
    const a: V = [x - w, y - 0.034, z],
      b: V = [x + w, y - 0.034, z - w],
      c: V = [x, y - 0.012, z]
    tri(site.fine, a, b, c, 0xfff6e4)
    tri(site.fine, c, b, [x, y - 0.034, z + w], 0xcac2ab)
  }
}

function palmIsland(site: Site, y: number, outer: P[]) {
  const bed = { ...island, r: 0.76 }
  const inner = circle(bed)
  for (let i = 0; i < outer.length; i++) {
    const j = (i + 1) % outer.length
    const p = (a: P, h: number): V => [a[0], y + h, a[1]]
    site.main.quad(p(outer[i], -0.14), p(outer[j], -0.14), p(outer[j], -0.035), p(outer[i], -0.035), 0x36b8ad)
    site.main.quad(p(outer[i], -0.035), p(outer[j], -0.035), p(outer[j], 0), p(outer[i], 0), 0x8f5232)
    site.stone.quad(
      p(outer[i], 0),
      p(inner[i], 0),
      p(inner[j], 0),
      p(outer[j], 0),
      i % 3 ? 0xfff8ee : 0xe0d7cd,
      0.06,
      1 / 24,
      i / 5,
      i / 24,
    )
  }
  gravel(site, inner, y, bed)
}

function poolEdge(site: Site, y: number, ring: P[]) {
  const corners = ring.map((_, i) => edgeFrame(ring, i))
  for (let i = 0; i < ring.length; i++) {
    const j = (i + 1) % ring.length
    const a = corners[i],
      b = corners[j]
    const strip = (d: number, h: number, e: number, k: number, color: number) => {
      site.main.quad(a(d, y + h), b(d, y + h), b(e, y + k), a(e, y + k), color)
    }
    strip(-0.058, 0.006, 0, 0.006, 0xb37448)
    strip(0, 0.006, 0, -0.027, 0x78482e)
    strip(0, -0.027, 0, -0.14, 0x25988f)
    // Reserve inside the waterline, leaving the narrow walk along the wing.
    const [x, , z] = a(0.16, y),
      [u, , v] = b(0.16, y)
    const n = Math.ceil(Math.hypot(u - x, v - z) / 0.34)
    for (let k = 0; k < n; k++) site.solid(mix(x, u, k / n), mix(z, v, k / n), 0.2)
  }
}

// Water is opaque in this renderer. Partition its surface along each
// submerged riser so caustics continue across shelf, nosing and deep end.
function swimming(site: Site, y: number, water: Batch, main: P[], small: P[], isle: P[]) {
  poolEdge(site, y, main)
  poolEdge(site, y, small)
  const at = (x: number, z: number, color: number) => water.vertex([x, y - 0.092, z], color, x / 3.7, z / 3.7)
  const tread = (a: P, b: P, c: P, d: P, color: number) => {
    const indices = [a, b, c, d].map(([x, z]) => at(x, z, color))
    water.triangle(indices[0], indices[1], indices[2])
    water.triangle(indices[0], indices[2], indices[3])
  }
  const shelf = main.filter(([x, z]) => x <= -15.64 && x >= -20.95 && z < 18)
  const course = (depth: number): P[] => shelf.map(([x, z]) => [x + depth * 0.42, z + depth * 0.87])
  let last = shelf
  for (const [depth, color] of [
    [0.34, 0xbbede0],
    [0.41, 0x489f9d],
    [0.65, 0x80dfce],
    [0.72, 0x329f9e],
  ]) {
    const next = course(depth)
    for (let i = 1; i < shelf.length; i++) tread(last[i - 1], last[i], next[i], next[i - 1], color)
    last = next
  }
  const first = main.indexOf(shelf[0]),
    end = main.indexOf(shelf[shelf.length - 1])
  const basin = [...main.slice(0, first + 1), ...last, ...main.slice(end)]
  // Only the open basin is white. Let the shader place the shelf across the
  // entire floor, independently of the triangulation of the scalloped edge.
  fill(water, basin, [isle], (x, z) => at(x, z, 0xffffff))
  const [left, top] = small[0],
    [right, bottom] = small[2]
  let start = left
  for (const [x, color] of [
    [left + 0.39, 0xb8ede3],
    [left + 0.46, 0x4fa8a7],
    [right - 1.12, 0x2fc2ce],
    [right - 1.06, 0x338f99],
    [right - 0.78, 0x76d4ce],
    [right - 0.71, 0x409e9f],
    [right - 0.43, 0x93e8da],
    [right - 0.37, 0x5bb6b2],
    [right, 0xc1f2e3],
  ]) {
    tread([start, top], [start, bottom], [x, bottom], [x, top], color)
    start = x
  }
}

const ivory = 0xfff9eb,
  linen = 0xdedacf,
  jade = 0x1399ac,
  bronze = 0x625143

// Furniture uses one frame for the joinery and its collision footprint.
// The local +Z direction faces out of a seat or towards a lounger foot.
function setting(site: Site, x: number, y: number, z: number, angle: number) {
  const at = frame(x, z, angle)
  const point = (u: number, h: number, d: number) => at(u, y + h, d)
  function box(
    batch: Batch,
    u: number,
    h: number,
    d: number,
    w: number,
    height: number,
    depth: number,
    color: number,
  ) {
    const [x, v, z] = point(u, h, d)
    batch.box(x, v, z, w, height, depth, color, Math.cos(angle), Math.sin(angle), true)
  }
  function leg(u: number, d: number, w: number, h: number, depth: number) {
    // Both ends disappear into the floor and frame. Spend those faces on
    // the upholstery instead and shade the post where it meets the boards.
    const edge = (i: number, k: number) =>
      point(u + (i === 1 || i === 2 ? w : -w) / 2, k, d + (i < 2 ? depth : -depth) / 2)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      site.main.quad(edge(i, 0), edge(j, 0), edge(j, h), edge(i, h), ivory, 1, 1, 0, 0, 0.56, 0.93)
    }
    emitContact(site, (a, k, b) => point(u + a, k, d + b), w + 0.16, depth + 0.16, 0.34)
  }
  function rail(u: number, h: number, d: number, v: number, k: number, e: number, w: number, color: number) {
    bar(site.fine, point(u, h, d), point(v, k, e), w, color)
  }
  // A turned edge catches the light across the foot of the pad. The
  // folded towels use the same section on a smaller scale.
  function roll(
    batch: Batch,
    u: number,
    h: number,
    z: number,
    w: number,
    height: number,
    depth: number,
    color: number,
    bottom = true,
  ) {
    const front = z + depth,
      top = h + height,
      r = height * 0.39
    const side = (x: number) => [
      point(x, h, z),
      point(x, h, front - r * 0.24),
      point(x, top - r, front),
      point(x, top, front - r),
      point(x, top, z),
    ]
    const a = side(u - w / 2),
      b = side(u + w / 2)
    const shade = [0.55, 0.6, 0.87, 1, 0.91]
    for (let i = bottom ? 0 : 1; i < 5; i++) {
      const j = (i + 1) % 5
      batch.quad(a[i], b[i], b[j], a[j], color, 1, 1, 0, 0, shade[i], shade[j])
    }
    for (const end of [a, b]) {
      const v = end.map((p, i) => batch.vertex(p, color, 0, 0, shade[i]))
      if (end === b) v.reverse()
      for (let j = 1; j < 4; j++) batch.triangle(v[0], v[j], v[j + 1])
    }
  }
  function panel(w: number, h: number, d: number, k: number, e: number, color: number) {
    site.main.quad(point(-w, h, d), point(-w, k, e), point(w, k, e), point(w, h, d), color)
  }
  function block(d: number, e: number, r: number) {
    const [a, , b] = point(0, 0, d),
      [c, , f] = point(0, 0, e)
    site.barrier([a, b], [c, f], r)
  }
  function tabletop(h: number, width: number, depth: number) {
    const u = width / 2,
      d = depth / 2
    site.stone.quad(
      point(-u, h, d),
      point(u, h, d),
      point(u, h, -d),
      point(-u, h, -d),
      0xfff0de,
      width / 6.14,
      depth / 2.88,
    )
  }
  return { point, box, rail, panel, block, tabletop, leg, roll }
}

function lounger(site: Site, x: number, y: number, z: number, angle: number, cloth: boolean, shadeDepth = 2.65) {
  const { box, rail, panel, block, point, leg, roll } = setting(site, x, y, z, angle)
  emitContact(site, point, 1.28, shadeDepth, 0.39)
  const tip = cloth ? 0.63 : 0.75
  for (const u of [-0.353, 0.353]) {
    box(site.main, u, 0.25, 0, 0.043, 0.065, 1.98, ivory)
    rail(u, 0.265, -0.21, u, tip, -0.92, 0.04, ivory)
    rail(u, 0.26, -0.8, u, tip - 0.1, -0.7, 0.028, bronze)
    for (const d of [-0.81, 0.81]) leg(u, d, 0.048, 0.23, 0.055)
  }
  roll(site.main, 0, 0.268, -0.21, 0.674, 0.084, 1.18, linen)
  panel(0.34, 0.35, -0.21, tip + 0.02, -0.92, linen)
  for (const d of [-0.88, 0.81]) rail(-0.35, 0.24, d, 0.35, 0.24, d, 0.045, ivory)
  // Stitched cushion divisions and the folded turquoise linen.
  for (let i = 1; i <= 5; i++) {
    const t = i / 6
    const h = mix(0.35, tip + 0.02, t),
      d = mix(-0.21, -0.92, t)
    site.fine.quad(
      point(-0.33, h + 0.009, d),
      point(0.33, h + 0.009, d),
      point(0.33, h + 0.009, d - 0.011),
      point(-0.33, h + 0.009, d - 0.011),
      0xb5afa0,
    )
  }
  if (cloth) {
    const u = 0.053 * Math.cos(x * 3)
    roll(site.fine, u, 0.352, 0.639, 0.416, 0.048, 0.222, jade, false)
    site.fine.quad(
      point(u - 0.208, 0.403, 0.81),
      point(u + 0.208, 0.403, 0.81),
      point(u + 0.208, 0.403, 0.79),
      point(u - 0.208, 0.403, 0.79),
      0x75c6c7,
    )
  }
  block(-0.65, 0.65, 0.36)
}

// Horizontal rings share normals around the corners and over the crown.
// Each profile gives height, setback, half-width, half-depth and shade.
// The close pair of rings forms a narrow welt just below the shoulder.
function upholstery(batch: Batch, p: Frame, profile: [number, number, number, number, number][]) {
  let previous: number[] = []
  for (const [h, z, w, d, shade] of profile) {
    const r = Math.min(0.047, d * 0.49)
    const at = (x: number, v: number) => batch.vertex(p(x, h, z + v), linen, 0, 0, shade)
    const ring = [
      at(-w + r, d),
      at(w - r, d),
      at(w, d - r),
      at(w, -d + r),
      at(w - r, -d),
      at(-w + r, -d),
      at(-w, -d + r),
      at(-w, d - r),
    ]
    if (previous.length)
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8
        batch.triangle(previous[i], previous[j], ring[j])
        batch.triangle(previous[i], ring[j], ring[i])
      }
    previous = ring
  }
  const [h, z] = profile[profile.length - 1]
  const crown = batch.vertex(p(0, h + 0.014, z), 0xf9f6ed)
  for (let i = 0; i < 8; i++) batch.triangle(previous[i], previous[(i + 1) % 8], crown)
}

function armchair(site: Site, x: number, y: number, z: number, angle: number, shadeDepth: number) {
  const { box, block, point, leg } = setting(site, x, y, z, angle)
  emitContact(site, point, 1.3, shadeDepth, 0.36)
  for (const u of [-0.421, 0.421]) {
    for (const d of [-0.36, 0.36]) leg(u, d, 0.05, 0.596, 0.052)
    box(site.main, u, 0.6, 0, 0.061, 0.05, 0.85, ivory)
    bar(site.main, point(u, 0.295, -0.35), point(u, 0.746, -0.45), 0.044, ivory)
  }
  box(site.main, 0, 0.298, 0, 0.84, 0.074, 0.826, ivory)

  // The back cushion rises above the powder-coated rail. Leave daylight
  // between the five supporting straps, especially in views from behind.
  box(site.main, 0, 0.748, -0.451, 0.892, 0.042, 0.045, ivory)
  for (let i = 0; i < 5; i++) {
    const u = (i - 2) * 0.15
    site.fine.quad(
      point(u + 0.023, 0.319, -0.39),
      point(u - 0.023, 0.319, -0.39),
      point(u - 0.023, 0.74, -0.451),
      point(u + 0.023, 0.74, -0.451),
      ivory,
      1,
      1,
      0,
      0,
      0.61,
      0.96,
    )
  }
  upholstery(site.main, point, [
    [0.334, 0.096, 0.37, 0.286, 0.49],
    [0.422, 0.096, 0.386, 0.308, 0.71],
    [0.429, 0.096, 0.394, 0.315, 1],
    [0.462, 0.096, 0.365, 0.287, 1],
  ])
  upholstery(site.main, point, [
    [0.334, -0.288, 0.356, 0.079, 0.44],
    [0.512, -0.294, 0.393, 0.103, 0.77],
    [0.798, -0.333, 0.383, 0.088, 0.68],
    [0.806, -0.333, 0.391, 0.094, 1],
    [0.858, -0.342, 0.346, 0.057, 1],
  ])

  const offset = Math.sin(x * 4 + z * 3) * 0.155
  const seam = [
    [-0.18, -0.18],
    [0, -0.2],
    [0.18, -0.18],
    [0.167, 0],
    [0.18, 0.19],
    [0, 0.172],
    [-0.18, 0.19],
    [-0.167, 0],
  ]
  for (const face of [-1, 1]) {
    const centre = site.fine.vertex(point(offset, 0.661, -0.123 + face * 0.102), jade)
    const rim = seam.map(([u, h]) =>
      site.fine.vertex(
        point(offset + u - h * offset, 0.661 + h + u * offset, -0.123 - h * 0.32),
        jade,
        0,
        0,
        0.72 + h,
      ),
    )
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8
      site.fine.triangle(centre, rim[face > 0 ? i : j], rim[face > 0 ? j : i])
    }
  }
  block(-0.045, 0.045, 0.43)
}

function sideTable(site: Site, x: number, y: number, z: number, angle: number) {
  const { box, tabletop, point, leg } = setting(site, x, y, z, angle)
  emitContact(site, point, 0.9, 0.84, 0.26)
  for (const u of [-0.24, 0.24]) {
    for (const d of [-0.216, 0.216]) leg(u, d, 0.037, 0.368, 0.037)
    bar(site.fine, point(u, 0.185, -0.216), point(u, 0.185, 0.216), 0.035, ivory)
  }
  box(site.main, 0, 0.38, 0, 0.54, 0.041, 0.49, ivory)
  tabletop(0.407, 0.47, 0.433)
  site.solid(x, z, 0.29)
}

function canopy(site: Site, y: number) {
  const { box, point, rail } = setting(site, -26.14, y, 15.32, -0.53)
  const base = -1.94
  emitContact(site, (u, h, d) => point(u, h, base + d), 1.42, 1.4, 0.54)
  box(site.main, 0, 0.074, base, 0.68, 0.148, 0.65, 0xe5e4df)
  box(site.main, 0, 1.48, base, 0.079, 2.8, 0.079, ivory)
  rail(0, 2.35, base, 0, 2.77, -1.33, 0.045, 0xc4c3be)
  bar(site.main, point(0, 2.84, base), point(0, 2.68, 0), 0.068, ivory)
  const [x, , z] = point(0, 0, base)
  site.solid(x, z, 0.36)
  // Four taut panels with dipped hems, a raised vent and underside ribs.
  const corner = (theta: number, t: number, h: number) =>
    point(1.68 * t * Math.cos(theta), h, 1.68 * t * Math.sin(theta))
  for (let i = 0; i < 4; i++) {
    const angle = Math.PI * (0.5 * i + 0.25)
    const edge = (t: number, h: number) => {
      const a = corner(angle, t * Math.SQRT2, h),
        b = corner(angle + Math.PI / 2, t * Math.SQRT2, h)
      const mid = corner(angle + Math.PI / 4, t, h - 0.045 * t)
      return [a, mid, b]
    }
    const outside = edge(1, 2.174),
      inside = edge(0.16, 2.547),
      cap = edge(0.185, 2.588)
    for (let j = 0; j < 2; j++) {
      site.main.quad(outside[j], outside[j + 1], inside[j + 1], inside[j], j === 0 ? 0xf5f5ef : 0xfdfbf6)
      const down = ([x, h, z]: V): V => [x, h - 0.04, z]
      site.main.quad(outside[j], outside[j + 1], down(outside[j + 1]), down(outside[j]), 0xe4e4de)
      tri(site.main, cap[j], cap[j + 1], point(0, 2.675, 0), ivory)
      bar(site.fine, down(outside[j]), point(0, 2.55, 0), 0.024, 0xbcb9ad)
    }
  }
}

function counter(site: Site, y: number) {
  const x = -7.39,
    z = 23.37
  const { box, rail, tabletop, point, leg } = setting(site, x, y, z, 0)
  emitContact(site, point, 1.27, 2.92, 0.19)
  box(site.main, 0, 1.02, 0, 0.73, 0.08, 2.29, 0xab6f40)
  tabletop(1.064, 0.73, 2.29)
  for (const d of [-0.97, 0.97]) {
    for (const u of [-0.26, 0.26]) leg(u, d, 0.061, 0.988, 0.061)
    rail(-0.28, 0.24, d, 0.28, 0.24, d, 0.039, ivory)
  }
  site.barrier([x, z - 0.82], [x, z + 0.82], 0.38)
  for (const v of [z - 0.49, z + 0.49]) {
    const cx = x - 0.64
    emitContact(site, (u, h, d) => [cx + u, y + h, v + d], 0.59, 0.59, 0.43)
    site.main.cylinder(cx, y + 0.702, v, 0.187, 0.187, 0.052, 12, 0xcc9051)
    site.main.cylinder(cx, y, v, 0.134, 0.134, 0.033, 10, 0xd4d3c9)
    site.main.cylinder(cx, y + 0.03, v, 0.029, 0.025, 0.68, 6, ivory, false)
    site.solid(cx, v, 0.2)
  }
  // A small citrus tray and carafe at the ends of the breakfast bar.
  box(site.fine, 0, 1.078, -0.79, 0.384, 0.03, 0.344, ivory)
  for (const u of [-0.11, 0, 0.11]) {
    for (const d of [-0.06, 0.06]) {
      site.fine.cylinder(x + u, y + 1.094, z - 0.79 + d, 0.036, 0.056, 0.06, 6, 0xe99e27, false)
      site.fine.cylinder(x + u, y + 1.154, z - 0.79 + d, 0.056, 0.028, 0.039, 6, 0xffc438)
    }
  }
  site.fine.cylinder(x, y + 1.064, z + 0.74, 0.075, 0.06, 0.18, 9, ivory)
  site.fine.cylinder(x, y + 1.24, z + 0.74, 0.06, 0.031, 0.076, 9, ivory)
}

function furniture(site: Site, y: number) {
  const row = frame(-26.02, 15.58, -0.53)
  for (const u of [-1.82, -0.72, 0.72, 1.82]) {
    const [x, , z] = row(u, 0, 0)
    lounger(site, x, y, z, -0.53, true)
  }
  sideTable(site, -26.02, y, 15.58, -0.53)
  canopy(site, y)
  // Restrict the penumbra at the narrow deck edges and the west step.
  for (const d of [16.44, 18.72]) armchair(site, -8.28, y, d, Math.PI / 2, 1.1)
  sideTable(site, -8.28, y, 17.58, 0)
  for (const x of [-13.82, -12.36]) armchair(site, x, y, 23.71, Math.PI, 1.22)
  sideTable(site, -13.09, y, 23.71, 0)
  for (const x of [-32.06, -30.53]) lounger(site, x, y, 12.24, -0.25, false, 2.18)
  sideTable(site, -31.29, y, 12.24, -0.25)
  counter(site, y)
  for (const z of [22.55, 24.35]) armchair(site, -0.49, y, z, Math.PI / 2, 0.98)
  sideTable(site, -0.49, y, 23.45, 0)
  for (const x of [-14.64, -13.15]) lounger(site, x, site.ground(x, 26.66), 26.66, Math.PI - 0.09, false)
  sideTable(site, -13.9, site.ground(-13.9, 26.66), 26.66, -0.09)
}

export function terrace(site: Site, y: number, water: Batch) {
  const main = pairs(mainPool),
    small = pairs(smallPool),
    outer = circle(island)
  const beds = pockets.map((p) => circle(p, 28))
  boards(site, y, [main, small, ...beds])
  swimming(site, y, water, main, small, outer)
  palmIsland(site, y, outer)
  beds.forEach((bed, i) => gravel(site, bed, y, pockets[i], i === 1))
  furniture(site, y)
}
