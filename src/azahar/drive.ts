import * as THREE from 'three'
import { bar, tri, type Site } from '../heritage/site.ts'
import { mix, random, TAU } from '../math.ts'
import { Batch, type V } from '../world/batch.ts'
import { trimVilla } from './cull.ts'
import { court, pavingPoint } from './floor.ts'
import { porch } from './roofs.ts'

function paving(site: Site, stone: Batch) {
  const row = (u: number, a: number, b: number) => {
    const positions = [
      a,
      a + 0.184,
      ...Array.from({ length: 8 }, (_, i) => mix(a + 0.184, b - 0.184, (i + 1) / 9)),
      b - 0.184,
      b,
    ]
    return positions.map((z, i): V => {
      const { x, raise } = pavingPoint(u, z)
      return [x, site.ground(x, z) + raise * (i === 0 || i === 11 ? 1.48 : 1), z]
    })
  }
  let last = row(court[0][0], court[0][1], court[0][2])
  const vertex = ([x, y, z]: V, edge: boolean, fade: number) => {
    const wash = 0.93 + 0.071 * Math.sin(x * 1.32 + z * 0.4) + 0.073 * Math.sin(x * 0.73 - z * 1.7)
    return stone.vertex(
      [x, y, z],
      edge ? 0xf4d9b1 : 0xd9d4d5,
      (x + 0.032 * Math.sin(z * 1.7)) / 2.38,
      (z + 0.14 * Math.sin(x * 0.67)) / 2.38,
      (edge ? 2.71 : 1.37) * wash * fade,
    )
  }
  for (let i = 1; i < court.length; i++) {
    const from = court[i - 1],
      to = court[i],
      n = Math.ceil((to[0] - from[0]) / 0.56)
    for (let j = 1; j <= n; j++) {
      const [x, a, b] = from.map((v, k) => mix(v, to[k], j / n))
      const next = row(x, a, b)
      for (let k = 0; k < last.length - 1; k++) {
        const edge = k === 0 || k === last.length - 2
        const shade = k === 1 || k === last.length - 3 ? 0.74 : 1
        const a = vertex(last[k], edge, shade),
          b = vertex(last[k + 1], edge, shade)
        const c = vertex(next[k + 1], edge, shade),
          d = vertex(next[k], edge, shade)
        stone.triangle(a, b, c)
        stone.triangle(a, c, d)
      }
      for (const k of [0, last.length - 1]) {
        const [x, h, z] = last[k],
          [u, y, v] = next[k]
        site.main.quad([x, h - 0.15, z], [u, y - 0.15, v], next[k], last[k], 0x807060)
      }
      last = next
    }
  }
}

type Rand = () => number

