import { tri, type Site, type Solid } from '../heritage/site.ts'
import { random, TAU } from '../math.ts'
import { crowns, type Species } from '../trees/crowns.ts'
import type { Planting } from '../trees/planting.ts'
import { Batch, type V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { barkLayer } from './bark.ts'
import { island, pockets } from './basins.ts'
import { lights } from './garden-lights.ts'
import { angle, world } from './site.ts'

// In the house frame, +X faces the street, +Z the water. Keep thin stems
// in the shadow of the street wall, with a gap for the recessed entrance.
// IGN PNOA MA, scne.es, adapted under CC BY 4.0. Crown sizes are estimates.
export function garden(_streets: Streets, plants: Planting[], solids: Solid[]) {
  const rand = random(8217)
  function plant(kind: Species, u: number, v: number, width: number, height: number, bearing = rand() * TAU) {
    const { x, z } = world(u, v)
    // Convert the house bearing to the unsigned turn used by placements.bin.
    const yaw = (((-angle - bearing) % TAU) + TAU) % TAU
    plants.push({ kind, x, z, width, height, yaw, tone: 0.12 + rand() * 0.77 })
    const r =
      kind === 'date' ? 0.42 : kind === 'fan' ? 0.28 : kind === 'orange' ? 0.18 : kind === 'carob' ? 0.28 : 0
    if (r) solids.push({ x, z, r: width * r })
  }

  // Drive court. High canopies on the returns, varying cover on
  // the long flank so the stepped roof reads from the street.
  plant('carob', -4.5, -9.66, 0.97, 1.13)
  plant('orange', -7.25, -9.83, 0.58, 0.72)
  plant('orange', -21.2, -9.98, 0.55, 0.68)
  plant('orange', -1.07, -1.14, 0.49, 0.98)
  plant('orange', 2.58, 4.48, 0.7, 1.11)
  plant('orange', 2.44, 11.06, 1.05, 1.17)
  plant('orange', 2.06, 23.42, 0.88, 1.15)

  // The west lawn opens out against the low wing. The larger trees
  // gather beyond it in the south-west corner, above the boundary.
  plant('fan', -39.88, -0.61, 0.86, 1.31)
  plant('date', -37.46, 6.61, 0.82, 1.04)
  plant('fan', -40.57, 9.23, 0.64, 0.78)
  plant('carob', -40.58, 14.68, 1.21, 1.08)
  plant('fan', -39.46, 19.07, 0.87, 1.43)
  plant('carob', -40.07, 25.26, 1.61, 1.4)
  plant('fan', -38.46, 28.83, 0.76, 1.34)
  plant('fan', -36.48, 29.25, 0.66, 1.16)
  plant('date', -33.17, 25.34, 1.07, 1.21)
  plant('date', -31.96, 29.78, 1.09, 1.34)
  plant('fan', -27.65, 28.56, 0.62, 1.29)
  plant('fan', -26.08, 29.7, 0.73, 1.18)
  plant('date', -20.76, 29.51, 0.88, 1.13)
  plant('fan', -17.45, 28.94, 0.69, 0.79)
  plant('fan', -12.74, 29.27, 0.76, 1.32)
  plant('orange', -14.36, 29.72, 0.93, 0.87)
  plant('fan', -9.23, 29.07, 0.92, 1.21)
  plant('date', -3.04, 28.82, 0.87, 0.93)
  plant('carob', 1.28, 28.95, 1.03, 1.14)
  plant('date', pockets[0].x, pockets[0].z, 0.55, 0.7, 2.7)
  plant('orange', pockets[1].x - 0.62, pockets[1].z - 0.06, 0.6, 0.62)

  // Overlapping drifts follow the irregular perimeter. Short
  // flowering ends soften the breaks between deep green masses.
  function bed(
    x: number,
    z: number,
    dx: number,
    dz: number,
    n: number,
    size: number,
    height: number,
    flower: 'bougainvillea' | 'oleander',
  ) {
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1)
      const kind = i === 0 || (i === n - 2 && n > 5) ? flower : 'hedge'
      const h = height * (0.69 + 0.25 * Math.sin(t * Math.PI) + rand() * 0.24)
      plant(
        kind,
        x + t * dx + (rand() - 0.5) * size * 0.44,
        z + t * dz + (rand() - 0.5) * size * 0.43,
        size * (0.82 + rand() * 0.31),
        h / (kind === 'hedge' ? 0.88 : kind === 'oleander' ? 1.71 : 2.51),
      )
    }
  }
  // The street side reads as a deep, nearly continuous green edge from
  // above. Let the centre dip between the citrus and the cypress.
  bed(2.37, 0.16, 0, 4.58, 5, 0.57, 3.85, 'oleander')
  bed(2.37, 6.27, 0.02, 7.91, 8, 0.6, 3.55, 'oleander')
  bed(2.44, 15.51, -0.11, 7.32, 7, 0.65, 3.75, 'bougainvillea')
  bed(2.34, 24.21, -1.36, 5.21, 4, 1.04, 2.94, 'oleander')
  bed(-0.34, 27.31, -7.43, 1.33, 5, 1.16, 2.67, 'oleander')
  bed(-8.17, 29.23, -10.48, 0.28, 6, 1.29, 3.34, 'bougainvillea')
  bed(-20.25, 29.73, -7.04, -0.06, 5, 1.07, 3.52, 'oleander')
  bed(-29.91, 27.17, -7.46, 2.05, 5, 1.22, 2.3, 'oleander')
  bed(-39.03, 29.2, -1.29, -10.52, 6, 1.38, 2.89, 'bougainvillea')
  bed(-40.58, 17.47, 0.88, -10.6, 6, 1.14, 2.94, 'oleander')
  // Follow the skew of the fluted wall. A straight bed pushes the leaf
  // tips through the last two reveals as the driveway approaches.
  bed(-39.66, 5.78, 0.76, -8.28, 6, 0.77, 2.6, 'oleander')
  bed(-7.41, -9.83, 5.47, 0.04, 5, 0.54, 1.37, 'oleander')
  // The aerial shows a deep green slot open to the sky between
  // the covered west wing and the polygonal bay on the approach.
  plant('orange', -18.4, -1.57, 0.59, 0.79)
  bed(-18.84, -3.32, 0.97, 2.18, 4, 0.47, 1.16, 'oleander')
  bed(-19.18, -2.89, 0.03, 2.32, 4, 0.32, 0.88, 'oleander')

  // Broken cover behind the low entry bed. Leave both gate pockets
  // and the drive itself clear of stems and overhanging fronds.
  plant('fan', -27.59, -10.02, 0.53, 0.71)
  plant('orange', -30.38, -9.95, 0.69, 0.86)
  plant('orange', -35.42, -10.19, 0.72, 0.79)
  plant('carob', -14.8, -9.99, 0.72, 0.88)
  plant('orange', -10.47, -9.92, 0.54, 0.74)
  bed(-36.68, -10.04, 8.34, 0.1, 8, 0.44, 1.5, 'oleander')
  bed(-27.21, -9.99, 5.08, 0.06, 6, 0.42, 1.62, 'bougainvillea')
  bed(-20.47, -9.96, 9.92, 0.13, 10, 0.41, 1.86, 'oleander')
  bed(-9.89, -9.87, 2.04, 0.01, 3, 0.39, 1.19, 'oleander')
  bed(-39.18, -2.48, 0.87, 3.11, 5, 0.52, 1.64, 'bougainvillea')
  // A broad crown fills the north-west corner in the July 2025 mosaic.
  plant('carob', -37.99, -10.28, 1.07, 1.41, 0.82)
  plant('orange', -37.04, -9.99, 0.53, 0.68, 1.72)

  // Additional middle canopy fitted to the 20 cm PNOA strip. The crowns
  // merge at the Calle 16 railings but stay high over the side path.
  plant('carob', 2.48, 1.93, 0.66, 1.08, 1.62)
  plant('carob', 2.41, 7.74, 0.53, 1.14, 2.04)
  plant('orange', 2.59, 14.83, 0.92, 1.16, 0.62)
  plant('carob', 2.38, 17.16, 0.6, 1.02, 3.63)
  plant('orange', 2.34, 21.45, 0.73, 1.16, 4.46)
  plant('carob', 1.51, 26.68, 0.98, 1.15, 5.91)

  // The pool's south bank has a narrow, shaded back row. Keep the lawn
  // at the west end open between the dates and the lower wing.
  plant('carob', -6.21, 28.78, 1.19, 1.16, 0.48)
  plant('orange', -10.94, 27.69, 1.17, 1.18, 5.2)
  plant('carob', -15.95, 30, 0.85, 1.23, 4.5)
  plant('carob', -23.69, 29.97, 1.15, 1.02, 1.44)
  plant('orange', -29.72, 28.46, 1.13, 1.16, 5.37)
  plant('carob', -35.18, 29.34, 1.12, 0.92, 1.86)
  plant('orange', -40.39, 21.51, 0.93, 1.09, 2.9)
  plant('carob', -39.62, 12.18, 1.08, 1.16, 4.23)
  plant('orange', -40.12, 6.92, 0.91, 1.21, 2.88)
  plant('orange', -39.4, 1.63, 0.57, 1.22, 5.25)

  // On the drive side the mature crowns reach across the boundary wall.
  // High forks clear the cars underneath and leave both gate pockets open.
  plant('carob', -1.54, -9.995, 1.16, 1.42, 3.8)
  plant('carob', -9.26, -9.77, 0.99, 1.32, 3.55)
  plant('orange', -17.89, -10.05, 1.02, 1.18, 1.95)
  plant('carob', -25.87, -10.16, 1.29, 1.26, 6.01)
  plant('carob', -33.06, -9.91, 1.23, 1.27, 3.42)

  // Dense pockets of flowering scrub bridge the gaps under the high forks.
  plant('oleander', 2.53, 5.53, 0.52, 2.07, 1.7)
  plant('bougainvillea', 2.42, 12.34, 0.56, 1.64, 2.5)
  plant('oleander', 2.47, 18.06, 0.57, 1.68, 0.26)
  plant('oleander', -19.61, 29.83, 1.26, 1.67, 4.81)
  plant('bougainvillea', -28.65, 29.2, 1.2, 1.24, 0.74)
}

