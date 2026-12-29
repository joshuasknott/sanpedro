import * as THREE from 'three'
import { clamp, TAU, random } from '../math.ts'
import { Batch } from '../world/batch.ts'
import type { V } from '../world/batch.ts'
import { SIZE, sprayTile, tiles } from './atlas.ts'
import type { Rect, Tile } from './atlas.ts'
import { crowns, limbs, palms, leaders } from './crowns.ts'
import type { Broadleaf, Palm, Species } from './crowns.ts'

export type Level = 0 | 1 | 2

const transmission: Partial<Record<Tile, number>> = { date: 62, fan: 89, pine: 54, gum: 82, orange: 73, carob: 71 }

type BarkNode = { point: V; growth: V; shade: number; index: number }
type Joint = [point: V, radius: number, growth?: V]

class Plant extends Batch {
  // Local displacement at full growth, in metres. A whole tuft and the
  // end of its supporting branch use the same vector, even across LODs.
  growth: V = [0, 0, 0]
  private shape: number[] = []
  private barkLight = 1
  private wraps = new Map<number, number[]>()
  private leafNormals: [number, number, number, number][] = []

  uv(
    p: V,
    tile: Tile,
    u: number,
    v: number,
    light = 1,
    color = 0xffffff,
    growth = this.growth,
    region: Rect = tiles[tile],
    exposure = 1,
  ) {
    const [x, y, w, h] = region
    this.shape.push(
      Math.round(127 * growth[0]),
      Math.round(127 * growth[1]),
      Math.round(127 * growth[2]),
      Math.round((transmission[tile] ?? 0) * exposure),
    )
    return this.vertex(p, color, (x + w * u) / SIZE, 1 - (y + h * (1 - v)) / SIZE, light)
  }

  // A trunk seam can meet one or two limb seams at the same point.
  private seam(index: number, copy: number) {
    const group = this.wraps.get(index)
    if (group) group.push(copy)
    else this.wraps.set(index, [index, copy])
  }

  canopy(shrub: boolean) {
    const g = this.build()
    // Save the true plane before rounding the normals for lighting. Zero
    // marks solid wood and palms which don't use the spray mask.
    const plane = new THREE.Int8BufferAttribute(g.attributes.position.count * 3, 3, true)
    const normal = g.attributes.normal
    if (shrub) {
      for (let i = 0; i < normal.count; i++) plane.setXYZ(i, normal.getX(i), normal.getY(i), normal.getZ(i))
    }
    const n = new THREE.Vector3()
    for (const group of this.wraps.values()) {
      n.set(0, 0, 0)
      for (const i of group) {
        n.x += normal.getX(i)
        n.y += normal.getY(i)
        n.z += normal.getZ(i)
      }
      n.normalize()
      for (const i of group) normal.setXYZ(i, n.x, n.y, n.z)
    }
    for (const [index, x, y, z] of this.leafNormals) {
      plane.setXYZ(index, normal.getX(index), normal.getY(index), normal.getZ(index))
      const scale = 1 / Math.hypot(x, y, z)
      normal.setXYZ(index, x * scale, y * scale, z * scale)
    }
    g.setAttribute('treePlane', plane)
    g.setAttribute('treeShape', new THREE.Int8BufferAttribute(this.shape, 4, true))
    return g
  }

  face(a: number, b: number, c: number, d: number) {
    this.triangle(a, b, c)
    this.triangle(c, d, a)
  }

  panel(a: V, b: V, c: V, d: V, tile: Tile, lower = 0.69, upper = 1, tint = 0xffffff, region: Rect = tiles[tile]) {
    this.face(
      this.uv(a, tile, 0, 0, lower, tint, this.growth, region),
      this.uv(b, tile, 1, 0, lower, tint, this.growth, region),
      this.uv(c, tile, 1, 1, upper, tint, this.growth, region),
      this.uv(d, tile, 0, 1, upper, tint, this.growth, region),
    )
  }