// The older fronds spread out and hang lower. Keep the folded centre
// at distance and resolve the narrow, curling free ends up close.
function fronds(site: Site, origin: V, scale: number, turn: number, rand: Rand) {
  const [x, y, z] = origin
  const n = scale < 0.8 ? 11 : 21
  for (let i = 0; i < n; i++) {
    const age = (i + rand() * 0.7) / n
    const a = turn + i * 2.4 + rand() * 0.23
    const c = Math.cos(a),
      s = Math.sin(a)
    const reach = scale * (0.29 + 0.72 * Math.sin(age * 1.99) + rand() * 0.16)
    const lift = scale * (0.98 - age * 0.91 + rand() * 0.16)
    const curl = scale * (0.24 + age * 0.41)
    const spread = (0.25 + rand() * 0.12) * scale
    const sweep = (rand() - 0.5) * 0.28 * scale
    const tint = age < 0.21 ? 0x91a044 : age > 0.89 ? 0x687034 : i % 2 ? 0x59752e : 0x718833
    // Tuck the back of a crown up against the wall, leaving the
    // outward-facing leaflets free to hang over the bed.
    const towardWall = z > -1 ? Math.max(0, s) : 0
    const leaf = (t: number, w: number): V => {
      const open = Math.max(0, (t - 0.42) / 0.58)
      const d = reach * (t - 0.16 * w * w * open)
      const side = spread * w * open + sweep * t * t
      const drop = curl * t ** 3 + scale * open * (0.092 * w * w + 0.018 * Math.cos(4 * Math.PI * w))
      return [
        x + c * d - s * side,
        y + t * lift - drop * (1 - 0.38 * towardWall) - 0.115 * age * scale,
        z + (s * d + c * side) * (1 - 0.48 * towardWall),
      ]
    }
    const rib = (t: number, w: number): V => {
      const p = leaf(t, 0)
      return [p[0] - s * w * scale, p[1] + w * scale * 0.6, p[2] + c * w * scale]
    }
    for (const t of [0, 0.21]) {
      site.main.quad(rib(t, -0.015), rib(t, 0.015), rib(t + 0.21, 0.01), rib(t + 0.21, -0.01), 0x878141)
    }
    const hub = site.main.vertex(leaf(0.42, 0), tint, 0, 0, 0.48)
    const fingers = scale < 0.8 ? 5 : 8
    for (let k = 0; k < fingers; k++) {
      const w = (2 * k) / fingers - 1,
        width = 2 / fingers
      const a = leaf(0.71, w),
        b = leaf(0.71, w + width)
      const light = (k % 2 ? 0.89 : 1.09) * (0.86 + 0.28 * rand())
      const start = site.main.vertex(a, tint, 0, 0, light)
      const end = site.main.vertex(b, tint, 0, 0, light)
      site.main.triangle(hub, start, end)
      const t = 0.925 + 0.115 * rand()
      const tip = leaf(t, w + 0.44 * width)
      site.main.triangle(end, start, site.main.vertex(tip, tint, 0, 0, light * 1.17))
      const fold = leaf(0.85, w + 0.14 * width)
      const thread = leaf(t + 0.045, w + 0.04 * width)
      tri(site.fine, a, b, fold, tint)
      tri(site.fine, a, fold, thread, k % 2 ? 0x778a3e : tint)
    }
  }
}

function palm(
  site: Site,
  x: number,
  soil: number,
  z: number,
  h: number,
  scale: number,
  rotation: number,
  rand: Rand,
) {
  const { main, fine } = site
  const sides = scale > 0.8 ? 10 : 6,
    scars = scale > 0.8 ? 81 : 29
  const bark = (t: number, a: number, r: number): V => [
    x + scale * (0.15 * t * t + Math.cos(a) * r),
    soil + t * h,
    z + scale * (-0.13 * t + 0.05 * Math.sin(4 * t) + Math.sin(a) * r),
  ]
  const radii = [0.141, 0.109, 0.102, 0.105, 0.11, 0.119, 0.131, 0.145, 0.087]
  let prev: number[] = []
  for (const [j, r] of radii.entries()) {
    const ring = []
    for (let i = 0; i < sides; i++) {
      const a = (i * TAU) / sides
      ring.push(
        main.vertex(
          bark(j / (radii.length - 1), a, r * (0.92 + 0.15 * rand())),
          j < 4 ? 0x836b51 : 0x69482c,
          0,
          0,
          0.64 + rand() * 0.53,
        ),
      )
    }
    if (j) {
      for (let i = 0; i < ring.length; i++) {
        const k = (i + 1) % sides
        main.triangle(prev[i], ring[i], ring[k])
        main.triangle(prev[i], ring[k], prev[k])
      }
    }
    prev = ring
  }
  const cap = main.vertex(bark(1.02, 0, 0), 0x786533)
  for (let i = 0; i < sides; i++) main.triangle(cap, prev[(i + 1) % sides], prev[i])
  // Cut leaf bases overlap in a loose spiral. Newer ones stand proud.
  for (let i = 0; i < scars; i++) {
    const t = 0.065 + (i * 0.89) / scars,
      a = i * 2.4 + rotation
    const step = t * (radii.length - 1)
    const r = mix(radii[Math.floor(step)], radii[Math.ceil(step)], step % 1)
    fine.quad(
      bark(t - 0.044, a, r * 0.89),
      bark(t, a - 0.57, r * 1.04),
      bark(t + 0.037, a, r + 0.016 + 0.047 * t * t),
      bark(t, a + 0.57, r * 1.04),
      i % 3 ? 0x957452 : 0xb18e63,
      1,
      1,
      0,
      0,
      0.43,
      1.21,
    )
  }
  fronds(site, bark(1, 0, 0), scale, rotation, rand)
}

