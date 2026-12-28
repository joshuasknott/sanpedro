import * as THREE from 'three'
import { bar } from '../heritage/site.ts'
import { clamp, mix, random, TAU } from '../math.ts'
import type { District } from '../view/scene.ts'
import type { Assets } from '../world/assets.ts'
import { Batch, colorMaterial, type V } from '../world/batch.ts'
import { trimBatch } from '../world/chunks.ts'

// Visible edges on IGN PNOA MA, July 2025. The old compound has gone.
// Measure east along the shore and inland from the western end of the
// scrub. The cadastral corners sit farther west.
const span = Math.hypot(45.46, 19.33)
const ux = 45.46 / span,
  uz = -19.33 / span
type Site = (along: number, inland: number, height?: number) => V

// A repeating diamond with clear texels between the two strands. Mipmaps
// let this fine mesh disappear before the tension wires and uprights.
function netting() {
  const pixels = new Uint8Array(32 * 32 * 4)
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const i = (y * 32 + x) * 4
      const left = (x + y) & 31,
        right = (x - y) & 31
      const light = left < 2 || right < 2 ? 255 : 145
      pixels[i] = pixels[i + 1] = pixels[i + 2] = light
      pixels[i + 3] = Math.min(left, right) < 3 ? 255 : 0
    }
  const map = new THREE.DataTexture(pixels, 32, 32)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  const material = colorMaterial(map)
  material.alphaTest = 0.36
  return material
}

const zinc = 0xbebcb0,
  iron = 0x777974
function enclosure(at: Site, main: Batch, fine: Batch, wire: Batch, solids: District['solids']) {
  // The braced wicket sits on the pale track through the scrub, 18 m
  // behind the stones. No continuation of this fence across the strand.
  const depth = (u: number) => mix(18.05, 18.65, (u - 0.1) / 49.25)
  const left = 27.45,
    right = 28.55
  const back = (u: number, h = 0) => at(u, depth(u), h)
  const fence = [
    [0, 0],
    [0.1, 18.05],
    [left, depth(left)],
    [right, depth(right)],
    [49.35, 18.65],
    [span, 0],
  ]
  for (let j = 1; j < fence.length; j++) {
    const [a, b] = fence[j - 1],
      [c, d] = fence[j]
    const gate = a === left && c === right
    const length = Math.hypot(c - a, d - b)
    const point = (t: number, h = 0) => at(mix(a, c, t), mix(b, d, t), h)
    // Leave no gap for a 31 cm walker, including at oblique corners.
    const steps = Math.ceil(length / 0.5)
    for (let i = 0; i < steps + (j === fence.length - 1 ? 1 : 0); i++) {
      const [x, , z] = point(i / steps)
      solids.push({ x, z, r: 0.13 })
    }
    const bays = Math.round(length / 2.55) || 1
    for (let i = 0; i <= bays; i++) {
      const end = i === 0 || i === bays
      const t = i / bays
      if (i || j === 1) {
        const [x, y, z] = point(t)
        const height = end ? 1.64 : 1.54 + 0.018 * Math.sin(i * 7.4)
        const w = end ? 0.078 : 0.052
        main.box(x, y + height / 2 - 0.07, z, w, height + 0.14, w, zinc, ux, uz)
        fine.box(x, y + height, z, w + 0.009, 0.026, w + 0.009, iron, ux, uz)
        if (end) {
          main.cylinder(x, y - 0.1, z, 0.115, 0.089, 0.19, 6, 0x9a9183)
          fine.box(x, y + 0.13, z, w + 0.015, 0.06, w + 0.015, 0x97715a, ux, uz)
        }
      }
      if (gate) continue
      if (end) {
        const foot = point(t + ((i ? -1 : 1) * 1.04) / length, -0.04)
        bar(main, foot, point(t, 1.38), 0.04, zinc)
      }
      if (!i) continue
      const prev = (i - 1) / bays
      const a0 = point(prev, 0.075),
        b0 = point(t, 0.075)
      const a1 = point(prev, 1.48),
        b1 = point(t, 1.48)
      wire.quad(a0, b0, b1, a1, 0x9b9d91, Math.round(length / bays / 0.126), 10)
      // Thin round wires would be subpixel here. Give the top strand
      // a silhouette even when the chain link falls below a pixel.
      main.quad(a1, b1, point(t, 1.494), point(prev, 1.494), iron)
      fine.quad(point(prev, 0.064), point(t, 0.064), b0, a0, 0x665f52)
    }
  }
  const l = left + 0.066,
    r = right - 0.066
  for (const u of [l, r]) bar(main, back(u, 0.09), back(u, 1.54), 0.037, zinc)
  for (const h of [0.105, 1.523]) bar(main, back(l, h), back(r, h), 0.037, zinc)
  wire.quad(back(l, 0.12), back(r, 0.12), back(r, 1.51), back(l, 1.51), iron, 8, 10)
  for (const h of [0.29, 1.34]) fine.box(...back(left + 0.034, h), 0.096, 0.07, 0.062, 0x6a5c4a, ux, uz, true)
  fine.box(...back(r, 0.91), 0.105, 0.133, 0.068, 0x575b55, ux, uz, true)
  fine.box(...at(r - 0.024, depth(r) + 0.044, 0.935), 0.165, 0.021, 0.031, zinc, ux, uz, true)
}