  // Carry the same root flutes up the trunk, fading them into the thin
  // leader. The profile is closed even where the bark texture wraps.
  trunk(rings: V[], sides: number, tile: Tile, light = 1) {
    this.barkLight = light
    const tree = tile === 'bark'
    let prev = 0
    for (const [i, [cx, y, r]] of rings.entries()) {
      const h = (y - rings[0][1]) / (rings[rings.length - 1][1] - rings[0][1])
      const v = tree ? h * (0.78 + 0.22 * h) : h
      let start = 0
      for (let j = 0; j <= sides; j++) {
        const a = (TAU * (j % sides)) / sides
        const rib = tree ? Math.cos(3 * a + h) * 0.69 + 0.31 * Math.sin(a * 2) : 0
        const radius = r * (1 + rib * (0.06 + 0.22 * Math.max(0, 1 - h * 5)))
        const angle = a + (tree ? 0.23 * h : 0)
        const shade = i === 0 ? 0.38 : i === 1 ? 0.69 : i === rings.length - 1 ? 0.53 : 0.97
        const k = this.uv(
          [cx + Math.sin(angle) * radius, y, Math.cos(angle) * radius],
          tile,
          j / sides,
          v,
          light * shade * (1 + rib * 0.14),
        )
        if (j === 0) start = k
        if (i && j) this.face(prev + j - 1, prev + j, k, k - 1)
      }
      this.seam(start, start + sides)
      prev = start
    }
  }

  // Leave two adjacent panels open at each fork. The six points around
  // each opening become the limb's first ring, with a separate bark unwrap.
  forkedTrunk(kind: keyof typeof forms, lean: number) {
    const { y, trunk } = forms[kind]
    const gum = kind === 'gum',
      pine = kind === 'pine'
    const phase = pine ? 0.02 : kind === 'carob' ? 0.64 : 0.29
    // Sector at the centre of each limb, in ascending order on the stem.
    const forks = pine ? [0, 4, 2, 4] : gum ? [0, 4, 2, 0] : [0, 3, 1, 4]
    this.barkLight = gum ? 1.78 : 1
    // Height, two axes of sweep, radius and variation across instances.
    // The foot stays fixed. Above it the bole bends back under the leader.
    const profile = [
      [-0.33, 0, 0, 1.48, 0],
      [0.24, 0, 0, 1.09, 0],
      [y * 0.21, 0.1, -0.05, 0.93, 0.08],
      [y * 0.365 + (kind === 'orange' ? 0.12 : 0), 0.49, -0.1, 0.89, 0.23],
      [y * 0.487, 0.94, 0.05, 0.85, 0.23],
      [y * 0.59, 0.62, 0.17, 0.76, -0.11],
      [y * 0.682, 0.31, 0.06, 0.68, -0.26],
      [y * 0.77, 0.15, -0.06, 0.54, -0.13],
    ]
    const sockets: BarkNode[][] = []
    let prev: BarkNode[] = []
    for (const [i, [height, x, z, radius, sway]] of profile.entries()) {
      const row: BarkNode[] = []
      const fork = forks[i - 4]
      const growth: V = [-0.21 * sway * trunk, 0, sway * trunk]
      const rib = 0.095 + 0.17 * Math.max(0, 1 - height / (y * 0.27))
      const t = (height + 0.33) / (y + 0.33)
      for (let j = 0; j <= 6; j++) {
        const k = j % 6
        const angle = phase + (k * TAU) / 6 + (0.35 * height) / y
        const flute = 0.69 * Math.cos(3 * angle + 0.48) + 0.31 * Math.sin(2 * angle)
        const crotch = k === fork
        const width = trunk * radius * (1 + rib * flute) * (crotch ? 0.86 : 1)
        const rise =
          i < 2 ? 0 : trunk * (0.15 * Math.cos(2 * angle + i * 0.49) + 0.08 * flute - (crotch ? 0.06 : 0))
        const point: V = [lean * x + Math.sin(angle) * width, height + rise, trunk * z + Math.cos(angle) * width]
        const shade =
          this.barkLight * (i === 0 ? 0.38 : i === 1 ? 0.74 : i === 7 ? 0.78 : 0.99) * (1 + 0.16 * flute)
        const index = this.uv(point, 'bark', j / 6, t * (0.78 + 0.22 * t), shade, 0xffffff, growth)
        row.push({ point, growth, shade, index })
        if (i && j && k !== fork && j - 1 !== fork) this.face(prev[j - 1].index, prev[j].index, index, index - 1)
      }
      this.seam(row[0].index, row[6].index)
      if (fork !== undefined) {
        const left = (fork + 5) % 6,
          right = (fork + 1) % 6
        sockets.push([prev[fork], prev[right], row[right], row[fork], row[left], prev[left]])
      }
      prev = row
    }
    const tip = this.uv([-lean * 0.35, y, 0], 'bark', 0.5, 1, 0.53 * this.barkLight)
    for (let j = 0; j < 6; j++) this.triangle(prev[j].index, prev[j + 1].index, tip)
    return sockets
  }