function planter(site: Site, sprays: Batch, x: number, z: number, water: number, rotation: number, rand: Rand) {
  const { main } = site
  site.solid(x, z, 0.41)
  // Both bowls stand in the water. Reference their reveal to the waterline
  // instead of the sloped ground below the reflecting basins.
  const soil = water + 0.158
  main.cylinder(x, water - 0.12, z, 0.375, 0.432, 0.235, 18, 0x866b54, false)
  main.cylinder(x, water + 0.103, z, 0.435, 0.471, 0.039, 18, 0xb89770, false)
  main.cylinder(x, water + 0.142, z, 0.471, 0.467, 0.046, 18, 0xddc59c, false)
  for (let i = 0; i < 18; i++) {
    const a = (i * TAU) / 18,
      b = ((i + 1) * TAU) / 18
    const edge = (t: number, r: number, h: number): V => [x + r * Math.cos(t), soil + h, z + r * Math.sin(t)]
    main.quad(edge(a, 0.467, 0.03), edge(b, 0.467, 0.03), edge(b, 0.394, 0), edge(a, 0.394, 0), 0xe6d2ab)
    tri(main, edge(a, 0.394, 0), edge(b, 0.394, 0), [x, soil, z], 0x483929)
  }
  palm(site, x, soil, z, 2.13 + rotation * 0.023, 0.98, rotation, rand)
  for (let i = 0; i < 10; i++) {
    const a = (i * TAU) / 10
    tuft(sprays, x + 0.273 * Math.cos(a), soil, z + 0.273 * Math.sin(a), 0.143, i < 3 ? cream : blush, rand)
  }
}

// One small cutout sheet shared by the entry beds. Paint stems first,
// then overlapping leaves with a light fold, finally grouped florets.
const wine = 1,
  blush = 2,
  cream = 3
function flowerMaterial() {
  const pixels = new Uint8ClampedArray(256 * 256 * 4)
  const rand = random(62169)
  const colors = [0, 0xad2344, 0xe77f8f, 0xffefd9]
  for (const [tile, color] of colors.entries()) {
    const ox = (tile % 2) * 128,
      oy = Math.floor(tile / 2) * 128
    function dab(x: number, y: number, a: number, r: number, w: number, tint: number, light: number) {
      const c = Math.cos(a),
        s = Math.sin(a)
      for (let j = Math.max(3, Math.floor(y - r)); j <= Math.min(124, y + r); j++) {
        for (let i = Math.max(3, Math.floor(x - r)); i <= Math.min(124, x + r); i++) {
          const u = ((i - x) * c + (j - y) * s) / r,
            v = ((j - y) * c - (i - x) * s) / w
          if (u * u + v * v > 1) continue
          const k = ((j + oy) * 256 + i + ox) * 4
          const value = light * (0.91 + 0.15 * u + (v > 0 ? 0.16 : 0))
          pixels[k] = (tint >> 16) * value
          pixels[k + 1] = ((tint >> 8) & 255) * value
          pixels[k + 2] = (tint & 255) * value
          pixels[k + 3] = 255
        }
      }
    }
    for (let i = 0; i < 32; i++) {
      const dx = (rand() - 0.5) * 103
      const h = (0.41 + 0.59 * rand()) * (112 - Math.abs(dx) * 0.57)
      const x = 64 + dx * 0.46
      const angle = Math.atan2(h, dx * 0.54)
      dab(x + dx * 0.27, h / 2, angle, Math.hypot(dx * 0.54, h) / 2, 1.4, 0x697637, 0.84)
      for (let j = 0; j < 11; j++) {
        const t = (j + rand()) / 11
        const a = angle + (j % 2 ? 1 : -1) * (0.54 + 0.82 * rand())
        const r = 5 + rand() * 7
        dab(
          x + dx * 0.54 * t + Math.cos(a) * r * 0.72,
          h * t + Math.sin(a) * r * 0.72,
          a,
          r,
          r * 0.42,
          rand() < 0.46 ? 0x547c36 : 0x769240,
          0.39 + 0.38 * t + rand() * 0.46,
        )
      }
    }
    if (!color) continue
    for (let j = 0; j < 6; j++) {
      const x = 21 + j * 17 + rand() * 6,
        y = 70 + rand() * 27 - Math.abs(64 - x) * 0.23
      dab(x, y - 14, Math.PI / 2, 15, 1.4, 0x699141, 0.88)
      for (let i = 0; i < 6; i++) {
        const a = i * 2.4 + j,
          r = Math.sqrt(i) * 4.4
        const cx = x + r * Math.cos(a),
          cy = y + r * Math.sin(a)
        for (let p = 0; p < 5; p++) {
          const t = a + (p * TAU) / 5
          dab(cx + 2.7 * Math.cos(t), cy + 2.7 * Math.sin(t), t, 3.3, 2.25, color, 0.78 + rand() * 0.48)
        }
        dab(cx, cy, 0, 1.3, 1.3, 0xe8a548, 1.1)
      }
    }
  }
  const map = new THREE.DataTexture(new Uint8Array(pixels.buffer), 256, 256)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.37 })
}