// Three distinct axes share a small gravel opening. The normal fan instance
// barely leans, so here the stems bow apart and carry separate crowns.
function islandPalm(
  site: Site,
  bark: Batch,
  y: number,
  u: number,
  v: number,
  dx: number,
  dz: number,
  h: number,
  yaw: number,
) {
  const { main, fine } = site
  const x = island.x + u,
    z = island.z + v
  site.solid(x, z, 0.22)
  const stem = (t: number, a: number, r: number): V => {
    const f = t * (1.35 - 0.35 * t)
    return [x + dx * f + Math.cos(a) * r, y + t * h, z + dz * f + Math.sin(a) * r]
  }
  const rand = random(Math.round(yaw * 2671))
  const n = 10
  let last: number[] = [],
    skin: number[] = []
  // Root flare, a waist just below the living crown and a collar of
  // recently cut petioles. The three trees differ in girth and ring pitch.
  const girth = 0.91 + rand() * 0.15
  const pitch = 2.42 + rand() * 0.35
  const wood = yaw < 1 ? 0xada18d : yaw < 3 ? 0x998d81 : 0xa59c91
  const profile = [
    [-0.011, 0.249, 0.38],
    [0.012, 0.224, 0.71],
    [0.046, 0.189, 0.91],
    [0.13, 0.169, 1.06],
    [0.34, 0.162, 1],
    [0.59, 0.145, 0.96],
    [0.82, 0.136, 0.88],
    [0.925, 0.152, 0.82],
    [0.977, 0.236, 0.61],
    [1.014, 0.162, 0.46],
  ]
  for (const [t, r, light] of profile) {
    const layer = [],
      marks = []
    for (let j = 0; j <= n; j++) {
      const a = ((j % n) * TAU) / n + yaw
      const rib = Math.sin(5 * a + 0.1) + 0.52 * Math.sin(3 * a + t * 7)
      const radius = girth * r * (1 + rib * (t < 0.05 ? 0.052 : 0.021))
      const point = stem(t, a, radius)
      if (j < n)
        layer.push(
          main.vertex(
            point,
            t > 0.92 ? 0xa68861 : t < 0.05 ? 0x9b8165 : wood,
            0,
            0,
            light * (0.94 + 0.085 * rib + 0.06 * Math.sin(2 * a + t * 9)),
          ),
        )
      // Duplicate only the UV seam. The solid trunk keeps smooth normals.
      marks.push(
        bark.vertex(
          point,
          0xffffff,
          (8 + (240 * j) / n) / 512,
          (t * h) / pitch + yaw + 0.043 * Math.sin(t * 18 + yaw),
        ),
      )
    }
    if (last.length)
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n
        main.triangle(last[j], layer[j], layer[k])
        main.triangle(last[j], layer[k], last[k])
        bark.triangle(skin[j], marks[j], marks[j + 1])
        bark.triangle(skin[j], marks[j + 1], skin[j + 1])
      }
    last = layer
    skin = marks
  }
  for (let i = 0; i < 18; i++) {
    const a = yaw + i * 2.4,
      t = 0.921 + i * 0.004
    const foot = stem(t, a, 0.129 + (t - 0.92) * 0.85)
    const tip = stem(t + 0.017 + rand() * 0.012, a, 0.25 + rand() * 0.078)
    const color = i < 7 ? 0x796047 : i % 3 ? 0x91723e : 0xafa055
    fine.quad(
      foot,
      stem(t + 0.011, a - 0.46, 0.22),
      tip,
      stem(t + 0.011, a + 0.46, 0.22),
      color,
      1,
      1,
      0,
      0,
      0.41,
      1.13,
    )
    if (i < 11)
      tri(
        fine,
        tip,
        stem(t + 0.012, a + 0.38, 0.23),
        stem(t - 0.012 - rand() * 0.017, a + 0.19, 0.28),
        i % 3 ? 0x856e44 : 0x655339,
      )
  }
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  for (const [i, leaf] of crowns.fan.entries()) {
    if (i % 3 === 1) continue
    const point = (t: number, w: number): V => {
      const [px, py, pz] = leaf.point(t, w)
      return [
        x + dx + (px * c - pz * s) * 0.85,
        y + h + py * 0.89 - t ** 3 * 0.29 * leaf.age,
        z + dz + (px * s + pz * c) * 0.85,
      ]
    }
    const base = point(0, 0)
    const hub = stem(1, 0, 0)
    const midrib = 0x9a963f
    main.quad(
      [hub[0] - 0.04, hub[1], hub[2]],
      [hub[0] + 0.04, hub[1], hub[2]],
      [base[0] + 0.018, base[1], base[2]],
      [base[0] - 0.018, base[1], base[2]],
      midrib,
    )
    main.quad(
      [hub[0], hub[1] - 0.05, hub[2]],
      [hub[0], hub[1] + 0.05, hub[2]],
      [base[0], base[1] + 0.023, base[2]],
      [base[0], base[1] - 0.023, base[2]],
      midrib,
    )
    const tint = leaf.age > 0.95 ? 0x9c833e : leaf.age < 0.21 ? 0xb0ba41 : i % 2 ? 0x829630 : 0x607d33
    // The pleats radiate from the petiole, parting and drooping at the tips.
    for (let j = 0; j < 8; j++) {
      const w = j / 4 - 1
      const a = point(0.62, w),
        b = point(0.62, w + 0.25)
      const tip = point(0.95 + 0.049 * Math.cos(i + j * 2.31), w + 0.12)
      const l = leaf.brightness * (j % 2 ? 0.75 : 1)
      const p = main.vertex(a, tint, 0, 0, l),
        q = main.vertex(b, tint, 0, 0, l)
      main.triangle(main.vertex(base, tint, 0, 0, 0.55 * l), p, q)
      main.triangle(q, p, main.vertex(tip, tint, 0, 0, 1.18 * l))
      const thread = point(1, w + 0.038)
      thread[1] -= 0.24 + 0.23 * leaf.age
      tri(fine, a, point(0.66, w + 0.11), thread, tint)
    }
  }
}

