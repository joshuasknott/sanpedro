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
  let grain = 0
  for (let i = 0; i < ring.length; i++) {
    const j = (i + 1) % ring.length
    const a = corners[i],
      b = corners[j]
    const strip = (d: number, h: number, e: number, k: number, color: number) => {
      site.main.quad(a(d, y + h), b(d, y + h), b(e, y + k), a(e, y + k), color)
    }
    // A narrow teak nosing follows the curve and picks up the same damp
    // margin as the adjacent boards. Keep the water and collision line fixed.
    const run = Math.hypot(ring[j][0] - ring[i][0], ring[j][1] - ring[i][1]) / 6.14
    site.stone.quad(
      a(-0.03, y + 0.006),
      b(-0.03, y + 0.006),
      b(0, y + 0.006),
      a(0, y + 0.006),
      0xfff5eb,
      run,
      0.03 / 2.88,
      grain,
      0.015,
    )
    grain += run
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
  const first = main.indexOf(shelf[0]),
    end = main.indexOf(shelf[shelf.length - 1])
  // Follow the wall normal around the scallops so the bench stays broad
  // through the bends, then feather its western end into the deep water.
  const course = (depth: number): P[] =>
    shelf.map(([x], i) => {
      const width = depth * mix(0.22, 1, clamp((x + 20.95) / 1.26))
      const [u, , v] = edgeFrame(main, first + i)(width, 0)
      return [u, v]
    })
  const bench = course(0.35)
  const riser = course(0.45)
  for (let i = 1; i < shelf.length; i++) {
    tread(shelf[i - 1], shelf[i], bench[i], bench[i - 1], 0xbbede0)
    tread(bench[i - 1], bench[i], riser[i], riser[i - 1], 0x399d98)
  }

  // Only the eastern elbow has a second tread. Trace its rounded ends
  // and wrap one darker riser around them, sharing the basin boundary.
  const step = riser.slice(1, 7)
  const nose: P[] = [
    [-15.74, 14.973],
    [-15.697, 15.017],
    [-15.694, 15.068],
    [-15.735, 15.112],
    [-15.83, 15.14],
    [-15.89, 15.19],
    [-15.94, 15.29],
    [-16.02, 15.5],
    [-16.15, 15.81],
    [-16.2, 15.88],
    [-16.27, 15.9],
    [-16.33, 15.865],
  ]
  const outline = [step[0], ...nose, step[step.length - 1]]
  const toe: P[] = nose.map((_, i) => {
    const [x, , z] = edgeFrame(outline, i + 1)(0.06, 0)
    return [x, z]
  })
  fill(water, [...step, ...nose.slice().reverse()], [], (x, z) => at(x, z, 0x87dfcd))
  fill(water, [riser[0], ...outline, riser[7], ...toe.slice().reverse()], [], (x, z) => at(x, z, 0x329f98))
  const basin = [
    ...main.slice(0, first + 1),
    bench[0],
    riser[0],
    ...toe,
    ...riser.slice(7),
    bench[bench.length - 1],
    ...main.slice(end),
  ]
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
    batch.box(x, v, z, w, height, depth, color, Math.cos(angle), Math.sin(angle))
  }
  function leg(u: number, d: number, w: number, h: number, depth: number) {
    // Both ends disappear into the floor and frame. Spend those faces on
    // the upholstery instead and shade the post where it meets the boards.
    const edge = (i: number, k: number) =>
      point(u + (i === 1 || i === 2 ? w : -w) / 2, k, d + (i < 2 ? depth : -depth) / 2)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      site.main.quad(edge(i, 0), edge(j, 0), edge(j, h), edge(i, h), ivory, 1, 1, 0, 0, 0.38, 0.9)
    }
    emitContact(site, (a, k, b) => point(u + a, k, d + b), w + 0.16, depth + 0.16, 0.51)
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
    skew = 0,
    hem?: number,
  ) {
    const front = z + depth,
      top = h + height,
      r = height * 0.39
    const fold = (x: number, k: number, d: number) => point(x, k, d + (x - u) * skew)
    const side = (x: number) => [
      fold(x, h, z),
      fold(x, h, front - r * 0.24),
      fold(x, top - r, front),
      fold(x, top, front - r),
      fold(x, top, z),
    ]
    const a = side(u - w / 2),
      b = side(u + w / 2)
    const shade = [0.4, 0.42, 0.79, 1, 0.88]
    for (let i = 1; i < 5; i++) {
      const j = (i + 1) % 5
      if (i === 3 && hem) {
        // Weave the stripe into the top face so it cannot float or flicker.
        const band = (x: number, d: number) => fold(x, top, front - d)
        const l = u - w / 2,
          r = u + w / 2
        batch.quad(a[i], b[i], band(r, 0.043), band(l, 0.039), color, 1, 1, 0, 0, 1, 0.77)
        batch.quad(band(l, 0.039), band(r, 0.043), band(r, 0.06), band(l, 0.056), hem)
        batch.quad(band(l, 0.056), band(r, 0.06), b[j], a[j], color, 1, 1, 0, 0, 0.8, 1)
      } else batch.quad(a[i], b[i], b[j], a[j], color, 1, 1, 0, 0, shade[i], shade[j])
    }
    for (const end of [a, b]) {
      const v = end.map((p, i) => batch.vertex(p, color, 0, 0, shade[i]))
      if (end === b) v.reverse()
      for (let j = 1; j < 4; j++) batch.triangle(v[0], v[j], v[j + 1])
    }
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
  return { point, box, rail, block, tabletop, leg, roll }
}

