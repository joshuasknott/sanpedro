import * as THREE from 'three'
import { TAU, random } from '../math.ts'
import { Batch } from '../world/batch.ts'
import type { V } from '../world/batch.ts'
import { SIZE, tiles } from './atlas.ts'
import type { Tile } from './atlas.ts'
import { crowns, palms } from './crowns.ts'
import type { Palm, Species } from './crowns.ts'

export type Level = 0 | 1 | 2

class Plant extends Batch {
  uv(p: V, tile: Tile, u: number, v: number, light = 1, color = 0xffffff) {
    const [x, y, w, h] = tiles[tile]
    return this.vertex(p, color, (x + w * u) / SIZE, 1 - (y + h * (1 - v)) / SIZE, light)
  }

  face(a: number, b: number, c: number, d: number) {
    this.triangle(a, b, c)
    this.triangle(c, d, a)
  }

  panel(a: V, b: V, c: V, d: V, tile: Tile, lower = 0.69, upper = 1, tint = 0xffffff) {
    this.face(
      this.uv(a, tile, 0, 0, lower, tint),
      this.uv(b, tile, 1, 0, lower, tint),
      this.uv(c, tile, 1, 1, upper, tint),
      this.uv(d, tile, 0, 1, upper, tint),
    )
  }

  // A ring profile with an offset axis forms the buttress, taper and collar.
  trunk(rings: V[], sides: number, tile: Tile, light = 1) {
    let prev = 0
    for (const [i, [cx, y, r]] of rings.entries()) {
      const v = (y - rings[0][1]) / (rings[rings.length - 1][1] - rings[0][1])
      let start = 0
      for (let j = 0; j <= sides; j++) {
        const a = (TAU * j) / sides
        const k = this.uv(
          [cx + Math.sin(a) * r, y, Math.cos(a) * r],
          tile,
          j / sides,
          v,
          light * (i === 0 ? 0.38 : i === 1 ? 0.69 : i === rings.length - 1 ? 0.53 : 0.97),
        )
        if (j === 0) start = k
        if (i && j) this.face(prev + j - 1, prev + j, k, k - 1)
      }
      prev = start
    }
  }

  branch(a: V, b: V, r0: number, r1: number, tint = 0xffffff, n = 4) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2]
    const radius = Math.hypot(dx, dz),
      len = Math.hypot(radius, dy)
    const ux = dz / radius,
      uz = -dx / radius
    const vary = (p: V, r: number, angle: number): V => {
      const u = r * Math.cos(angle),
        v = (r * Math.sin(angle)) / len
      return [p[0] + ux * u - uz * dy * v, p[1] - radius * v, p[2] + uz * u + ux * dy * v]
    }
    const tile = tint === 0xffffff ? 'bark' : 'plain'
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        angle = t * TAU
      const k = this.uv(vary(a, r0, angle), tile, t, 0, 0.66, tint)
      this.uv(vary(b, r1, angle), tile, t, 1, 0.94, tint)
      if (i) this.face(k - 2, k, k + 1, k - 1)
    }
  }

  // Bow the outer sprays of leaves around the branch. A smaller, pitched
  // cap closes the view from above without a flat shelf visible from below.
  crown(
    tile: Tile,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    yaw: number,
    count: number,
    light = 1,
    folded = false,
  ) {
    for (let i = 0; i < count; i++) {
      const a = yaw + (i * Math.PI) / count
      const dx = Math.cos(a) * r,
        dz = Math.sin(a) * r
      const shift = i % 2 ? 0.15 : -0.12
      if (!folded) {
        this.panel(
          [x - dx - dz * shift, y - h, z - dz + dx * shift],
          [x + dx - dz * shift, y - h, z + dz + dx * shift],
          [x + dx + dz * shift, y + h, z + dz - dx * shift],
          [x - dx + dz * shift, y + h, z - dz - dx * shift],
          tile,
          0.56 * light,
          1.13 * light,
        )
      } else {
        for (let v = -1; v <= 1; v++) {
          for (let u = -1; u <= 1; u++) {
            const span = u * (1 - Math.abs(v) * 0.16)
            const bulge = shift * (1.48 - Math.abs(u) * 2.75 - v)
            const p: V = [x + dx * span + dz * bulge, y + v * h, z + dz * span - dx * bulge]
            const k = this.uv(p, tile, (u + 1) * 0.5, (v + 1) * 0.5, (0.94 + v * 0.31) * light)
            if (u !== -1 && v !== -1) this.face(k - 4, k - 3, k, k - 1)
          }
        }
      }
    }
    const span = r * 0.75
    const up = y + h * 0.24
    if (folded) {
      const peak = this.uv([x, y + h * 0.59, z], tile, 0.5, 0.5, 1.11 * light)
      for (const [u, v] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ]) {
        this.uv([x + (2 * u - 1) * span, up, z + (1 - 2 * v) * span], tile, u, v, light)
      }
      for (let k = 0; k < 4; k++) this.triangle(peak, peak + 1 + k, peak + 1 + ((k + 1) % 4))
    } else {
      this.panel(
        [x - span, y, z + span],
        [x + span, y, z + span],
        [x + span, up, z - span],
        [x - span, up, z - span],
        tile,
        light,
        light,
      )
    }
  }
}