// Keep a shaded crown for distant views and for the solid part of the
// shadow. Up close, let new growth form the outline above the railings.
function cypress(site: Site, sprays: Batch, x: number, z: number, h: number, r: number) {
  const y = site.ground(x, z)
  const rand = random(Math.round(h * 143))
  const { main } = site
  site.solid(x, z, 0.16)
  main.cylinder(x, y - 0.1, z, 0.14, 0.08, 1.42, 7, 0x675442, false)
  const profile = [0.23, 0.81, 0.96, 1, 0.92, 0.82, 0.63, 0.46, 0.24, 0.025]
  const step = (h - 0.68) / (profile.length - 1)
  let prev: number[] = []
  for (const [j, width] of profile.entries()) {
    const ring = []
    const t = j / (profile.length - 1)
    const cx = x + t * 0.14
    const base = y + 0.68 + step * j
    for (let i = 0; i < 9; i++) {
      const a = ((i + 0.4 * (j % 2)) * TAU) / 9
      const radius = width * r * (0.74 + 0.16 * rand())
      const p: V = [cx + radius * Math.cos(a), base + 0.13 * rand(), z + radius * Math.sin(a)]
      ring.push(main.vertex(p, 0x334d32, 0, 0, 0.54 + t * 0.53 + rand() * 0.5))
    }
    if (j) {
      for (let i = 0; i < 9; i++) {
        const k = (i + 1) % 9
        main.triangle(prev[i], ring[i], ring[k])
        main.triangle(prev[i], ring[k], prev[k])
      }
    }
    prev = ring
    if (j === profile.length - 1) continue

    // Narrow, upright sprays. Reuse the first green swatch of the court
    // planting atlas and bury each dark stem in its own ring of foliage.
    const span = r * Math.max(width, profile[j + 1])
    const n = Math.round(7 + (10 * span) / r)
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5 * rand()) * TAU) / n + j * 2.4
      const c = Math.cos(a),
        s = Math.sin(a)
      const tilt = a + 1.1 * (rand() - 0.5)
      const w = span * (0.32 + 0.23 * rand()) + 0.022
      const rise = step * (1.38 + rand() * 0.62)
      const low = base - step * (0.18 + 0.35 * rand())
      const tip = span * (1.03 + 0.29 * rand())
      const point = (side: number, top: number): V => {
        const reach = top ? tip : r * width * 0.66
        const across = side * w * (top ? 1 : 0.58)
        return [cx + reach * c - Math.sin(tilt) * across, low + rise * top, z + reach * s + Math.cos(tilt) * across]
      }
      const flip = rand() < 0.5
      sprays.quad(
        point(-1, 0),
        point(1, 0),
        point(1, 1),
        point(-1, 1),
        i % 3 ? 0xc2ded6 : 0xe3ecd8,
        flip ? -0.25 : 0.25,
        0.5,
        flip ? 0.25 : 0,
        0,
        0.36 + 0.16 * t,
        0.97 + 0.32 * t + 0.46 * rand(),
      )
    }
  }
}