  // Keep one ring at each bend. Carry the previous ring's side axis
  // along the curve so the bark follows the limb without twisting at a fork.
  branch(path: Joint[], tint = 0xffffff, socket?: BarkNode[]) {
    const sides = 3
    const [a] = path[0],
      [b] = path[1]
    const side = new THREE.Vector3(b[2] - a[2], 0, a[0] - b[0])
    const axis = new THREE.Vector3(),
      cross = new THREE.Vector3()
    const tile = tint === 0xffffff ? 'bark' : 'plain'
    const last = path.length - 1
    let prev = 0
    for (const [i, [p, radius, growth = this.growth]] of path.entries()) {
      if (socket && !i) {
        for (let j = 0; j <= 6; j++) {
          const node = socket[j % 6]
          // Smooth the lower collar into the stem. Keep a dark crease
          // where the upper side turns sharply back toward the trunk.
          const crease = j === 3
          const copy = this.uv(node.point, 'bark', j / 6, 0, node.shade * (crease ? 0.55 : 1), tint, node.growth)
          if (j < 2 || j > 4) this.seam(node.index, copy)
          if (!j) prev = copy
        }
        continue
      }
      if (!radius) {
        const tip = this.uv(p, tile, 0.5, 1, 0.94 * this.barkLight, tint, growth)
        for (let j = 0; j < sides; j++) this.triangle(prev + j, prev + j + 1, tip)
        return
      }
      const from = path[Math.max(i - 1, 0)][0],
        to = path[Math.min(i + 1, last)][0]
      axis.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize()
      cross.crossVectors(axis, side).normalize()
      side.crossVectors(cross, axis)
      const t = socket && last === 4 ? [0, 0.17, 0.46, 0.74, 1][i] : i / last
      let start = 0
      for (let j = 0; j <= sides; j++) {
        const angle = (TAU * (j % sides)) / sides - (socket ? Math.PI / 2 : 0)
        const u = radius * Math.cos(angle),
          v = radius * Math.sin(angle)
        const point: V = [
          p[0] + side.x * u + cross.x * v,
          p[1] + side.y * u + cross.y * v,
          p[2] + side.z * u + cross.z * v,
        ]
        // Beneath the fork the wood is sheltered. Pick out the upper
        // ridge where the branch leaves the collar and enters the crown.
        const ridge = (point[1] - p[1]) / radius
        const light = (socket ? 0.91 - 0.26 * t : 0.74 - 0.17 * t) * (1 + 0.19 * ridge)
        const k = this.uv(point, tile, j / sides, t, light * this.barkLight, tint, growth)
        if (!j) start = k
        else if (socket && i === 1) {
          // Join the six-sided crotch to the narrower triangular branch.
          const mid = prev + 2 * j - 1
          this.triangle(mid - 1, mid, k - 1)
          this.triangle(mid, k, k - 1)
          this.triangle(mid, mid + 1, k)
        } else if (i) this.face(prev + j - 1, prev + j, k, k - 1)
      }
      if (tile === 'bark') this.seam(start, start + sides)
      prev = start
    }
  }