// Worn rubble at the toe, with the occasional angular block poking
// through. Bury the wide bottom ring on the sloping sand.
function stone(m: Batch, p: V, width: number, height: number, rng: () => number) {
  const colors = [0x988273, 0x8d8178, 0xb59e86, 0x81766e, 0xc1ac94, 0x9c8d7c]
  const color = colors[Math.floor(rng() * colors.length)]
  const [x, y, z] = p
  const peak = m.vertex([x, y + height, z], color)
  const sides = 5
  for (let i = 0; i < sides; i++) {
    const a = (TAU * (i + 0.23 * rng())) / sides
    const u = width * Math.cos(a),
      d = width * (0.45 + 0.32 * rng()) * Math.sin(a)
    const dx = u * ux + d * uz,
      dz = u * uz - d * ux
    const k = 0.6 + 0.29 * rng()
    m.vertex([x + dx, y - 0.12, z + dz], color, 0, 0, 0.36)
    m.vertex([x + k * dx, y + height * (0.43 + 0.48 * rng()), z + k * dz], color, 0, 0, 0.81 + 0.19 * rng())
  }
  for (let i = 0; i < sides; i++) {
    const a = peak + 1 + 2 * i,
      b = peak + 1 + 2 * ((i + 1) % sides)
    m.triangle(a, b, b + 1)
    m.triangle(a, b + 1, a + 1)
    m.triangle(a + 1, b + 1, peak)
  }
}

// Radial whorls. Split each fleshy blade at the centre rib so one
// side catches the sun. Keep the weathered skirts below the new shoots.
function rosette(m: Batch, p: V, size: number, rng: () => number, crown = false) {
  const [x, y, z] = p
  const start = rng() * TAU
  const n = crown ? 18 : 14
  const shades = crown ? [0x728144, 0x576431, 0x8f984f] : [0x53745a, 0x72906f, 0x779589, 0x435e4d]
  for (let i = 0; i < n; i++) {
    const t = i / n,
      a = start + 2.4 * i + 0.19 * rng(),
      c = Math.cos(a),
      s = Math.sin(a)
    const reach = size * (0.13 + 0.88 * t) * (0.86 + 0.25 * rng())
    const rise = size * (1.5 - 1.31 * t + 0.28 * rng() - (crown ? 0.43 : 0))
    const half = size * (crown ? 0.053 : 0.112) * (0.73 + 0.54 * rng())
    const tone = i >= n - 2 && rng() < 0.8 ? 0x997344 : shades[Math.floor(rng() * shades.length)]
    const tx = x + c * reach * 0.42,
      tz = z + s * reach * 0.42
    const bend = y + rise * 0.64 + size * 0.22 * t
    const base = m.vertex(p, tone, 0, 0, 0.25)
    const rib = m.vertex([tx, bend + half * 0.6, tz], tone, 0, 0, 0.92)
    const tip = m.vertex([x + c * reach, y + rise, z + s * reach], tone, 0, 0, 1.25)
    const l = m.vertex([tx - s * half, bend, tz + c * half], tone, 0, 0, 0.71)
    const r = m.vertex([tx + s * half, bend, tz - c * half], tone)
    m.triangle(base, l, rib)
    m.triangle(rib, l, tip)
    m.triangle(base, rib, r)
    m.triangle(rib, tip, r)
  }
}