// Broad, ribbed leaves on upright sheaths. Split the older edges and
// fold both halves down from the midrib as they arch over the boards.
function banana(site: Site, x: number, y: number, z: number, h: number, turn: number) {
  const { main, fine } = site
  const top = y + h * 0.48
  main.cylinder(x, y - 0.07, z, 0.039 * h, 0.025 * h, top - y + 0.08, 7, 0x76803b, false)
  for (let i = 0; i < 10; i++) {
    const a = turn + i * 2.4,
      c = Math.cos(a),
      s = Math.sin(a)
    const old = i / 9
    const tint = i < 2 ? 0x789836 : i % 2 ? 0x577a2d : 0x3e6226
    const point = (t: number, w: number): V => {
      // Wall-facing leaves grow more upright beside the glazing.
      const d = h * (0.09 + old * 0.42) * (0.6 * t + 0.4 * t * t) * (s < 0 ? 1 + s * 0.56 : 1)
      const spread = h * w * 0.064 * Math.sin(Math.PI * t) ** 0.58
      return [
        x + c * d - s * spread,
        top +
          h * (-0.25 * old ** 2 + (0.68 - 0.08 * old) * t - (0.13 + 0.52 * old) * t ** 3) -
          Math.abs(spread) * 0.4,
        z + s * d + c * spread,
      ]
    }
    for (let j = 0; j < 6; j++) {
      const t = j / 6,
        u = (j + 1) / 6
      const p = point(t, 0),
        q = point(u, 0)
      const rib: V = [p[0] + s * 0.023, p[1] + 0.009, p[2] - c * 0.023]
      tri(fine, p, rib, q, 0xb1b844)
      for (const w of [-1, 1]) {
        const start = point(t + (j && i > 3 && (i + j) % 3 ? 0.02 : 0), w),
          end = point(u, w)
        if (!j) tri(main, p, end, q, tint)
        else if (j === 5) tri(main, p, start, q, tint)
        else main.quad(p, start, end, q, tint, 1, 1, 0, 0, 0.72 + t * 0.27, 0.83 + u * 0.34)
      }
    }
  }
}