function palm(m: Plant, kind: Palm, level: Level) {
  const { height: h, lean, radius: r } = palms[kind]
  const fan = kind === 'fan'
  const skin = fan ? 'palm' : 'dateBark'
  const close = level === 0
  if (close) {
    m.trunk(
      [
        [0, -0.34, r * 1.34],
        [0, 0.12, r * 1.25],
        [0, 0.63, r * 1.05],
        [lean * 0.14, h * 0.31, r * 0.91],
        [lean * 0.59, h * 0.62, r * 0.82],
        [lean * 0.92, h - 1.34, r * 0.78],
        [lean, h - 0.59, r * 1.04],
        [lean, h - 0.19, r * 1.23],
        [lean, h + 0.26, r * 0.66],
      ],
      11,
      skin,
    )
    // Broken spiral of cut leaf bases around the skirt, beneath live fronds.
    for (let i = 0; i < 33; i++) {
      const a = 2.399963 * i,
        y = h - 1.15 + i * 0.033
      const scar = (angle: number, dr: number, dy: number): V => [
        lean + Math.sin(angle) * dr,
        y + dy,
        Math.cos(angle) * dr,
      ]
      const base = r * (0.87 + i * 0.009)
      const tint = i % 4 === 0 ? 0xb8925f : 0x8a6f4a
      const l = m.uv(scar(a - 0.33, base, 0), 'plain', 0, 0, 0.65, tint)
      m.uv(scar(a, base * 0.86, -0.19), 'plain', 0.5, 0, 0.45, tint)
      m.uv(scar(a + 0.33, base, 0), 'plain', 1, 0, 0.8, tint)
      m.uv(scar(a, base + 0.096, 0.19), 'plain', 0.5, 1, 1.13, tint)
      m.face(l, l + 1, l + 2, l + 3)
    }
  } else {
    m.trunk(
      [
        [0, -0.34, r * 1.15],
        [lean * 0.26, h * 0.43, r * 0.9],
        [lean, h - 1.1, r * 0.8],
        [lean, h + 0.21, r * 1.2],
      ],
      6,
      skin,
    )
  }

  for (const [i, leaf] of crowns[kind].entries()) {
    if (!close && i % 4 === 1) continue
    const tint = leaf.age > 0.88 ? 0xffdc9c : leaf.age < 0.24 ? 0xe6ffdc : i % 3 ? 0xfffdf1 : 0xe5efff
    const point = (t: number, across: number): V => {
      const [x, y, z] = leaf.point(t, across)
      return [x + lean, y + h, z]
    }
    if (fan) {
      const tip = point(0.025, 0)
      if (close) m.branch([lean, h + 0.1 - leaf.age * 0.25, 0], tip, 0.078, 0.039, 0x9b944e, 3)
      else
        m.panel(
          [lean - 0.06, h - 0.05, 0],
          [lean + 0.06, h + 0.06, 0],
          [tip[0] + 0.035, tip[1] + 0.043, tip[2]],
          [tip[0] - 0.035, tip[1] - 0.043, tip[2]],
          'plain',
          0.7,
          1,
          0x908948,
        )
    }
    const across = fan ? (close ? 8 : 3) : close ? 2 : 1
    const steps = fan ? (close ? 2 : 1) : close ? 6 : 3
    for (let j = 0; j <= steps; j++) {
      const t = fan ? (j === 0 ? 0.012 : j === steps ? 1 : 0.63) : j / steps
      for (let k = 0; k <= across; k++) {
        const u = k / across
        const light = (0.57 + Math.min(1, t * 2.4) * 0.59) * leaf.brightness
        const p = m.uv(point(t, u * 2 - 1), kind, u, j === 0 ? 0 : t, light, tint)
        if (j && k) m.face(p - across - 2, p - across - 1, p, p - 1)
      }
    }
  }
}

