import type { Site } from '../heritage/site.ts'
import type { Batch, V } from '../world/batch.ts'

type Rand = () => number

// Keep a continuous skin around the bends. Carry one transverse axis up
// the branch so a steep turn doesn't flip the next ring over the last.
function limb(batch: Batch, path: V[], girth: number[], turn: number) {
  const last = path.length - 1
  const dx = path[last][0] - path[0][0],
    dz = path[last][2] - path[0][2]
  const span = Math.hypot(dx, dz)
  const c = dx / span,
    s = dz / span
  let prev = 0
  for (let j = 0; j < last; j++) {
    const [x, y, z] = path[j]
    const a = path[Math.max(0, j - 1)],
      b = path[j + 1]
    const slope = ((b[0] - a[0]) * c + (b[2] - a[2]) * s) / (b[1] - a[1])
    const scale = girth[j] / Math.hypot(1, slope)
    let start = 0
    for (let k = 0; k < 3; k++) {
      const angle = turn + (k * Math.PI * 2) / 3 + j * 0.12
      const across = Math.cos(angle) * girth[j]
      const along = Math.sin(angle) * scale
      const p: V = [x - s * across + c * along, y - slope * along, z + c * across + s * along]
      const grain = 0.86 + 0.16 * Math.sin(turn + 2.7 * k + 0.74 * j)
      const id = batch.vertex(p, j ? 0x78644e : 0x504537, 0, 0, grain)
      if (!k) start = id
    }
    if (j) {
      for (let k = 0; k < 3; k++) {
        const next = (k + 1) % 3
        batch.triangle(prev + k, prev + next, start + next)
        batch.triangle(prev + k, start + next, start + k)
      }
    }
    prev = start
  }
  const tip = batch.vertex(path[last], 0x877449)
  for (let k = 0; k < 3; k++) batch.triangle(prev + k, prev + ((k + 1) % 3), tip)
}

// A bougainvillea climbs the shaded return beside the narrower gate.
// Carry a low red branch down over the soil, with a taller broken spray
// against the white wall. Reuse the scarlet and green entry-bed swatches.
export function westVine(site: Site, sprays: Batch, rand: Rand) {
  const y = site.ground(-37.86, -9.96)
  const root: V = [-37.86, y - 0.02, -9.96]
  const fork: V = [-37.68, y + 0.66, -9.82]
  const bend: V = [-37.76, y + 1.49, -9.91]
  const tip: V = [-37.57, y + 2.28, -9.93]
  const lower: V = [-37.21, y + 1.02, -9.86]
  const arm: V = [-36.98, y + 1.8, -9.91]
  limb(site.fine, [root, fork, bend, tip], [0.04, 0.028, 0.019], 0.45)
  limb(site.fine, [fork, lower, [-36.96, y + 1.18, -9.89]], [0.024, 0.016], 1.61)
  limb(site.fine, [bend, arm, [-36.51, y + 2.07, -9.95]], [0.018, 0.011], 2.82)
  // Tufts tilt outwards, with a few pendant clusters on the lower leader.
  for (const [x, h, z, rise, span] of [
    [-37.83, 0.02, -9.97, 0.57, 0.52],
    [-37.46, 0.04, -9.87, 0.61, 0.57],
    [-37.14, 0.02, -9.77, 0.39, 0.48],
    [-36.77, 0.02, -9.92, 0.68, 0.6],
    [-37.51, 0.57, -9.96, 0.61, 0.67],
    [-37.49, 0.93, -9.92, 0.78, 0.6],
    [-37.05, 1.13, -9.96, 0.64, 0.67],
    [-37.36, 1.42, -9.88, -0.66, 0.62],
    [-37.37, 1.56, -9.93, 0.66, 0.68],
    [-37.64, 2.08, -9.86, -0.736, 0.43],
    [-37.72, 0.43, -9.89, 0.54, 0.46],
    [-37.61, 0.74, -9.81, 0.53, 0.57],
    [-37.28, 1.02, -9.84, -0.77, 0.42],
    [-37.14, 1.07, -9.88, 0.43, 0.59],
    [-37.69, 1.16, -9.92, 0.68, 0.65],
    [-37.75, 1.56, -9.87, -0.49, 0.54],
    [-37.73, 1.63, -9.96, 0.61, 0.57],
    [-37.59, 2.06, -9.96, 0.62, 0.54],
    [-37.33, 1.69, -9.9, 0.51, 0.56],
    [-36.98, 1.82, -9.84, -0.46, 0.41],
    [-36.83, 1.91, -9.96, 0.52, 0.64],
    [-36.51, 2.07, -9.95, 0.39, 0.49],
  ]) {
    const spin = rand() * 2.14
    for (let i = 0; i < 4; i++) {
      const a = spin + i * 2.4,
        c = Math.cos(a),
        s = Math.sin(a)
      const width = span * (0.37 + 0.21 * rand())
      const lift = rise * (0.82 + 0.39 * rand())
      const reach = span * (0.11 + 0.41 * rand())
      const point = (u: number, t: number): V => [
        x + c * reach * t - s * width * u + (x < -37.72 ? 0.07 : 0),
        y + h + lift * t + 0.117 * c * u,
        z + (s * reach * t + c * width * u) * 0.61,
      ]
      const flower = h > 0.35 && (i < 2 || (i === 2 && rise < 0))
      const mirror = i % 2
      sprays.quad(
        point(-0.88, 0),
        point(0.88, 0),
        point(1, 1),
        point(-1, 1),
        flower ? 0xffb2b0 : 0xcbe6e3,
        mirror ? -0.25 : 0.25,
        0.5,
        (Number(flower) + mirror) * 0.25,
        0,
        0.58,
        flower ? 1.43 + 0.79 * rand() : 1.21,
      )
    }
  }
}