function yucca(site: Site, x: number, y: number, z: number, r: number, young = false) {
  const rand = random(Math.round(712 * x))
  const n = young ? 9 : 16
  for (let i = 0; i < n; i++) {
    const a = 2.4 * i,
      c = Math.cos(a),
      s = Math.sin(a)
    const d = (0.28 + (0.7 * i) / n) * r,
      h = (1.63 - (1.29 * i) / 16 + 0.22 * rand()) * r
    const tip: V = [x + c * d, y + h, z + s * d]
    const l = 0.097 * r
    const stem: V = [x, y, z]
    const knee: V = [x + 0.35 * d * c, y + 0.63 * h + 0.11 * r, z + 0.35 * d * s]
    const color = i % 3 ? 0x729050 : 0x91a95e
    if (young) {
      // A single folded diamond per short blade. The mature plants get
      // a separate ridge running from the stem to the tip.
      const lobe = (side: number): V => [knee[0] + s * l * side, knee[1], knee[2] - c * l * side]
      site.fine.quad(stem, lobe(1), tip, lobe(-1), color, 1, 1, 0, 0, 0.47, 1.08)
      continue
    }
    for (const side of [-1, 1]) {
      const edge: V = [knee[0] + s * l * side, knee[1] - 0.056 * r, knee[2] - c * l * side]
      site.fine.quad(stem, edge, tip, knee, color, 1, 1, 0, 0, 0.37, 1.14)
    }
  }
}