const forms = {
  pine: { tile: 'pine', r: 4.86, y: 7.9, h: 2.86, trunk: 0.37 },
  gum: { tile: 'carob', r: 4.01, y: 9.82, h: 5.2, trunk: 0.42 },
  carob: { tile: 'carob', r: 3.11, y: 4.76, h: 2.55, trunk: 0.245 },
  orange: { tile: 'orange', r: 1.94, y: 3.62, h: 1.78, trunk: 0.155 },
} as const

function broadleaf(m: Plant, kind: keyof typeof forms, level: Level) {
  const { tile, r, y, h, trunk } = forms[kind]
  const lean = r * 0.065
  const gum = kind === 'gum'
  const spreading = gum || kind === 'pine'
  const close = level === 0
  const rings: V[] = [
    [0, -0.33, trunk * 1.48],
    [0, 0.3, trunk * 1.13],
    [lean, y * 0.52, trunk * 0.84],
    [-lean * 0.25, y * 0.92, trunk * 0.52],
  ]
  if (!close && spreading) {
    rings[0][2] = trunk * 1.16
    rings.splice(1, 1)
  }
  m.trunk(rings, close ? 9 : 5, 'bark', gum ? 1.94 : 1)
  const size = gum ? 0.8 : 1
  m.crown(tile, 0, y, 0, r * size, h * size, 0.19, 3, gum ? 1.16 : 1, close)
  const rand = random(873)
  for (let i = 0; i < (close ? 6 : 3); i++) {
    const a = i * 2.4,
      dx = Math.sin(a),
      dz = Math.cos(a)
    // A long windward limb and a shorter, rising one break the umbrella
    // outline. Match their endpoints in both shadow-casting levels.
    if (spreading && i < 2) {
      const reach = r * (i ? 0.78 : 0.96)
      const fork: V = [lean, y * (i ? 0.55 : 0.46), 0]
      const elbow: V = [lean + dx * reach * 0.47 + dz * 0.28, y * (i ? 0.79 : 0.65), dz * reach * 0.51]
      const tip: V = [reach * dx, y + h * (i ? 0.22 : -0.36), reach * dz]
      const span = r * (i ? 0.44 : 0.39)
      const depth = h * (gum ? 0.46 : 0.37)
      if (close) {
        m.branch(fork, elbow, trunk * 0.57, trunk * 0.3)
        m.branch(elbow, tip, trunk * 0.32, trunk * 0.065)
        const spur: V = [tip[0] * 0.76 - dz * span, tip[1] + depth * 0.27, tip[2] * 0.76 + dx * span]
        m.branch(elbow, spur, trunk * 0.22, trunk * 0.05, 0xffffff, 3)
        m.crown(tile, ...spur, span * 0.66, depth * 0.73, a + 0.6, 2, 0.97)
      } else {
        m.branch(fork, tip, trunk * 0.46, trunk * 0.09, 0xffffff, 3)
      }
      m.crown(tile, ...tip, span, depth, a + 0.32, 2, gum ? 1.19 : 1.05, close)
      continue
    }
    const reach = r * ((gum ? 0.59 : 0.44) + rand() * 0.19)
    const top = y + h * (rand() * (gum ? 1.18 : 0.69) - (gum ? 0.56 : 0.42))
    const b: V = [reach * dx, top, reach * dz]
    const fork: V = [lean, y * (0.46 + rand() * 0.18), 0]
    if (close) {
      const elbow: V = [b[0] * 0.61, y * 0.72 + rand() * 0.27, b[2] * 0.53]
      m.branch(fork, elbow, trunk * 0.52, trunk * 0.31)
      m.branch(elbow, b, trunk * 0.32, trunk * 0.095)
      m.crown(
        tile,
        b[0],
        b[1],
        b[2],
        r * 0.51,
        h * (gum ? 0.52 : 0.66),
        a,
        2,
        (gum ? 1.11 : 0.89) + rand() * 0.23,
        true,
      )
    } else m.branch(fork, b, trunk * 0.43, trunk * 0.17, 0xffffff, 3)
  }
}

/** Two camera-facing quads beyond the shadow range. The trunk keeps both
 * endpoints fixed. Only the crown turns upwards when the camera climbs. */