function tuft(sprays: Batch, x: number, y: number, z: number, r: number, bloom: number, rand: Rand) {
  const spin = rand() * TAU
  const h = r * (0.91 + rand() * 0.54)
  for (let i = 0; i < 5; i++) {
    const a = spin + i * 2.4,
      c = Math.cos(a),
      s = Math.sin(a)
    const lean = 0.19 + 0.15 * i
    const width = r * (0.59 + 0.37 * rand())
    const height = h * (1.04 - lean * 0.49 + rand() * 0.27)
    const tile = i < 2 || (i === 3 && rand() < 0.32) ? bloom : 0
    const point = (u: number, t: number): V => {
      const d = (0.12 + t * lean) * r
      return [x + c * d - s * width * u, y - 0.014 + t * height, z + s * d + c * width * u]
    }
    sprays.quad(
      point(-0.69, 0),
      point(0.69, 0),
      point(1, 1),
      point(-1, 1),
      i % 2 ? 0xfffdf2 : 0xe8f6e2,
      0.5,
      0.5,
      (tile % 2) * 0.5,
      Math.floor(tile / 2) * 0.5,
      0.43,
      1.09 + 0.28 * rand(),
    )
  }
}

// Folded strap leaves open at different heights. The outer blades
// arch back to the ground while young shoots stand nearly upright.
function foliage(site: Site, x: number, z: number, r: number, h: number, tint: number, rand: Rand) {
  const y = site.ground(x, z)
  const count = r > 0.4 ? 22 : 12
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + x,
      c = Math.cos(a),
      s = Math.sin(a)
    const age = (i + rand()) / count
    const d = r * (0.19 + 0.87 * age)
    const rise = h * (0.92 - 0.16 * age + 0.29 * rand())
    const roll = (rand() - 0.5) * 0.76
    const width = r * (0.048 + rand() * 0.059)
    const light = 0.64 + rand() * 0.74
    const point = (t: number, w: number): V => {
      const side = width * w * Math.sin(Math.PI * (0.11 + 0.86 * t)) + roll * d * t * t
      const along = d * (0.19 * t + 0.81 * t ** 1.52)
      return [
        x + c * along - s * side,
        y + t * rise - h * age ** 1.75 * 0.68 * t ** 3 - Math.abs(w) * width * 0.39,
        z + s * along + c * side,
      ]
    }
    const tip = point(1, 0)
    for (const side of [-1, 1]) {
      const p = point(0.41, side),
        q = point(0.78, side)
      const ridge = point(0.41, 0),
        b = point(0.78, 0)
      const l = light * (side === -1 ? 0.75 : 1)
      const vertex = (v: V, value: number) => site.main.vertex(v, tint, 0, 0, l * value)
      const i = vertex(p, 0.66),
        j = vertex(q, 1.03),
        k = vertex(ridge, 0.83),
        m = vertex(b, 1.19)
      site.main.triangle(vertex(point(0, 0), 0.32), i, k)
      site.main.triangle(i, j, m)
      site.main.triangle(i, m, k)
      site.main.triangle(m, j, vertex(tip, 1.04))
    }
  }
}