// Short arching straps beneath the citrus. A folded knee catches the sun
// above the darker sheaths. Keep their bases down in the recessed mulch.
function underplant(site: Site, y: number) {
  const { x, z, r } = pockets[1]
  const rand = random(5319)
  for (const [dx, dz, size] of [
    [-0.85, 0.19, 0.26],
    [-0.72, 0.43, 0.33],
    [-0.47, 0.37, 0.19],
    [-0.43, -0.43, 0.3],
    [-0.18, -0.65, 0.24],
    [0.58, -0.42, 0.28],
    [0.85, -0.13, 0.21],
    [0.61, 0.49, 0.19],
  ]) {
    const base: V = [x + dx, y - 0.044, z + dz]
    for (let i = 0; i < 8; i++) {
      const a = TAU * rand(),
        c = Math.cos(a),
        s = Math.sin(a)
      const reach = size * (0.41 + 0.65 * rand()),
        rise = size * (0.6 + 0.47 * rand())
      const w = 0.064 * size
      const knee: V = [base[0] + c * reach * 0.42, y + rise * 0.77, base[2] + s * reach * 0.42]
      const tip: V = [base[0] + c * reach, y + rise * (0.2 + 0.76 * rand()), base[2] + s * reach]
      const tint = i === 7 ? 0x979339 : i % 2 ? 0x728435 : 0x466830
      for (const side of [-1, 1]) {
        const edge: V = [knee[0] - side * s * w, knee[1] - w * 0.58, knee[2] + side * c * w]
        site.fine.quad(knee, base, edge, tip, tint, 1, 1, 0, 0, 0.52, 1.06)
      }
    }
  }
  // Old, peeling outer sheaths run up the lower banana stems.
  for (const [dx, dz, h] of [
    [0.14, -0.24, 3.84],
    [0.63, 0.21, 2.65],
  ]) {
    for (let j = 0; j < 8; j++) {
      const a = (TAU * j) / 8
      const at = (angle: number, d: number, lift: number): V => [
        x + dx + h * d * Math.cos(angle),
        y + lift * h,
        z + dz + h * d * Math.sin(angle),
      ]
      const top = 0.12 + 0.24 * rand()
      const tip = at(a + 0.48, 0.037 + 0.022 * rand(), top)
      const foot = at(a, 0.041, -0.012)
      site.fine.quad(
        foot,
        at(a - 0.33, 0.04, 0.04),
        tip,
        at(a + 0.46, 0.041, 0.084),
        j % 3 ? 0x889146 : 0x938257,
        1,
        1,
        0,
        0,
        0.38,
        1.1,
      )
    }
  }
  // Fallen lanceolate leaves and husks, slightly curled at the tips.
  const litter = [0x926039, 0xa77d49, 0x704729, 0x82642e, 0x585322]
  for (let i = 0; i < 76; i++) {
    const a = rand() * TAU,
      d = Math.sqrt(rand()) * (r - 0.115)
    const u = x + d * Math.cos(a),
      v = z + d * Math.sin(a)
    const l = 0.033 + 0.054 * rand(),
      b = rand() * TAU,
      c = Math.cos(b) * l,
      s = Math.sin(b) * l
    const h = y - 0.034 + rand() * 0.003
    site.fine.quad(
      [u - c, h, v - s],
      [u + s * 0.31, h + 0.006, v - c * 0.31],
      [u + c, h + 0.012, v + s],
      [u - s * 0.37, h + 0.003, v + c * 0.37],
      litter[i % 5],
      1,
      1,
      0,
      0,
      0.47,
      0.98,
    )
  }
}