// Head heights, upholstery and towel placement along the shaded row.
const sunbeds = [
  { tip: 0.62, fabric: 0xdedace, towel: 0x149fb5, shift: -0.042, skew: -0.09 },
  { tip: 0.708, fabric: 0xd3cfc6, towel: 0x078da9, shift: 0.021, skew: 0.042 },
  { tip: 0.566, fabric: 0xd9d8d1, towel: 0x117fa1, shift: -0.008, skew: -0.027 },
  { tip: 0.684, fabric: 0xd7d2c7, towel: 0x1094b0, shift: 0.048, skew: 0.105 },
]

function lounger(
  site: Site,
  x: number,
  y: number,
  z: number,
  angle: number,
  bed?: (typeof sunbeds)[number],
  shadeDepth = 2.65,
) {
  const { box, rail, block, point, leg, roll } = setting(site, x, y, z, angle)
  emitContact(site, point, 1.28, shadeDepth, 0.5)
  const tip = bed?.tip ?? 0.75
  const fabric = bed?.fabric ?? linen
  const height = (t: number) => mix(0.348, tip, t)
  const back = (u: number, t: number, lift: number) => point(u, height(t) + lift, mix(-0.21, -0.92, t))
  for (const u of [-0.353, 0.353]) {
    box(site.main, u, 0.25, 0, 0.043, 0.065, 1.98, ivory)
    // The folded stays meet the underside of the hinged side rails at
    // each recline angle. The inner flange catches light from the pool.
    bar(site.main, back(u, 0, -0.052), back(u, 1, -0.022), 0.048, ivory)
    const side = Math.sign(u) * 0.333
    site.main.quad(
      back(side, 0, -0.06),
      back(side, 1, -0.045),
      back(side, 1, 0),
      back(side, 0, 0),
      fabric,
      1,
      1,
      0,
      0,
      0.42,
      0.85,
    )
    const foot = (u: number, d: number) => point(u, 0.256, d)
    const latch = (u: number, d: number) => point(u, height(0.69) - 0.044, d)
    const inner = u - Math.sign(u) * 0.018
    site.fine.quad(foot(u, -0.82), foot(u, -0.79), latch(u, -0.685), latch(u, -0.715), bronze)
    site.fine.quad(foot(u, -0.79), foot(inner, -0.79), latch(inner, -0.685), latch(u, -0.685), 0xa49176)
    for (const d of [-0.81, 0.81]) leg(u, d, 0.048, 0.23, 0.055)
  }
  roll(site.main, 0, 0.268, -0.21, 0.674, 0.084, 1.18, fabric)
  for (const d of [-0.88, 0.81]) rail(-0.35, 0.24, d, 0.35, 0.24, d, 0.045, ivory)

  // A shallow crown between the stitch lines replaces floating seam strips.
  const channels = bed ? 6 : 4
  for (let i = 0; i < channels * 2; i++) {
    const high = i % 2 === 1
    const a = (u: number) => back(u, i / (channels * 2), high ? 0.009 : 0)
    const b = (u: number) => back(u, (i + 1) / (channels * 2), high ? 0 : 0.009)
    site.main.quad(a(-0.333), a(0.333), b(0.333), b(-0.333), fabric, 1, 1, 0, 0, high ? 1 : 0.73, high ? 0.73 : 1)
  }
  site.main.quad(back(0.35, 1, -0.05), back(-0.35, 1, -0.05), back(-0.35, 1, 0), back(0.35, 1, 0), fabric)
  if (bed) {
    // Two offset folds with a dark tuck and a woven stripe near the hem.
    const { shift, skew, towel } = bed
    const d = 0.616 + shift
    roll(site.fine, shift, 0.352, d, 0.445, 0.028, 0.234, towel, skew)
    roll(site.fine, shift - skew * 0.1, 0.38, d + 0.003, 0.431, 0.033, 0.214, towel, skew, 0x86d3d6)
    // Narrow wraps tucked over the raised backs, alternating left and right.
    const side = Math.sign(shift) * 0.13
    const wrap = (u: number, t: number, h: number) => back(side + u + skew * (1 - t), t, h)
    const start = 0.31 + skew
    const band = (a: number, b: number, h: number, k: number, tint: number) =>
      site.fine.quad(wrap(-0.125, a, h), wrap(0.125, a, h), wrap(0.125, b, k), wrap(-0.125, b, k), tint)
    band(start, start + 0.022, 0.001, 0.012, 0xd7f2e9)
    band(start + 0.022, start + 0.061, 0.012, 0.014, towel)
    band(start + 0.061, 1, 0.014, 0.012, 0x75baba)
    band(1, 1.014, 0.012, -0.105, towel)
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
  const base = -1.94,
    hub = 2.61
  emitContact(site, (u, h, d) => point(u, h, base + d), 1.42, 1.4, 0.54)
  box(site.main, 0, 0.074, base, 0.68, 0.148, 0.65, 0xe5e4df)
  box(site.main, 0, 1.48, base, 0.079, 2.8, 0.079, ivory)
  // Socket, pivot and central runner tie the canvas to the cantilever.
  box(site.main, 0, 0.195, base, 0.137, 0.112, 0.137, 0xc3beb3)
  box(site.main, 0, 2.373, base, 0.119, 0.15, 0.123, 0x968d80)
  rail(0, 2.37, base, 0, 2.797, -1.24, 0.047, 0xb4ab9e)
  bar(site.main, point(0, 2.84, base), point(0, 2.711, 0), 0.079, ivory)
  box(site.main, 0, 2.565, 0, 0.089, 0.345, 0.089, 0xb3ac9f)
  const [x, , z] = point(0, 0, base)
  site.solid(x, z, 0.36)

  // The corners and midpoints sit on eight ribs. Drop only the fabric
  // between them and wrap the bound hem under the outer tips.
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * 0.5 * i
    const edge = (u: number, h: number, t = 1) =>
      point(t * 1.68 * (Math.cos(a) - u * Math.sin(a)), h, t * 1.68 * (Math.sin(a) + u * Math.cos(a)))
    for (let j = 0; j < 4; j++) {
      const u = j * 0.5 - 1
      const rim = (v: number, offset: number) =>
        edge(v, 2.18 + offset - (Math.abs(v) === 0.5 ? 0.067 : v === 0 ? 0.024 : 0))
      const left = rim(u, 0),
        right = rim(u + 0.5, 0)
      const tint = j < 2 ? 0xf7f6f1 : 0xebece9
      site.main.quad(right, left, edge(u, 2.547, 0.16), edge(u + 0.5, 2.547, 0.16), tint, 1, 1, 0, 0, 0.99, 0.82)
      site.main.quad(left, right, rim(u + 0.5, -0.06), rim(u, -0.06), 0xe6e3da, 1, 1, 0, 0, 1, 0.65)
      if (j % 2) continue
      tri(site.main, edge(u + 1, 2.588, 0.185), edge(u, 2.588, 0.185), point(0, 2.675, 0), ivory)
      const tip = rim(u, -0.041)
      bar(site.fine, tip, point(0, hub, 0), 0.026, 0xaa9f90)
      const joint = edge(u, mix(hub, tip[1] - y, 0.34), 0.34)
      const brace = (k: number) => point(0, 2.407 + k, 0)
      site.fine.quad(brace(0), brace(0.027), joint, [joint[0], joint[1] - 0.027, joint[2]], 0x8b8174)
    }
  }
}