  // The leaf mass is borne by the fork. Splay distinct sprays around it,
  // staggering their outer edges and letting a little sky through between
  // them. Middle distance retains the same two strongest axes per fork.
  bough(
    tile: Broadleaf,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    yaw: number,
    light: number,
    close: boolean,
    seed: number,
    sprays?: number,
  ) {
    const rand = random(4303 + 3721 * seed)
    const pine = tile === 'pine',
      gum = tile === 'gum',
      leader = seed === 0
    const compact = !pine && !gum
    const form = forms[tile]
    const core = leader ? (compact ? 3 : 4) : 2
    const count = sprays ?? (close ? (leader ? 7 : 5) : core)
    for (let i = 0; i < count; i++) {
      const outer = close && i >= 2
      const cap = i === 2
      const a = yaw + i * (outer ? 2.39 : 1.52) + rand() * 0.46
      const tilt = cap ? 0.92 + rand() * 0.36 : (rand() - 0.45) * (outer ? 1.26 : 0.67) + (pine ? 0.1 : 0)
      const dx = Math.cos(a),
        dz = Math.sin(a)
      const sin = Math.sin(tilt),
        cos = Math.cos(tilt)
      const scale = outer ? 0.53 + rand() * 0.14 : !close && !leader && compact && i ? 0.64 : 1
      const width = r * scale * (close && !outer ? 0.96 : 1)
      const height = cap ? r * (outer ? 0.6 : 0.67) : h * (outer ? scale : close ? 0.9 : 1)
      let reach = r * (cap ? 0.06 : outer ? 0.54 + rand() * 0.14 : 0.08)
      let rise = h * (cap ? 0.5 : (rand() - 0.5) * (outer ? 1.03 : 0.21))
      // Tuck the highest outlying pine sprays back into the supporting
      // bough. Leave the leader, cap and lower silhouette in place.
      if (pine && !leader && !cap && y > forms.pine.y && rise > h * 0.3) {
        reach *= 0.55
        rise *= 0.55
      }
      const cant = (rand() - 0.5) * 0.44
      const lightness = light * (0.92 + 0.19 * rand())
      const region = sprayTile(tile, 1 + ((i + seed) % 3))
      const mirror = (seed + i) % 2 ? -1 : 1
      const point = (u: number, v: number) => {
        const along = u * width
        const up = height * (v + u * cant)
        const out = reach - sin * up
        const p: V = [x + dx * along - dz * out, y + rise + up * cos, z + dz * along + dx * out]
        // Round the lighting around the supporting branch, independent of
        // which way each card faces. Inward tips sit under the next bough.
        const sx = (p[0] - x) / r,
          sy = (p[1] - y) / h,
          sz = (p[2] - z) / r
        const outward = (sx * x + sz * z) / form.r
        const sky = clamp(0.46 + sy * 0.29 + outward * 0.35 + (outer ? 0.09 : 0))
        const tint = pine
          ? v > 0
            ? 0xd2d8c9
            : 0xc2cfd7
          : gum
            ? v > 0
              ? 0xebefd9
              : 0xd6e6ef
            : v > 0
              ? 0xfff5dd
              : 0xd7e4ed
        const index = this.uv(
          p,
          tile,
          (1 + mirror * u) / 2,
          (1 + v) / 2,
          lightness * (0.66 + 0.93 * sky),
          tint,
          this.growth,
          region,
          0.56 + 0.72 * sky,
        )
        this.leafNormals.push([
          index,
          sx + (0.65 * x) / form.r - 0.26 * dz,
          0.61 + 0.82 * sy,
          sz + (0.65 * z) / form.r + 0.26 * dx,
        ])
        return index
      }
      this.face(point(-1, -1), point(1, -1), point(1, 1), point(-1, 1))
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
        // Keep the full arc on the central spray. The two oblique folds
        // of a clipped hedge are almost straight vertically. Carry their
        // mean width in a single strip, preserving the fold and its UVs.
        const straight = tile === shrubTile('hedge') && i > 0
        for (let v = -1; v <= 1; v += straight ? 2 : 1) {
          for (let u = -1; u <= 1; u++) {
            const span = u * (straight ? 0.92 : 1 - Math.abs(v) * 0.16)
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
  // Reuse the old triangle budget for another lengthwise bend. All
  // folds converge on one pinned vertex at the end of the petiole.
  const folds = close ? [0, 0.41, 0.71, 1] : [0, 0.58, 1]
  const across = fan ? (close ? 6 : 2) : close ? 2 : 1
  const steps = fan ? folds.length - 1 : close ? 6 : 3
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
    const tint =
      leaf.age > (fan ? 0.91 : 0.92)
        ? fan
          ? 0xffb573
          : 0xffbe83
        : leaf.age > 0.81
          ? 0xffe5af
          : leaf.age < 0.24
            ? 0xf5ffd0
            : i % 3
              ? 0xfffdf1
              : 0xd3edff
    const curl = (fan ? 0.42 : 0.48) * Math.sin(i * 1.71) * Math.sin(leaf.age * Math.PI)
    m.growth = [0, 0, 0]
    const point = (t: number, across: number): V => {
      const [x, y, z] = leaf.point(t, across)
      return [x + lean, y + h, z]
    }
    if (fan) {
      const tip = point(0, 0)
      if (close)
        m.branch(
          [
            [[lean, h + 0.1 - leaf.age * 0.25, 0], 0.078],
            [tip, 0.039],
          ],
          leaf.age > 0.84 ? 0xc29951 : 0xc4be62,
        )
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
    for (let j = 0; j <= steps; j++) {
      const t = fan ? folds[j] : j / steps
      const segments = fan && !j ? 0 : across
      for (let k = 0; k <= segments; k++) {
        const u = segments ? k / segments : 0.5
        const light = (0.57 + Math.min(1, t * 2.4) * (fan ? 0.51 : 0.59)) * leaf.brightness
        const blade = point(t, u * 2 - 1)
        const bend = t * t * curl
        m.growth = [bend * 0.31, bend * (1 - Math.abs(leaf.age - 0.5)), -bend * 0.57]
        // Curl the free pleats differently on each fan. Keep the outside
        // edges fixed and the V coordinate exact for wind along the rib.
        const skew = fan ? 0.28 * u * (1 - u) * t * t * Math.sin(2.31 * i + 5 * u) : 0
        const p = m.uv(blade, kind, i % 2 ? 1 - (u + skew) : u + skew, t, light, tint)
        if (!k || !j) continue
        if (fan && j === 1) m.triangle(p - k - 1, p, p - 1)
        else m.face(p - across - 2, p - across - 1, p, p - 1)
      }
    }
  }
}

const forms = {
  pine: { tile: 'pine', r: 4.86, y: 7.9, h: 2.86, trunk: 0.37 },
  gum: { tile: 'gum', r: 4.01, y: 9.82, h: 5.2, trunk: 0.42 },
  carob: { tile: 'carob', r: 3.11, y: 4.76, h: 2.55, trunk: 0.245 },
  orange: { tile: 'orange', r: 1.94, y: 3.62, h: 1.78, trunk: 0.155 },
} as const

function broadleaf(m: Plant, kind: keyof typeof forms, level: Level) {
  const { tile, r, y, h, trunk } = forms[kind]
  const gum = kind === 'gum'
  const pine = kind === 'pine'
  const close = level === 0
  const lean = r * (pine ? 0.093 : 0.065)
  const sockets = close ? m.forkedTrunk(kind, lean) : undefined
  if (!close)
    m.trunk(
      [
        [0, -0.33, trunk * 1.16],
        [lean, y * 0.48, trunk * 0.86],
        [-lean * 0.35, y, trunk * 0.36],
      ],
      5,
      'bark',
      gum ? 1.78 : 1,
    )
  const [size, depth, top] = leaders[kind]
  m.bough(tile, -lean * 0.35, y + h * (top - depth), 0, r * size, h * depth, 0.19, gum ? 1.35 : 1.16, close, 0)
  const fixed: V = [0, 0, 0]
  const rand = random(gum ? 917 : pine ? 873 : 581)
  for (const [i, [a, reach, rise, width, height]] of limbs[kind].entries()) {
    const dx = Math.sin(a),
      dz = Math.cos(a)
    const start = [0.43, 0.64, 0.54, 0.71][i]
    // The trunk leans out to 48% of its height, then back in again.
    const fork: V = [lean * (1 - Math.abs(start - 0.48) * 2.8), y * start, 0]
    const tip: V = [r * reach * dx, y + h * rise, r * reach * dz]
    const span = r * width,
      thick = h * height
    const swing = i % 2 ? -1 : 1
    const growth: V = [dz * swing * r * 0.065, h * (i < 2 ? 0.11 : -0.15), -dx * swing * r * 0.065]
    const light = (gum ? 1.21 : 1.04) + 0.27 * rise + rand() * 0.22
    const yaw = 0.14 - a + rand() * 0.91
    const bend = swing * span * (0.14 + rand() * 0.18)
    if (sockets) {
      // Keep the load-bearing wood below the tip for longer on the low
      // spreading limbs. The high forks turn up earlier and more steeply.
      const reach = [0.56, 0.39, 0.47, 0.43][i]
      const lift = (pine ? [0.28, 0.49, 0.37, 0.57] : [0.36, 0.51, 0.42, 0.6])[i]
      const elbow: V = [
        fork[0] + (tip[0] - fork[0]) * reach + bend * dz,
        fork[1] + (tip[1] - fork[1]) * lift,
        tip[2] * reach - bend * dx,
      ]
      // The smaller fork follows the crooked limb, opening a patch of sky
      // between the sprays instead of duplicating the entire crown.
      const shoulder: V = [
        tip[0] * 0.72 + dz * swing * span * 0.75,
        tip[1] + thick * (i % 2 ? -0.48 : 0.4),
        tip[2] * 0.72 - dx * swing * span * 0.75,
      ]
      const half: V = [growth[0] * 0.5, growth[1] * 0.5, growth[2] * 0.5]
      // Secondary forks bend into the light before dividing. Pin the
      // offshoot to the bend even on trees at the two extremes of growth.
      const t = 0.42 + 0.067 * i
      const at: V = [
        elbow[0] + (tip[0] - elbow[0]) * t - dz * bend * 0.27,
        elbow[1] + (tip[1] - elbow[1]) * t + thick * (i % 2 ? -0.067 : 0.082),
        elbow[2] + (tip[2] - elbow[2]) * t + dx * bend * 0.27,
      ]
      const offshoot: V = [
        tip[0] * 0.89 - dz * swing * span * 0.54,
        tip[1] - thick * (i % 2 ? 0.54 : 0.45),
        tip[2] * 0.89 + dx * swing * span * 0.54,
      ]
      const from: V = [half[0] * (1 + t), half[1] * (1 + t), half[2] * (1 + t)]
      m.growth = growth
      // Limb order follows the sprays. Fork heights alternate low and high.
      const socket = sockets[[0, 2, 1, 3][i]]
      const path: Joint[] = [[fork, 0]] // the socket supplies the whole first ring
      if (i === 0 || i === 2) {
        // The exposed low limbs swell out of the stem before turning up.
        const collar: V = [
          fork[0] + (elbow[0] - fork[0]) * 0.46 - dz * bend * 0.19,
          fork[1] + (elbow[1] - fork[1]) * 0.51,
          elbow[2] * 0.46 + dx * bend * 0.19,
        ]
        path.push([collar, trunk * (i ? 0.57 : 0.65), socket[0].growth])
      }
      path.push([elbow, trunk * (i % 2 ? 0.34 : 0.42), half], [at, trunk * 0.17, from], [tip, 0])
      m.branch(path, 0xffffff, socket)
      m.branch([
        [elbow, trunk * 0.25, half],
        [shoulder, 0],
      ])
      m.branch([
        [at, trunk * 0.15, from],
        [offshoot, 0],
      ])
      m.bough(tile, ...offshoot, span * 0.49, thick * 0.5, yaw - 0.45, light * 0.83, true, 9 + i, 2)
      m.bough(tile, ...shoulder, span * 0.67, thick * 0.74, yaw + 0.67, light * 0.93, true, 5 + i, 2)
    } else {
      m.growth = growth
      m.branch([
        [fork, trunk * 0.66, fixed],
        [tip, 0],
      ])
    }
    m.bough(tile, ...tip, span, thick, yaw, light, close, 1 + i)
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
    const sideRegion = side === top ? sprayTile(side, 0) : tiles[side]
    m.panel(
      [cx - r, y - h, 0],
      [cx + r, y - h, 0],
      [cx + r, y + h, 0],
      [cx - r, y + h, 0],
      side,
      side === top ? 0.73 : 0.61,
      side === top ? 1.13 : 1.05,
      side === 'pine' ? 0xc9d2cb : side === 'gum' ? 0xe6edeb : 0xffffff,
      sideRegion,
    )
    axis.push(0, -0.34, 0, -0.34, cx, y, cx, y)
    for (let i = 0; i < 4; i++) axis.push(cx, y)
    for (const [u, v, w, height] of [tiles[skin], side === top ? sideRegion : tiles[top]]) {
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
    let u = (uv.getX(i) * SIZE - x) / w
    let v = 1 - ((1 - uv.getY(i)) * SIZE - y) / h
    if (u < 0 || u > 1 || v < 0 || v > 1) continue
    if (!palm && !shrub) {
      // Recover the coordinates inside the padded quadrant.
      u = (2 * u) % 1
      v = (2 * v) % 1
    }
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
  const g = m.canopy(kind === 'hedge' || kind === 'bougainvillea' || kind === 'oleander')
  g.name = kind + ' · ' + level
  return g
}