function bedding(site: Site, water: number) {
  const rand = random(89626)
  const sprays = new Batch()
  for (const u of [-2.47, 2.47]) {
    const [x, , z] = porch(u, 0, 1.66)
    planter(site, sprays, x, z, water, u, rand)
  }

  // Interpolate the same irregular setts used by the court. Leave small
  // breaks between colonies and keep the return to the garage sparse.
  function drift(start: number, end: number, n: number, r: number, bloom: number, house = false) {
    for (let i = 0; i < n; i++) {
      const t = (i + rand() * 0.51) / n
      const x = mix(start, end, t)
      const k = court.findIndex((row) => row[0] >= x)
      const a = court[k - 1],
        b = court[k],
        side = house ? 2 : 1
      const edge = mix(a[side], b[side], (x - a[0]) / (b[0] - a[0]))
      const size = r * (0.63 + 0.27 * Math.sin(t * Math.PI) + 0.41 * rand())
      const slope = (b[side] - a[side]) / (b[0] - a[0])
      const z =
        edge + (house ? 1 : -1) * (size * 1.17 * Math.hypot(1, slope) + 0.035 + rand() * r * (house ? 0.31 : 0.9))
      tuft(sprays, x, site.ground(x, z), z, size, i % 5 === 4 ? 0 : bloom, rand)
    }
  }
  drift(-4.92, -3.84, 7, 0.233, wine, true)
  drift(-3.83, -2.9, 6, 0.197, cream, true)
  drift(-2.87, -1.73, 8, 0.189, wine, true)
  drift(-1.61, -0.49, 6, 0.231, blush, true)
  drift(-35.5, -33.3, 5, 0.29, 0)
  drift(-28.6, -26.3, 6, 0.27, wine)
  drift(-22.9, -21.28, 5, 0.336, 0)
  drift(-18.05, -16.6, 5, 0.268, blush)
  drift(-12.38, -11.19, 4, 0.265, 0)
  drift(-9.71, -8.4, 6, 0.287, cream)
  drift(-7.25, -6.12, 5, 0.32, 0)
  drift(-5.8, -4.11, 9, 0.285, wine)
  drift(-3.96, -2.76, 6, 0.262, blush)
  drift(-2.41, -0.94, 6, 0.31, wine)

  drift(-6.43, -4.05, 6, 0.216, cream)
  drift(-3.74, -1.72, 6, 0.217, wine)
  for (const [x, z, r] of [
    [-9.22, -9.69, 0.42],
    [-7.95, -9.24, 0.44],
    [-6.17, -8.42, 0.38],
    [-5.36, -8.98, 0.53],
    [-4.69, -8.25, 0.57],
    [-4.08, -8.71, 0.46],
    [-3.51, -8.78, 0.45],
    [-2.52, -8.35, 0.42],
    [-1.27, -9.04, 0.51],
  ]) {
    tuft(sprays, x, site.ground(x, z), z, r, 0, rand)
  }
  const leaves = sprays.addTo(site.near, flowerMaterial())
  trimVilla(leaves)

  foliage(site, -11.58, -9.59, 0.58, 2.08, 0x486543, rand)
  foliage(site, -8.88, -9.39, 0.53, 1.05, 0x69823b, rand)
  foliage(site, -5.64, -8.53, 0.59, 0.86, 0x783d36, rand)
  foliage(site, -3.29, -8.12, 0.47, 0.78, 0x617535, rand)
  foliage(site, -1.68, -8.71, 0.56, 1.16, 0x496644, rand)
  foliage(site, -2.22, -0.31, 0.26, 0.52, 0x794534, rand)
  for (const [x, z, r] of [
    [-8.42, -8.92, 0.37],
    [-5.28, -8.01, 0.33],
    [-4.28, -8.34, 0.36],
    [-3.81, -7.74, 0.24],
    [-2.62, -8.43, 0.31],
    [-2.2, -8.16, 0.25],
    [-1.18, -8.82, 0.29],
    [-4.35, -0.59, 0.3],
    [-2.79, -0.25, 0.2],
  ]) {
    foliage(site, x, z, r, r * 1.64, 0x799344, rand)
  }
  for (const [x, z, h, scale] of [
    [-4.88, -0.58, 1.28, 0.57],
    [-3.45, -0.27, 0.85, 0.36],
    [-6.71, -8.88, 0.64, 0.71],
  ]) {
    const y = site.ground(x, z)
    palm(site, x, y, z, h, scale, x, rand)
  }
}