function counter(site: Site, y: number) {
  const x = -7.39,
    z = 23.37
  const { box, rail, tabletop, point, leg } = setting(site, x, y, z, 0)
  emitContact(site, point, 1.27, 2.92, 0.19)
  box(site.main, 0, 1.02, 0, 0.73, 0.08, 2.29, 0xb67d4f)
  tabletop(1.064, 0.73, 2.29)
  for (const d of [-0.97, 0.97]) {
    for (const u of [-0.26, 0.26]) leg(u, d, 0.061, 0.988, 0.061)
    rail(-0.28, 0.24, d, 0.28, 0.24, d, 0.039, ivory)
  }
  site.barrier([x, z - 0.82], [x, z + 0.82], 0.38)
  for (const v of [z - 0.49, z + 0.49]) {
    const cx = x - 0.64
    emitContact(site, (u, h, d) => [cx + u, y + h, v + d], 0.59, 0.59, 0.43)
    site.main.cylinder(cx, y + 0.702, v, 0.179, 0.187, 0.052, 12, 0xc48a4f)
    site.main.cylinder(cx, y, v, 0.158, 0.124, 0.036, 10, 0x9b9992)
    site.main.cylinder(cx, y + 0.03, v, 0.034, 0.024, 0.68, 6, 0xd1cbc1, false)
    // Open chrome footrest facing the counter, inside the seat radius.
    for (const side of [-1, 1])
      bar(site.fine, [cx, y + 0.262, v], [cx + 0.146, y + 0.243, v + side * 0.113], 0.018, 0x9f9e9a)
    bar(site.fine, [cx + 0.146, y + 0.243, v - 0.12], [cx + 0.146, y + 0.243, v + 0.12], 0.023, 0xcec8bd)
    site.solid(cx, v, 0.2)
  }
  // A small citrus tray and carafe at the ends of the breakfast bar.
  box(site.fine, 0, 1.078, -0.79, 0.384, 0.03, 0.344, ivory)
  for (const u of [-0.11, 0, 0.11]) {
    for (const d of [-0.06, 0.06]) {
      // Share the equator normals to round out the citrus on the tray.
      const tint = u * d > 0 ? 0xf09024 : 0xffb624
      const fruit = (a: number, h: number, b: number, light: number) =>
        site.fine.vertex(point(u + a, h, -0.79 + d + b), tint, 0, 0, light)
      const foot = fruit(0, 1.09, 0, 0.4),
        crown = fruit(u * 0.08, 1.195 + d * 0.09, 0, 1)
      const ring = Array.from({ length: 6 }, (_, i) =>
        fruit(0.054 * Math.cos((i * TAU) / 6 + u), 1.14, 0.054 * Math.sin((i * TAU) / 6 + u), 0.86),
      )
      for (let i = 0; i < 6; i++) {
        const a = ring[i],
          b = ring[(i + 1) % 6]
        site.fine.triangle(foot, a, b)
        site.fine.triangle(crown, b, a)
      }
    }
  }
  site.fine.cylinder(x, y + 1.064, z + 0.74, 0.075, 0.06, 0.18, 9, ivory, false)
  site.fine.cylinder(x, y + 1.24, z + 0.74, 0.06, 0.031, 0.076, 9, ivory)
}