// Root four irregular leaders in the leaning citrus and carob trunks.
// Each carries a thinner side shoot at its second bend. Keep two random
// samples per arm followed by its two sprays, as in the rest of the court.
export function branches(site: Site, sprays: Batch, x: number, z: number, rand: Rand) {
  const ground = site.ground(x, z)
  const carob = z < -6
  // Height above soil, lateral and depth offsets of leader and offshoot.
  const forks = [
    [0.38, -0.59, 0.16, -0.12, -0.157],
    // The citrus forks back over the bed, away from the corner path.
    carob ? [0.67, 0.63, -0.23, 0.44, 0.28] : [0.67, -0.71, 0.42, -0.73, 0.09],
    [1.29, -0.96, carob ? 0.09 : 0.19, -0.42, 0.39],
    [1.74, 0.23, 0.33, -0.58, 0.034],
  ]
  for (const [i, [h, dx, dz, sx, sz]] of forks.entries()) {
    const turn = i * 2.4 + x
    const y = ground + h
    const root: V = [x + h * (carob ? -0.046 : 0.007), y, z + h * (carob ? 0.031 : 0.024)]
    const spread = 0.84 + rand() * 0.28
    const rise = 0.95 + rand() * 0.39
    const swing = Math.sin(turn) * 0.11
    const joint: V = [x + dx * 0.39, y + rise * 0.49, z + dz * 0.48 + swing]
    const end: V = [x + dx * spread, y + rise, z + dz]
    const shoulder: V = [root[0] + dx * 0.16, y + rise * 0.21, root[2] + dz * 0.12 + swing * 0.68]
    const wrist: V = [x + dx * spread * 0.81, y + rise * 0.77 + swing, z + dz * 0.85 + swing * 0.29]
    const r = (carob ? 0.059 : 0.037) * (1.07 - i * 0.084)
    limb(site.fine, [root, shoulder, joint, wrist, end], [r, r * 0.74, r * 0.53, r * 0.3], turn)
    leafCluster(sprays, joint, turn, rand)
    leafCluster(sprays, end, turn + 0.91, rand)

    const bud: V = [x + sx * (0.79 + rand() * 0.34), joint[1] + 0.52 + rand() * 0.37, z + sz]
    const elbow: V = [(joint[0] + bud[0]) * 0.5 - swing, joint[1] + 0.29, joint[2] * 0.32 + bud[2] * 0.68]
    limb(site.fine, [joint, elbow, bud], [r * 0.24, r * 0.2], turn + 1.74)
    leafCluster(sprays, elbow, turn + 2.4, rand)
    leafCluster(sprays, bud, turn + 3.31, rand)
  }
}