export function drive(site: Site, y: number, stone: Batch, water: Batch) {
  paving(site, stone)
  // The entry walk floats over a pair of shallow reflecting basins.
  const p = porch
  const waterY = y + 0.068
  for (const side of [-1, 1]) {
    const a = 0.83 * side,
      b = 3.23 * side
    const end = 4.2
    for (let i = 0; i < 9; i++) {
      const left = mix(a, b, i / 9),
        right = mix(a, b, (i + 1) / 9)
      const span = (v: number) => end - 1.06 * Math.pow((v - a) / (b - a), 2)
      const far = (u: number) => p(u, waterY, span(u))
      const point = (u: number, d: number) => {
        const [x, h, z] = p(u, waterY, d)
        return water.vertex([x, h, z], 0x325358, x / 3.4, z / 3.4)
      }
      const q = point(left, 0.18),
        r = point(left, span(left)),
        s = point(right, span(right)),
        t = point(right, 0.18)
      if (side === 1) {
        water.triangle(q, r, s)
        water.triangle(q, s, t)
      } else {
        water.triangle(s, r, q)
        water.triangle(t, s, q)
      }
      bar(site.main, far(left), far(right), 0.128, 0xd8c8a5)
    }
    bar(site.main, p(b, waterY, 0.18), p(b, waterY, 3.14), 0.13, 0xd6c6a8)
    const pos = (u: number, d: number): [number, number] => {
      const [x, , z] = p(u, 0, d)
      return [x, z]
    }
    site.barrier(pos(side * 1.08, 0.32), pos(side * 1.08, 4.01), 0.102)
    site.barrier(pos(side * 1.08, 4.01), pos(side * 3.1, 3.16), 0.125)
    site.barrier(pos(side * 3.1, 3.16), pos(side * 3.1, 0.2), 0.125)
  }
  const h = y + 0.148
  for (const side of [-0.889, 0.889]) {
    bar(site.main, p(side, h - 0.06, -0.02), p(side, h - 0.06, 4.51), 0.121, 0x855332)
    bar(site.fine, p(side, h - 0.113, 0.21), p(side, h - 0.113, 4.27), 0.025, 0xffc070)
  }
  site.stone.quad(
    p(-0.95, h, 4.54),
    p(0.95, h, 4.54),
    p(0.95, h, -0.05),
    p(-0.95, h, -0.05),
    0xf8e7c3,
    1.9 / 6.14,
    4.59 / 2.88,
  )
  site.main.quad(p(-0.95, h - 0.143, 4.54), p(0.95, h - 0.143, 4.54), p(0.95, h, 4.54), p(-0.95, h, 4.54), 0x62412a)
  bedding(site, waterY)
}