function furniture(site: Site, y: number) {
  const row = frame(-26.02, 15.58, -0.53)
  for (const [i, u] of [-1.82, -0.72, 0.72, 1.82].entries()) {
    const [x, , z] = row(u, 0, 0)
    lounger(site, x, y, z, -0.53, sunbeds[i])
  }
  sideTable(site, -26.02, y, 15.58, -0.53)
  canopy(site, y)
  // Restrict the penumbra at the narrow deck edges and the west step.
  for (const d of [16.44, 18.72]) armchair(site, -8.28, y, d, Math.PI / 2, 1.1)
  sideTable(site, -8.28, y, 17.58, 0)
  for (const x of [-13.82, -12.36]) armchair(site, x, y, 23.71, Math.PI, 1.22)
  sideTable(site, -13.09, y, 23.71, 0)
  for (const x of [-32.06, -30.53]) lounger(site, x, y, 12.24, -0.25, undefined, 2.18)
  sideTable(site, -31.29, y, 12.24, -0.25)
  counter(site, y)
  for (const z of [22.55, 24.35]) armchair(site, -0.49, y, z, Math.PI / 2, 0.98)
  sideTable(site, -0.49, y, 23.45, 0)
  for (const x of [-14.64, -13.15]) lounger(site, x, site.ground(x, 26.66), 26.66, Math.PI - 0.09)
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