// Two different hands of leaves share the original 64 x 128 patch. Keep
// colour in the transparent margins so distant leaf edges don't turn black.
export function leafSwatch(pixels: Uint8ClampedArray, rand: Rand) {
  const phase = rand() * 6.28
  for (const row of [0, 1]) {
    const paint = (x: number, y: number, r: number, g: number, b: number, a = 255) => {
      pixels.set([r, g, b, a], ((128 + 64 * row + y) * 256 + 128 + x) * 4)
    }
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) paint(x, y, 72, 97, 51, 0)
    }
    // Alternating pairs follow the rachis, with a terminal leaf instead
    // of five blades all emerging from a single point. The stem texel at
    // (32, 6) also supplies the geometry that connects the spray to its twig.
    const axis = (y: number) => 31.5 + (row ? 3 : -3) * Math.sin(Math.max(0, y - 8) * 0.082)
    for (let y = 2; y < 49; y++) {
      const x = Math.floor(axis(y))
      paint(x, y, 72, 79, 38)
      paint(x + 1, y, 118, 121, 62)
    }
    // Endpoints in the swatch, measured from the base of the spray.
    const tips = row
      ? [
          [11, 13, 25],
          [11, 51, 21],
          [19, 4, 32],
          [20, 59, 35],
          [30, 12, 47],
          [30, 57, 48],
          [38, 19, 57],
          [39, 46, 59],
          [44, 30, 62],
        ]
      : [
          [10, 9, 25],
          [9, 50, 26],
          [19, 4, 40],
          [21, 59, 38],
          [32, 11, 54],
          [31, 53, 55],
          [37, 35, 61],
        ]
    for (const [j, [root, tipX, tipY]] of tips.entries()) {
      const stem = axis(root)
      const dx = tipX - stem,
        dy = tipY - root
      const length = Math.hypot(dx, dy)
      const tone = 0.74 + 0.37 * rand()
      const radius = (row ? 4.7 : 5.5) + 1.2 * rand()
      const bend = Math.sin(phase + j * 1.9 + row)
      for (let y = Math.max(2, root - 5); y < Math.min(62, tipY + 5); y++) {
        for (let x = 2; x < 62; x++) {
          const t = ((x - stem) * dx + (y - root) * dy) / (length * length)
          if (t < 0 || t > 1) continue
          const width = 0.6 + radius * Math.sin(Math.PI * t ** 1.15) ** 0.73
          const cross = ((x - stem) * dy - (y - root) * dx) / length - bend * 2.3 * Math.sin(Math.PI * t)
          if (Math.abs(cross) > width) continue
          const side = cross / width
          const vein = Math.max(0, 1 - Math.abs(cross)) * (1 - t)
          const ribs = Math.sin(t * 42 - 4.8 * Math.abs(side))
          const across = side - bend * 0.49 + 0.13 * ribs
          const along = t - 0.52 + 0.18 * Math.cos(phase + j * 2.1)
          const sheen = Math.exp(-5 * across * across - 24 * along * along) * (0.72 + 0.47 * bend)
          const shade = tone * (1.06 + 0.18 * side + 0.065 * ribs - 0.38 * (1 - t) ** 2)
          paint(
            x,
            y,
            75 * shade + 42 * vein + 51 * sheen,
            109 * shade + 35 * vein + 54 * sheen,
            46 * shade + 72 * sheen,
          )
        }
      }
    }
  }
}