function strand(at: Site, main: Batch, fine: Batch, solids: District['solids']) {
  const rng = random(395172)
  // Sparse fragments to either side of the worn trail, denser beneath
  // the central bank. The photographs don't show a continuous high wall.
  for (const [start, end] of [
    [0, 4.3],
    [8.4, 15],
    [17, 39],
    [41.4, span],
  ]) {
    for (let u = start; u < end;) {
      const radius = 0.25 + 0.43 * rng()
      const anchor = at(u, 0.14 + 0.49 * rng()),
        height = 0.12 + 0.38 * rng()
      stone(main, anchor, radius, height, rng)
      // Match the groynes: only the larger exposed rocks can stop a walker.
      if (height > 0.28) solids.push({ x: anchor[0], z: anchor[2], r: radius * 0.64 })
      stone(fine, at(u + 0.2, -0.17 + 0.16 * rng()), 0.09 + 0.21 * rng(), 0.05 + 0.12 * rng(), rng)
      u += radius * 1.78 + 0.19 * rng()
    }
  }
  // The central group includes old bare stems between the living crowns.
  for (const [u, d, h] of [
    [16.3, 1.7, 1.3],
    [19.7, 1.22, 2.07],
    [22, 1.12, 1.47],
    [23.4, 1.8, 1.92],
    [26.1, 1.4, 2.18],
    [28.6, 2, 1.41],
    [30.1, 1.72, 1.61],
    [33.4, 1.15, 1.11],
  ]) {
    const [x, y, z] = at(u, d)
    const top: V = [x + 0.34 * rng() - 0.17, y + h, z + 0.28 * rng() - 0.14]
    const live = rng() > 0.26
    // The lean of each taper follows its crown.
    const side = (k: number, t: number, r: number): V => {
      const a = (-k * TAU) / 7
      return [mix(x, top[0], t) + r * Math.cos(a), mix(y - 0.15, top[1], t), mix(z, top[2], t) + r * Math.sin(a)]
    }
    for (let j = 0; j < 7; j++) {
      main.quad(
        side(j, 0, 0.15),
        side(j + 1, 0, 0.15),
        side(j + 1, 1, 0.102),
        side(j, 1, 0.102),
        j % 2 ? 0x816b50 : 0x69553e,
        1,
        1,
        0,
        0,
        0.58,
      )
    }
    main.cylinder(top[0], top[1] - 0.025, top[2], 0.107, 0.09, 0.16, 7, 0x907c60)
    solids.push({ x, z, r: 0.19 })
    if (live) rosette(main, top, 0.69 + 0.31 * rng(), rng, true)
    for (let j = 0; j < 10; j++) {
      const a = 2.4 * j,
        c = Math.cos(a),
        s = Math.sin(a)
      const point = (r: number, side: number, h: number): V => [
        top[0] + r * c - side * s,
        top[1] + h,
        top[2] + r * s + side * c,
      ]
      fine.quad(
        point(0.085, -0.07, 0.08),
        point(0.085, 0.07, 0.08),
        point(0.25, 0.034, -0.24),
        point(0.23, -0.03, -0.38 - rng() * 0.22),
        j % 2 ? 0x8a704a : 0xb49b6a,
      )
    }
  }
  for (const [u, d, r] of [
    [2, 1.7, 1.02],
    [9.2, 1.45, 0.77],
    [12.9, 1.2, 0.86],
    [15, 1.4, 1.15],
    [18, 1.9, 0.88],
    [21, 1.65, 0.96],
    [24, 1.2, 1.16],
    [27.5, 1.44, 0.87],
    [31.6, 1.25, 1.25],
    [35.4, 1.8, 1.08],
    [37.3, 1.19, 0.81],
    [45.8, 1.25, 0.95],
    [47.6, 1.56, 0.73],
    [12.1, 7.2, 0.72],
    [38, 11, 1.06],
  ]) {
    rosette(main, at(u, d, -0.058), r, rng)
    rosette(fine, at(u + 0.58, d + 0.38, -0.035), r * 0.47, rng)
  }
  for (const side of [1, span - 1])
    for (let i = 0; i < 9; i++) {
      const u = side + (rng() - 0.5) * 0.39,
        d = 3.1 + i * 1.66 + rng() * 0.32
      rosette(main, at(u, d, -0.06), 0.53 + rng() * 0.41, rng)
      rosette(fine, at(u, d + 0.75, -0.04), 0.31 + rng() * 0.28, rng)
    }
}

export function createSolana({ streets }: Pick<Assets, 'streets'>): District {
  const root = new THREE.Group()
  root.name = 'Guadalmina · solar junto al mar'
  const solids: District['solids'] = []
  const at: Site = (u, d, h = 0) => {
    const x = -921.57 + ux * u + uz * d,
      z = 1638.19 + uz * u - ux * d
    return [x, streets.surface(x, z) + h, z]
  }
  const main = new Batch(),
    fine = new Batch(),
    wire = new Batch()
  enclosure(at, main, fine, wire, solids)
  strand(at, main, fine, solids)
  const paint = colorMaterial()
  const structure = main.addTo(root, paint, true)!
  const detail = fine.addTo(root, paint)!
  const mesh = wire.addTo(root, netting())!
  trimBatch(structure, 48)
  trimBatch(detail, 48)
  trimBatch(mesh)
  root.visible = false
  return {
    root,
    solids,
    update(x, z, _time, range, _evening, quality) {
      const d2 = (x + 902.4) ** 2 + (z - 1619.96) ** 2
      root.visible = d2 < (Math.min(195, range) + 28) ** 2
      if (!root.visible) return
      detail.visible = d2 < (clamp(quality * 0.58, 32, 74) + 28) ** 2
      mesh.visible = d2 < 65 ** 2
    },
  }
}