export function details(site: Site, y: number) {
  const bark = new Batch()
  islandPalm(site, bark, y, -0.33, -0.22, -1.02, -0.31, 9.42, 0.39)
  islandPalm(site, bark, y, 0.24, -0.34, 0.68, -0.86, 11.53, 2.25)
  islandPalm(site, bark, y, 0.15, 0.33, 1.47, 0.94, 10.34, 4.11)

  barkLayer(site, y, bark)
  underplant(site, y)
  const sprays = new Batch()
  cypress(site, sprays, 2.53, 19.04, 5.16, 0.54)
  cypress(site, sprays, -39.87, 3.47, 6.85, 0.67)
  const p = pockets[1]
  site.solid(p.x + 0.27, p.z, 0.35)
  banana(site, p.x + 0.14, y, p.z - 0.24, 3.84, 4.52)
  banana(site, p.x + 0.63, y, p.z + 0.21, 2.65, 0.87)
  yucca(site, p.x - 0.21, y - 0.041, p.z + 0.59, 0.6)
  yucca(site, p.x + 0.34, y - 0.041, p.z + 0.72, 0.39)
  site.solid(-6.52, 27.18, 0.17)
  banana(site, -6.52, site.ground(-6.52, 27.18), 27.18, 3.68, 1.26)
  for (const [x, z, r] of [
    [-6.92, 26.82, 0.65],
    [-5.27, 26.92, 0.92],
    [1.46, 25.86, 0.83],
    [2.41, 14.96, 0.54],
    [2.33, 5.55, 0.65],
    [-4.84, -9.39, 0.58],
    [-5.73, -9.57, 0.72],
    [-29.71, 26.1, 0.64],
  ])
    yucca(site, x, site.ground(x, z), z, r)

  // A few clumps of sword leaves catch the low light below the crowns.
  for (const [x, z, dx, dz] of lights) {
    if (x > -8 || (x < -37 && z < 2) || (x < -37 && z > 24)) continue
    const u = x + dx,
      v = z + dz
    yucca(site, u, site.ground(u, v), v, 0.42 + 0.14 * Math.sin(3 * u + v), true)
  }
  return sprays
}