// Two sprays on each fork, with the longer shoots reaching out from
// under the carob towards the court. Each pair of fans uses nine samples.
export function leafCluster(batch: Batch, origin: V, turn: number, rand: Rand, height = 0, front = -0.09) {
  const [x, y, z] = origin
  const roadside = z < -6
  for (const sign of [-1, 1]) {
    const outer = roadside && !height && sign === 1
    const angle = turn + sign * 1.38
    const reach = outer ? 0.82 + rand() * 0.31 : 0.18 + rand() * 0.34
    const dx = Math.cos(angle) * (outer ? 0.51 : reach)
    const dz = outer ? reach : Math.sin(angle) * reach * 0.63
    const rise = height ? height * (0.76 + rand() * 0.29) : 0.38 * rand() - 0.12
    const stem = 0.009 + 0.006 * rand()
    // Let one spray drape across the near side of the citrus, the other
    // turn back towards the glass. Stay behind the curved kerb below.
    const depth = roadside
      ? Math.max(-10.045, z + dz)
      : Math.max(-0.66, -0.497 - 0.127 * sign + 0.33 * (z + 0.74 + dz))
    const base: V = [x + dx, y + rise, depth]
    const width = stem / Math.hypot(dx, depth - z)
    const side = (p: V, w: number): V => [
      p[0] + (depth - z) * width * w,
      p[1] + w * stem * 0.49,
      p[2] - dx * width * w,
    ]
    // Sample the solid centre of the petiole, in the same cutout draw.
    batch.quad(
      side(origin, 1),
      side(origin, -1),
      side(base, -0.57),
      side(base, 0.57),
      0xd8b886,
      0,
      0,
      160.5 / 256,
      134.5 / 256,
      0.56,
      0.91,
    )
    for (const hand of [-1, 1]) {
      const a = (outer ? 1.66 + 0.51 * Math.cos(turn) : angle) + hand * 0.98
      const c = Math.cos(a),
        s = Math.sin(a)
      const size = (roadside && !height ? 0.54 : 0.41) + 0.22 * rand()
      const drop = 0.25 + 0.45 * rand()
      const value = 0.98 + 0.41 * rand()
      const roll = Math.sin(a * 2.32 + turn)
      const v = sign === hand ? 130 : 194
      const vertex = (u: number, t: number, light: number) => {
        const w = size * u * (0.444 + 0.05 * roll)
        const d = size * (t === 1 ? 0.75 : 1.08 * t)
        const h = t === 1 ? -drop : t * (0.34 - 0.21 * Math.abs(u))
        const twist = w * roll * (0.29 + 0.34 * t)
        const offset = s * d + c * w
        const px = base[0] + c * d - s * w
        const border = roadside ? 10.12 : 0.68 + 0.33 * Math.max(0, px + 1.57)
        const room = offset > 0 ? front - depth : depth + border
        const p: V = [px, base[1] + h * size + twist, depth + offset * Math.min(1, room / size)]
        return batch.vertex(
          p,
          hand > 0 ? 0xe4f3ff : 0xfff9d7,
          (160 + 30 * hand * u) / 256,
          (v + 60 * t) / 256,
          light * value,
        )
      }
      const root = vertex(0, 0, 0.58)
      const l = vertex(-1, 0.39, 0.9),
        ridge = vertex(0, 0.39, 1.19),
        r = vertex(1, 0.39, 1.01)
      const left = vertex(-1, 1, 0.81),
        right = vertex(1, 1, 0.93)
      batch.triangle(root, ridge, l)
      batch.triangle(root, r, ridge)
      batch.triangle(l, ridge, left)
      batch.triangle(left, ridge, right)
      batch.triangle(ridge, r, right)
    }
  }
}