function distant(kind: Species) {
  const m = new Plant()
  const axis: number[] = [],
    overhead: number[] = []
  function card(cx: number, y: number, r: number, h: number, trunk: number, skin: Tile, side: Tile, top: Tile) {
    m.panel(
      [-trunk, -0.34, 0],
      [trunk, -0.34, 0],
      [cx + trunk * 0.77, y, 0],
      [cx - trunk * 0.77, y, 0],
      skin,
      0.54,
      0.72,
    )
    m.panel([cx - r, y - h, 0], [cx + r, y - h, 0], [cx + r, y + h, 0], [cx - r, y + h, 0], side, 0.61, 1.05)
    axis.push(0, -0.34, 0, -0.34, cx, y, cx, y)
    for (let i = 0; i < 4; i++) axis.push(cx, y)
    for (const tile of [skin, top]) {
      const [u, v, w, height] = tiles[tile]
      for (const [s, t] of [
        [0, 1],
        [1, 1],
        [1, 0],
        [0, 0],
      ])
        overhead.push((u + s * w) / SIZE, 1 - (v + t * height) / SIZE)
    }
  }
  if (kind === 'fan' || kind === 'date') {
    const p = palms[kind]
    const fan = kind === 'fan'
    card(
      p.lean,
      p.height,
      p.spread,
      p.spread,
      p.radius,
      fan ? 'palm' : 'dateBark',
      fan ? 'fanSide' : 'dateSide',
      fan ? 'fanTop' : 'dateTop',
    )
  } else if (kind in forms) {
    const { y, r, h, trunk, tile } = forms[kind as keyof typeof forms]
    card(0, y, r, h, trunk, 'bark', tile, tile)
  }
  const g = m.build()
  g.name = kind + ' · 2'
  g.setAttribute('treeAxis', new THREE.Float32BufferAttribute(axis, 2))
  g.setAttribute('treeOverhead', new THREE.Float32BufferAttribute(overhead, 2))
  for (let i = 0; i < 8; i++)
    g.attributes.normal.setXYZ(i, i % 4 === 0 || i % 4 === 3 ? -0.34 : 0.34, i < 4 ? 0.46 : 0.94, 0.23)
  return g
}

function shrubTile(kind: 'hedge' | 'oleander' | 'bougainvillea') {
  return kind === 'hedge' ? 'oleander' : kind === 'oleander' ? 'blossom' : kind
}

// Bake one byte per shared near vertex on first use. The live leaf tile
// excludes bark, cut bases, limbs and fan stems. Its V follows the midrib.
export function addFlex(g: THREE.BufferGeometry, kind: Species) {
  if (g.hasAttribute('treeFlex')) return
  const palm = kind === 'date' || kind === 'fan'
  const shrub = kind === 'hedge' || kind === 'oleander' || kind === 'bougainvillea'
  const tile = palm ? kind : shrub ? shrubTile(kind) : forms[kind].tile
  const [x, y, w, h] = tiles[tile]
  const uv = g.attributes.uv
  const flex = new Uint8Array(uv.count)
  for (let i = 0; i < uv.count; i++) {
    const u = (uv.getX(i) * SIZE - x) / w
    const v = 1 - ((1 - uv.getY(i)) * SIZE - y) / h
    if (u < 0 || u > 1 || v < 0 || v > 1) continue
    // Pin frond roots and the centre of folded sprays. Shelter low leaves.
    const edge = Math.max(Math.abs(2 * u - 1), Math.abs(2 * v - 1))
    const weight = palm ? v * v : shrub ? edge * v * 0.31 : edge * (0.26 + 0.32 * v)
    flex[i] = Math.round(255 * weight)
  }
  g.setAttribute('treeFlex', new THREE.Uint8BufferAttribute(flex, 1, true))
}

export function geometry(kind: Species, level: Level) {
  if (level === 2 && (kind === 'date' || kind === 'fan' || kind in forms)) return distant(kind)
  const m = new Plant()
  if (kind === 'date' || kind === 'fan') palm(m, kind, level)
  else if (kind === 'oleander' || kind === 'bougainvillea' || kind === 'hedge') {
    const tile = shrubTile(kind)
    const h = kind === 'hedge' ? 0.44 : kind === 'oleander' ? 0.85 : 1.25
    m.crown(tile, 0, h * 0.79, 0, 1.15, h * 1.22, 0, level === 0 ? 3 : 2, 1, level === 0)
    if (level === 0) {
      // A higher shoulder on one side, trailing sprays on the other. Use
      // light, unfolded outer leaves around the folded core in dense beds.
      m.crown(tile, 0.52, h * 0.77, 0.15, 0.72, h * 1.14, 0.55, 2, 1.06, kind !== 'hedge')
      m.crown(tile, -0.55, h * 0.51, -0.23, 0.67, h * 0.84, 1.1, 2, 0.86)
    }
  } else broadleaf(m, kind, level)
  const g = m.build()
  g.name = kind + ' · ' + level
  return g
}
