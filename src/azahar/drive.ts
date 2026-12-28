import * as THREE from 'three'
import { foliage, paddle } from './leaves.ts'
import { bar, tri, type Site } from '../heritage/site.ts'
import { mix, random, TAU } from '../math.ts'
import { Batch, type V } from '../world/batch.ts'
import { trimVilla } from './cull.ts'
import { branches, westVine, leafCluster, leafSwatch } from './entry-beds.ts'
import { court, marginProfile, marginRuns, marginX, pavingPoint } from './floor.ts'
import { gardenBounce, lightFoliage } from './garden-lights.ts'
import { porcelain, porchSwatches } from './porch-pots.ts'
import { porch } from './roofs.ts'
import { emitStrip } from './shade.ts'
import { entryCarob, entryOrange } from './site.ts'

// The survey leaves a narrow verge between the back of the clay footway
// and the garden walls. A flush run of weathered setts closes the gap on
// this block, interrupted only by the two splayed edges of the apron.
function margin(site: Site, stone: Batch, start: number, end: number) {
  const course = (v: number) => {
    const u = marginX(v)
    const point = (offset: number, raise: number, light: number) => {
      const x = u + offset
      return stone.vertex([x, site.ground(x, v) + raise, v], 0xdebea0, offset / 1.81, v / 2.12, light)
    }
    const wash = 1 + Math.sin(v * 0.8) * 0.084 + Math.sin(v * 2.44) * 0.043
    return [
      point(...marginProfile[0], 0.67 * wash),
      point(...marginProfile[1], 1.55 * wash),
      point(...marginProfile[2], 1.63 * wash),
      point(...marginProfile[3], 0.54 * wash),
    ]
  }
  let row = course(start)
  const steps = Math.ceil((end - start) / 0.92)
  for (let i = 1; i <= steps; i++) {
    const next = course(mix(start, end, i / steps))
    for (let j = 0; j < row.length - 1; j++) {
      stone.triangle(row[j], next[j], next[j + 1])
      stone.triangle(row[j], next[j + 1], row[j + 1])
    }
    row = next
  }
}

function paving(site: Site, stone: Batch) {
  for (const [start, end] of marginRuns) margin(site, stone, start, end)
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
      // Taper the border at the footway so the last cobbles finish flush.
      const rim = u > 3.4 ? 0.47 : 1.48
      return [x, site.ground(x, z) + raise * (i === 0 || i === 11 ? rim : 1), z]
    })
  }
  let last = row(court[0][0], court[0][1], court[0][2])
  const vertex = ([x, y, z]: V, edge: boolean, fade: number) => {
    const wash = 0.92 + 0.052 * Math.sin(x * 1.32 + z * 0.4) + 0.054 * Math.sin(x * 0.73 - z * 1.7)
    // Smaller granite setts turn in shallow arcs under the portico. Carry
    // the curve into the apron so there is no seam at either gate.
    const fan = (1 - Math.cos(z * 2.84)) * 0.071
    return stone.vertex(
      [x, y, z],
      edge ? 0xf3ddc5 : 0xd5d2d1,
      (x + fan + 0.036 * Math.sin(z * 1.47)) / 2.056,
      (z + 0.116 * Math.sin(x * 0.67)) / 2.12,
      (edge ? 2.09 : 1.46) * wash * fade,
    )
  }
  const skirt = (a: V, b: V) => {
    const [x, h, z] = a,
      [u, y, v] = b
    site.main.quad([x, h - 0.15, z], [u, y - 0.15, v], b, a, 0x807060)
  }
  for (let i = 1; i < court.length; i++) {
    const edgeStart = last.slice()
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
      // The granite surface keeps every sampled row. On the narrow
      // vertical skirt join coplanar spans, retaining both vertices of
      // each bend and any change of grade at the splayed aprons.
      for (const k of [0, last.length - 1]) {
        const a = edgeStart[k],
          b = next[k]
        const [x, h, z] = a,
          [u, y, v] = b
        const top = last[k]
        const t = (top[0] - x) / (u - x)
        if (Math.abs(mix(h, y, t) - top[1]) > 0.00001 || Math.abs(mix(z, v, t) - top[2]) > 0.00001) {
          skirt(a, top)
          edgeStart[k] = top
        }
        if (j === n) skirt(edgeStart[k], b)
      }
      last = next
    }
  }
}

type Rand = () => number

// Slender petioles carry small folded fans. The blades separate early,
// with a few torn ends hanging below the older, more horizontal fans.
function fronds(site: Site, sprays: Batch, origin: V, scale: number, turn: number, rand: Rand) {
  const [x, y, z] = origin
  const n = 20
  for (let i = 0; i < n; i++) {
    const age = (i + rand() * 0.7) / n
    const a = turn + i * 2.4 + rand() * 0.23
    const c = Math.cos(a),
      s = Math.sin(a)
    const reach = scale * (0.37 + 0.56 * Math.sin(age * 2.17) + rand() * 0.15)
    const lift = scale * (0.71 - age * 0.47 + rand() * 0.2)
    const curl = scale * (0.14 + age * 0.32)
    const spread = (0.282 + rand() * 0.129) * scale
    const twist = Math.sin(3 * a) * 0.11
    const sweep = (rand() - 0.5) * 0.34 * scale
    const tint = age < 0.21 ? 0xfff4bb : age > 0.89 ? 0xd59b69 : i % 2 ? 0xc5d8a9 : 0xe4daa7
    const towardWall = z > -1 ? Math.max(0, s) : 0
    const leaf = (t: number, w: number): V => {
      const open = Math.max(0, (t - 0.46) / 0.54)
      const d = reach * (t - 0.135 * w * w * open)
      const side = spread * w * open + sweep * t * t
      const fold = 0.075 * w * w + twist * w + 0.026 * Math.cos(4 * Math.PI * w)
      const drop = curl * t ** 3 + scale * open * fold
      return [
        x + c * d - s * side,
        y + t * lift - drop * (1 - 0.38 * towardWall) - 0.069 * age * scale,
        z + (s * d + c * side) * (1 - 0.59 * towardWall),
      ]
    }
    const rib = (t: number, w: number): V => {
      const p = leaf(t, 0)
      return [p[0] - s * w * scale, p[1] + w * scale * 0.6, p[2] + c * w * scale]
    }
    site.main.quad(rib(0, -0.012), rib(0, 0.012), rib(0.23, 0.01), rib(0.23, -0.01), 0x81733b)
    site.main.quad(rib(0.23, -0.01), rib(0.23, 0.01), rib(0.46, 0.008), rib(0.46, -0.008), 0x81733b)
    // A folded fan opens around a short solid rib. Individual strips
    // narrow and split again in the cutout, including at the tips.
    for (let k = 0; k < 3; k++) {
      const l = (2 * k) / 3 - 1,
        r = (2 * (k + 1)) / 3 - 1
      const light = (0.84 + rand() * 0.35) * (k === 1 ? 1.15 : 0.91)
      for (let j = 0; j < 2; j++) {
        const lo = 0.47 + j * 0.277,
          hi = lo + 0.277
        sprays.quad(
          leaf(lo, l),
          leaf(lo, r),
          leaf(hi, r),
          leaf(hi, l),
          tint,
          20 / 256,
          22 / 256,
          (194 + k * 20) / 256,
          (130 + j * 22) / 256,
          light * (0.63 + 0.22 * j),
          light * (0.85 + 0.22 * j),
        )
      }
    }
  }
}

// Bend the long, separated palm leaflets over the centre rib.
function spray(
  batch: Batch,
  origin: V,
  angle: number,
  reach: number,
  lift: number,
  curl: number,
  width: number,
  light: number,
  folded = false,
) {
  const [x, y, z] = origin
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const n = 3
  const edge = (t: number, w: number): V => {
    const side = width * w
    const d = reach * t
    let dz = s * d + c * side
    // Fold inward at the glazing and along the narrow roadside border.
    if (z < -9) dz *= 0.45
    else if (dz > 0) dz *= Math.min(1, (-z * 0.91) / (reach + width))
    // The house palms bend along the rib, then fall on either side of
    // it. Keep the two halves on the same texture seam as the stem.
    const roll = side * t * Math.sin(angle * 1.7) * 0.46
    const fall = folded ? Math.abs(side) * (0.21 + t * 0.83) : 0
    return [x + c * d - s * side, y + lift * t - curl * t * t + roll - fall, z + dz]
  }
  // Share the rib and the intermediate rows. This also smooths the roll
  // between row segments without welding different leaves together.
  const strips = folded ? 2 : 1
  for (let i = 0; i <= n; i++) {
    const t = i / n
    for (let j = 0; j <= strips; j++) {
      const d = batch.vertex(
        edge(t, (2 * j) / strips - 1),
        0xffffff,
        (j * 0.5) / strips,
        0.5 + t * 0.5,
        light * (0.54 + t * 0.6),
      )
      if (i && j) {
        const a = d - strips - 2
        batch.triangle(a, a + 1, d)
        batch.triangle(a, d, d - 1)
      }
    }
  }
}

function feathers(batch: Batch, origin: V, r: number, rand: Rand, rooted = false) {
  const folded = !rooted && origin[2] > -1
  for (let i = 0; i < 15; i++) {
    const age = (i + rand()) / 15
    const reach = r * (0.21 + 0.84 * Math.sin(1.83 * age)) * (rooted ? 1 : 1.23)
    const arch = folded ? r * (0.38 + age * 0.22) : 0
    const lift = r * ((rooted ? 1.78 : 1.02) + rand() * 0.23 - age * 0.33)
    spray(
      batch,
      origin,
      i * 2.4 + origin[0],
      reach,
      lift + arch,
      r * (0.11 + 1.05 * age) + arch,
      r * (0.17 + 0.13 * age) * (folded ? 1.42 : 1),
      folded ? 0.76 + rand() * 0.31 : 0.81 + rand() * 0.52,
      folded,
    )
  }
}

type Bark = (t: number, a: number, r: number) => V

// The solid, shadow-casting core remains visible at distance. Fit a thin
// fibrous skin and the raised cut bases in the existing near planting pass.
function washingtonia(batch: Batch, bark: Bark, radii: number[], rotation: number, rim: V[]) {
  const rand = random(rotation > 0 ? 6427 : 5089)
  const sides = rim.length
  let prev: V[] = []
  for (const [layer, j] of [0, 1, 3, 5, 7, 8].entries()) {
    const t = j / 8
    const row =
      j === 8
        ? rim
        : Array.from({ length: sides }, (_, i) => bark(t, (TAU * i) / sides, radii[j] + 0.01 + rand() * 0.005))
    if (prev.length) {
      // Stagger the wrap by one face between courses. The shorter foot
      // and crown take half a swatch to keep the grain at the same scale.
      const start = j === 8 ? 214 : 200
      const end = j === 1 ? 214 : 228
      for (let i = 0; i < sides; i += 2) {
        let a = 0,
          b = 0
        for (let k = 0; k <= 2; k++) {
          const n = (i + k + layer) % sides
          const v = (178 + 14 * k) / 256
          const shade = 0.82 + 0.27 * rand()
          const c = batch.vertex(prev[n], 0xffffff, (start + rand() * 4 - 2) / 256, v, shade * (j === 1 ? 0.63 : 1))
          const d = batch.vertex(row[n], 0xffffff, (end + rand() * 4 - 2) / 256, v, shade * (j === 8 ? 0.65 : 1))
          if (k) {
            batch.triangle(a, b, d)
            batch.triangle(a, d, c)
          }
          a = c
          b = d
        }
      }
    }
    prev = row
  }
  // Tuck the foot of each stub into the stem. Vary the cut, tilt and
  // width independently, leaving the youngest sheaths standing proud.
  const radius = (t: number) => {
    const step = t * (radii.length - 1)
    return mix(radii[Math.floor(step)], radii[Math.ceil(step)], step % 1)
  }
  for (let i = 0; i < 50; i++) {
    const t = 0.057 + (i + rand() * 0.77) * 0.0178
    const a = rotation + i * 2.4 + rand() * 0.46
    const width = 0.28 + rand() * 0.23
    const rise = 0.042 + rand() * 0.029 + 0.019 * t
    const rake = rand() * 0.43 - 0.21
    const skew = rand() * 0.034 - 0.017
    const cut = (side: number): V => {
      const h = Math.min(0.995, t + rise * 0.67 + skew * side)
      return bark(h, a + side * width + rake, Math.min(0.179, radius(h) + 0.029 + rand() * 0.013 + 0.011 * t))
    }
    const foot = t - rise * 0.48
    const mirror = i % 2 === 0
    batch.quad(
      bark(foot, a + width * 0.87, radius(foot)),
      bark(foot, a - width * 0.87, radius(foot)),
      cut(-1),
      cut(1),
      i % 3 ? 0xfff3e3 : 0xdcd8d5,
      (mirror ? -22 : 22) / 256,
      30 / 256,
      (mirror ? 255 : 233) / 256,
      177 / 256,
      0.4,
      0.82 + rand() * 0.43,
    )
  }
}

function palm(
  site: Site,
  sprays: Batch,
  x: number,
  soil: number,
  z: number,
  h: number,
  scale: number,
  rotation: number,
  rand: Rand,
) {
  const fan = scale > 0.8
  // Only the palms by the bridge keep a shadow-casting core at distance.
  const main = fan ? site.main : sprays
  const sides = fan ? 10 : 6
  const girth = fan ? 1.08 : 0.685
  const bark = (t: number, a: number, r: number): V => [
    x + scale * (0.15 * t * t + Math.cos(a) * r * girth),
    soil + t * h,
    z + scale * (-0.13 * t + 0.05 * Math.sin(4 * t) + Math.sin(a) * r * girth),
  ]
  const radii = [0.141, 0.109, 0.102, 0.105, 0.11, 0.119, 0.131, 0.145, 0.087]
  const rim: V[] = []
  let prev: number[] = []
  for (const [j, r] of radii.entries()) {
    const ring = []
    for (let i = 0; i < sides; i++) {
      const a = (i * TAU) / sides
      const point = bark(j / (radii.length - 1), a, r * (0.92 + 0.15 * rand()))
      if (fan && j === radii.length - 1) rim.push(point)
      const light = 0.64 + rand() * 0.53
      // Half the rings suffice on the short fibrous stems. Sample
      // every ring for the same colour and placement on later plants.
      if (!fan && j < 7 && j % 2) continue
      if (fan) ring.push(main.vertex(point, j < 4 ? 0x836b51 : 0x69482c, 0, 0, light))
      else {
        // Wrap the existing fibrous swatch around the entire thinner stem.
        // Mirror it up the trunk so no new atlas space or faces are needed.
        const u = (228 - 14 * Math.abs(2 - (j % 4))) / 256
        ring[i] = main.vertex(point, 0xffffff, u, (178 + (28 * i) / sides) / 256, light)
        if (!i) ring[sides] = main.vertex(point, 0xffffff, u, 206 / 256, light)
      }
    }
    if (!ring.length) continue
    if (j) {
      for (let i = 0; i < sides; i++) {
        const k = fan ? (i + 1) % sides : i + 1
        main.triangle(prev[i], ring[i], ring[k])
        main.triangle(prev[i], ring[k], prev[k])
      }
    }
    prev = ring
  }
  const cap = main.vertex(bark(1.02, 0, 0), fan ? 0x786533 : 0xffffff, 213 / 256, 192 / 256)
  for (let i = 0; i < sides; i++) main.triangle(cap, prev[(i + 1) % sides], prev[i])
  if (fan) {
    washingtonia(sprays, bark, radii, rotation, rim)
    fronds(site, sprays, bark(1, 0, 0), scale, rotation, rand)
    return
  }
  // Cut leaf bases overlap in a loose spiral. Newer ones stand proud.
  const scars = 29
  for (let i = 0; i < scars; i++) {
    const t = 0.065 + (i * 0.89) / scars,
      a = i * 2.4 + rotation + 0.43 * Math.sin(i * 3.8)
    const step = t * (radii.length - 1)
    const r = mix(radii[Math.floor(step)], radii[Math.ceil(step)], step % 1)
    site.fine.quad(
      bark(t - 0.023, a + 0.21, r * 0.92),
      bark(t, a - 0.49, r * 1.04),
      bark(t + 0.024 + 0.014 * Math.sin(a * 1.11), a - 0.17, r + 0.012 + 0.016 * t * t),
      bark(t + 0.012 * Math.cos(i), a + 0.58, r * 1.02),
      [0x715647, 0x896239, 0x604335, 0x81674c, 0xa0805b][i % 5],
      1,
      1,
      0,
      0,
      0.43,
      1.21,
    )
  }
  feathers(sprays, bark(1, 0, 0), scale * 1.33, rand)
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
  palm(site, sprays, x, soil, z, 2.29 + rotation * 0.023, 1.04, rotation, rand)
  for (let i = 0; i < 10; i++) {
    const a = (i * TAU) / 10
    tuft(sprays, x + 0.273 * Math.cos(a), soil, z + 0.273 * Math.sin(a), 0.198, i < 3 ? cream : blush, rand)
  }
}

// One small cutout sheet shared by the entry beds. Paint stems first,
// then overlapping leaves with a light fold, finally grouped florets.
const wine = 1,
  blush = 2,
  cream = 3
// Leave sky between the leaflets of the young palms. Draw a curved,
// split row on each side of the rib. Allow about two occupied pixels and
// two clear ones per row, so the notches survive the first mip level.
function featherSwatch(pixels: Uint8ClampedArray, rand: Rand) {
  const shade = (x: number, y: number, tone: number, bright: boolean) => {
    const k = ((128 + y) * 256 + x) * 4
    pixels[k] = (bright ? 168 : 107) * tone
    pixels[k + 1] = (bright ? 165 : 138) * tone
    pixels[k + 2] = (bright ? 77 : 56) * tone
    pixels[k + 3] = 255
  }
  for (let i = 0; i < 24; i++) {
    const t = i / 24
    for (const side of [-1, 1]) {
      const reach = (16 + 42 * Math.sin((t + 0.014) * Math.PI)) * (0.77 + 0.23 * rand())
      const start = 21 + 91 * t + 1.26 * rand() + side * 0.42
      const bend = 1.1 + 3.5 * rand()
      const tip = (8 + 0.24 * reach + 5.2 * t) * (0.77 + rand() * 0.36)
      const light = 0.83 + rand() * 0.29
      for (let j = 1; j <= reach; j++) {
        const d = j / reach
        const y = start + d * tip + 4 * bend * d * (1 - d)
        const width = 0.39 + 0.91 * (1 - d * d)
        for (let row = Math.ceil(y - width); row <= Math.min(124, y + width); row++)
          shade(64 + j * side, row, light * (0.78 + 0.2 * d + (row > y ? 0.18 : 0)), i % 6 === 2)
      }
    }
  }
  for (let y = 2; y < 126; y++) {
    shade(64, y, 1.04, true)
    if (y < 112) shade(63, y, 0.77, true)
    if (y < 60) shade(65, y, 0.69, false)
  }
}

function flowerMaterial() {
  const pixels = new Uint8ClampedArray(256 * 256 * 4)
  const rand = random(62169)
  const colors = [0, 0xe42a41, 0xf6889c, 0xffefd9]
  for (const [tile, color] of colors.entries()) {
    const step = 2
    const ox = tile * 64
    function dab(x: number, y: number, a: number, r: number, w: number, tint: number, light: number) {
      const c = Math.cos(a),
        s = Math.sin(a)
      for (let j = Math.max(3, Math.floor(y - r)); j <= Math.min(124, y + r); j++) {
        for (let i = Math.max(2, Math.floor((x - r) / step)); i <= Math.min(124, x + r) / step; i++) {
          const u = ((i * step - x) * c + (j - y) * s) / r,
            v = ((j - y) * c - (i * step - x) * s) / w
          if (u * u + v * v > 1) continue
          const k = (j * 256 + i + ox) * 4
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
      const petal = tile === wine ? [0xc31936, color, 0xf7354b, 0xcc1a38, color, 0xfa483e][j] : color
      dab(x, y - 14, Math.PI / 2, 15, 1.4, 0x699141, 0.88)
      for (let i = 0; i < 6; i++) {
        const a = i * 2.4 + j,
          r = Math.sqrt(i) * 4.4
        const cx = x + r * Math.cos(a),
          cy = y + r * Math.sin(a)
        for (let p = 0; p < 5; p++) {
          const t = a + (p * TAU) / 5
          dab(cx + 2.7 * Math.cos(t), cy + 2.7 * Math.sin(t), t, 3.3, 2.25, petal, 0.78 + rand() * 0.48)
        }
        dab(cx, cy, 0, 1.3, 1.3, 0xe8a548, 1.1)
      }
    }
  }
  // The upper half holds the feathers (128 px), glossy leaves (64 px)
  // and a final strip for the porch palms, bark and ceramics.
  featherSwatch(pixels, rand)
  leafSwatch(pixels, rand)
  porchSwatches(pixels)
  const map = new THREE.DataTexture(new Uint8Array(pixels.buffer), 256, 256)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.37 })
}

function tuft(
  sprays: Batch,
  x: number,
  y: number,
  z: number,
  r: number,
  bloom: number,
  rand: Rand,
  border = false,
) {
  const spin = rand() * TAU
  const h = r * (1.16 + rand() * 0.54)
  for (let i = 0; i < 5; i++) {
    const a = spin + i * 2.4,
      c = Math.cos(a),
      s = Math.sin(a)
    const lean = 0.19 + 0.15 * i
    const width = r * (0.59 + 0.37 * rand())
    const rise = h * (1.04 - lean * 0.49 + rand() * 0.27)
    const flowering = i < 2 || (i === 3 && rand() < 0.32)
    const tile = flowering || (border && i === 2) ? bloom : 0
    // Let the heads rise just above the leafy skirt in the entrance beds.
    const height = border && tile ? rise + (i < 2 ? 0.09 : 0.055) + (tile === cream ? 0.029 : 0) : rise
    const point = (u: number, t: number): V => {
      const d = (0.12 + t * lean) * r
      return [x + c * d - s * width * u, y - 0.014 + t * height, z + s * d + c * width * u]
    }
    const light = 1.09 + 0.28 * rand()
    // Adjacent clumps overlap here. Reuse their back leaf for the low
    // shoots behind the flowers without changing any later random draws.
    if (border && bloom && i === 4) continue
    const tint = border && tile ? 0xffffff : i % 2 ? 0xfffdf2 : 0xe8f6e2
    const mirror = border && tile && i === 1
    const parts = Math.hypot(1.69 * width, height, lean * r) > 1.2 ? 2 : 1
    for (let k = 0; k < parts; k++) {
      const t = k / parts,
        end = (k + 1) / parts
      const root = 0.69 + 0.31 * t,
        tip = 0.69 + 0.31 * end
      sprays.quad(
        point(-root, t),
        point(root, t),
        point(tip, end),
        point(-tip, end),
        tint,
        mirror ? -0.25 : 0.25,
        0.5 / parts,
        (tile + (mirror ? 1 : 0)) * 0.25,
        0.5 * t,
        mix(0.43, light, t),
        mix(0.43, light, end),
      )
    }
  }
}

function bedding(site: Site, water: number, dusk: THREE.IUniform<number>, sprays: Batch) {
  const rand = random(89626)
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
      // Looser growth below the citrus hangs over the edge of the soil.
      const inset = house && x > -2.9 ? 0.92 + 0.22 * Math.sin(x * 5.42) : 1.17
      const z =
        edge + (house ? 1 : -1) * (size * inset * Math.hypot(1, slope) + 0.035 + rand() * r * (house ? 0.31 : 0.9))
      tuft(
        sprays,
        x,
        site.ground(x, z),
        z,
        house ? Math.min(size, -z * 0.79) : size,
        i % 5 === 4 ? 0 : bloom,
        rand,
        x > -6.5,
      )
    }
  }
  // Two islands of white under the bay window. A smaller group
  // returns beside the bronze. Keep the original 36 tufts so the
  // following beds and palm crowns use the same seeded draws.
  drift(-5.39, -4.91, 4, 0.29, cream, true)
  drift(-4.89, -3.83, 7, 0.32, wine, true)
  drift(-3.78, -3.02, 8, 0.256, cream, true)
  drift(-2.97, -1.78, 9, 0.243, wine, true)
  drift(-1.72, -0.49, 8, 0.32, 0, true)
  drift(-35.5, -33.3, 5, 0.29, 0)
  drift(-28.6, -26.3, 6, 0.27, wine)
  drift(-22.9, -21.28, 5, 0.336, 0)
  drift(-18.05, -16.6, 5, 0.268, blush)
  drift(-15.02, -12.4, 8, 0.29, blush)
  drift(-12.38, -11.19, 5, 0.29, 0)
  drift(-9.71, -8.4, 6, 0.287, cream)
  drift(-7.25, -6.12, 5, 0.32, 0)
  // Keep low scarlet clumps on the bend with breaks at the spikes.
  drift(-5.74, -4.32, 9, 0.262, wine)
  drift(-3.82, -2.77, 6, 0.327, wine)
  drift(-2.22, -1.67, 6, 0.217, wine)

  drift(-6.43, -4.05, 6, 0.216, cream)
  drift(-3.85, -2.92, 6, 0.232, wine)
  const shoots = random(54182)
  for (const [x, z, r, height, fork = 0] of [
    [-9.22, -9.69, 0.42],
    [-7.95, -9.24, 0.44],
    [-6.17, -8.42, 0.38],
    [-5.36, -8.98, 0.53, 1.14],
    [-4.69, -8.25, 0.57, 0.93],
    [-4.08, -8.71, 0.46],
    [-3.51, -8.78, 0.48, 1.04, 0.66],
    [-2.52, -8.52, 0.44, 1.03, 0.47],
    [-1.27, -9.04, 0.51],
  ]) {
    const y = site.ground(x, z)
    tuft(sprays, x, y, z, r, 0, rand)
    // Raise the two glossy sprays behind the flowers into a staggered
    // screen. Cross two narrow stems below each branching point.
    if (fork) {
      for (const [u, v] of [
        [0.019, 0],
        [0, 0.019],
      ]) {
        site.fine.quad(
          [x - u, y - 0.02, z - v],
          [x + u, y - 0.02, z + v],
          [x + 0.6 * u, y + fork, z + 0.6 * v],
          [x - 0.6 * u, y + fork, z - 0.6 * v],
          0x766238,
        )
      }
    }
    if (height) leafCluster(sprays, [x, y + fork, z], x, shoots, height)
  }

  foliage(site, -11.58, -9.61, 1.16, 2.78, 0x4c774f, rand)
  foliage(site, -15.32, -9.74, 1.04, 2.68, 0x5a8045, rand)
  foliage(site, -18.28, -9.58, 0.91, 2.23, 0x64854b, rand)
  foliage(site, -8.88, -9.39, 0.53, 1.05, 0x69823b, rand)
  foliage(site, -5.64, -8.53, 0.59, 0.86, 0x783d36, rand)
  foliage(site, -3.29, -8.12, 0.49, 1.04, 0x627735, rand)
  // The cordyline on the bend has a dark upright heart and a lower
  // skirt of weathered blades. Keep the two groups' five draws per leaf
  // so the neighbouring grasses and palms stay in place.
  function rosette(skirt: boolean) {
    const { main } = site
    const x = -1.48,
      z = -8.63,
      y = site.ground(x, z) - 0.018
    const count = skirt ? 9 : 16
    for (let i = 0; i < count; i++) {
      const age = (i + rand()) / count
      const a = i * 2.4 + (skirt ? 1.31 : 0) + 0.39 * rand()
      const c = Math.cos(a),
        s = Math.sin(a)
      const reach = (skirt ? 0.39 + 0.17 * age : 0.1 + 0.53 * age) + 0.075 * rand()
      const rise = (skirt ? 0.79 : 1.04 + 0.25 * age) * (0.92 + 0.15 * rand())
      const fall = skirt ? 0.37 + 0.29 * age : 0.065 + 0.91 * age ** 1.55
      const base = (skirt ? 0.072 : 0.022) + 0.043 * age
      const twist = 1.4 * rand() - 0.7
      const tint = (skirt ? [0x52363a, 0x654039, 0x4d3037] : [0x442937, 0x58313a, 0x47272c])[i % 3]
      // Twist each ribbon about its tangent. The existing sword UVs
      // place a narrow highlight along the midrib even around the bend.
      const blade = (t: number, side: number) => {
        const roll = twist * (1.9 * t - 0.45)
        const width = side * (0.04 + 0.008 * Math.sin(a)) * (1 - 0.42 * t)
        const slope = Math.atan2(rise - 3 * fall * t * t, reach * (0.52 + 0.96 * t))
        const fold = width * Math.sin(roll)
        const along = base + reach * t * (0.52 + 0.48 * t) - fold * Math.sin(slope)
        const high = rise * t - fall * t ** 3 + fold * Math.cos(slope)
        const across = width * Math.cos(roll)
        const point: V = [x + c * along - s * across, y + high, z + s * along + c * across]
        const dry = t === 1 && (skirt ? i % 2 === 0 : i % 5 === 3)
        return main.vertex(
          point,
          dry ? 0x987252 : tint,
          0.5 + 0.5 * side,
          1024 + 0.2 * t,
          0.37 + 0.79 * t + side * 0.21,
        )
      }
      // Give the longest, most curved leaves one more section.
      const root = blade(0, 0)
      let left = blade(0.32, -1),
        right = blade(0.32, 1)
      main.triangle(root, right, left)
      for (const t of !skirt && i >= 9 ? [0.57, 0.8] : [0.71]) {
        const l = blade(t, -1),
          r = blade(t, 1)
        main.triangle(left, right, r)
        main.triangle(left, r, l)
        left = l
        right = r
      }
      main.triangle(left, right, blade(1, 0))
    }
  }
  rosette(false)
  foliage(site, -2.33, -0.36, 0.36, 0.93, 0xac7237, rand)
  for (const [x, z, r] of [
    [-8.42, -8.92, 0.37],
    [-5.28, -8.01, 0.33],
    [-4.28, -8.34, 0.36],
    [-3.81, -7.74, 0.24],
    [-2.62, -8.43, 0.31],
    [-2.2, -8.16, 0.25],
  ]) {
    foliage(site, x, z, r, r * 1.64, 0x799344, rand)
  }
  rosette(true)
  foliage(site, -4.27, -0.45, 0.39, 0.39 * 1.64, 0x753034, rand)
  foliage(site, -2.5, -0.33, 0.39, 0.39 * 1.64, 0x8f9436, rand)
  for (const [x, z, h, scale] of [
    [-4.76, -0.52, 1.76, 0.55],
    [-3.45, -0.3, 1.13, 0.51],
    [-6.71, -8.88, 0.64, 0.71],
  ]) {
    const y = site.ground(x, z)
    palm(site, sprays, x, y, z, h, scale, x, rand)
  }
  for (const [x, z, r] of [
    [-4.99, -0.93, 0.54],
    [-4.83, -0.81, 0.48],
    [-1.23, -0.27, 0.49],
    [-0.49, -0.44, 0.5],
    [-10.03, -9.51, 0.8],
    [-13.26, -9.68, 0.81],
    [-17.17, -9.61, 0.74],
  ])
    feathers(sprays, [x, site.ground(x, z), z], r, rand, true)
  // The bend is banked with young arching palms between the ground
  // flowers and the citrus crowns. Lay the longest ribs along the wall,
  // leaving the curved edge of the drive clear even at full extension.
  const frondRand = random(51954)
  for (const [x, z, h, r, count] of [
    [-8.27, -9.26, 1.84, 1.13, 9],
    [-6.74, -9.04, 2.34, 1.34, 11],
    [-5.23, -9.16, 1.94, 1.08, 9],
  ]) {
    const base: V = [x, site.ground(x, z), z]
    for (let i = 0; i < count; i++) {
      const age = (i + 0.74 * frondRand()) / count
      const length = r * (0.32 + 0.84 * Math.sin(1.84 * age))
      const a = i * 2.4 + x
      const lift = h * (0.92 + frondRand() * 0.17 + age * 0.3)
      const fan = 0.16 + 0.17 * age
      spray(sprays, base, a, length, lift, h * (0.1 + 0.66 * age), r * fan, 0.84 + frondRand() * 0.58)
    }
  }
  branches(site, sprays, ...entryOrange, rand)
  branches(site, sprays, ...entryCarob, rand)
  westVine(site, sprays, random(13686))

  // The narrow end of the border dips below the oranges and comes
  // back up in upright clusters, leaving the gateway and paving clear.
  const westShoots = random(15490)
  for (const [x, z, h] of [
    [-35.28, -9.93, 1.55],
    [-33.95, -9.84, 1.75],
    [-30.11, -9.82, 1.36],
  ]) {
    // Fork within the underlying shrub, below its leaf envelope.
    leafCluster(sprays, [x, site.ground(x, z) + h - 1.04, z], x, westShoots, 1.04, -9.4)
  }
  const fan: V = [-34.19, site.ground(-34.19, -9.86), -9.86]
  paddle(site.main, fan, 0.87, 0.71, 2.36, 0.18, 0.165, 0.24, -0.24, 0x59874c, 1.32, 0.4)
  paddle(site.main, fan, 2.62, 0.88, 2.21, 0.4, 0.183, 0.57, 0.26, 0x4f8042, 1.22, 0.4)
  for (const side of [-1, 1]) {
    const top = porcelain(site, sprays, water + 0.074, side)
    // The stem starts below the alpha cutout at the foot of each frond.
    for (let i = 0; i < 7; i++) {
      const a = 2.4 * i
      const dx = Math.cos(a),
        dz = Math.sin(a)
      const stalk = (s: number, t: number): V => [
        top[0] + dx * t - dz * s,
        top[1] - 0.024 + t * 2.76,
        top[2] + dz * t + dx * s,
      ]
      site.fine.quad(stalk(-0.009, 0.002), stalk(0.009, 0.002), stalk(0.006, 0.089), stalk(-0.006, 0.089), 0x72843e)
    }
    feathers(sprays, top, side === 1 ? 0.562 : 0.54, rand, true)
  }
  const flowers = flowerMaterial()
  lightFoliage(flowers, dusk)
  trimVilla(gardenBounce(sprays.addTo(site.near, flowers)!, water - 0.068))
}

export function drive(
  site: Site,
  y: number,
  stone: Batch,
  water: Batch,
  dusk: THREE.IUniform<number> = { value: 0 },
  sprays = new Batch(),
) {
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
    // Keep the warm strip above the water, immediately below the boards.
    const lip = Math.sign(side) * 0.952
    const strip = (s: number, d: number) => p(lip, h - 0.057 + s, d)
    bar(site.fine, strip(0, 1.2), strip(0, 4.39), 0.014, 0xe8aa66)
    const edge = (s: number, d: number) => p(lip * 1.009, h - 0.057 + s, d)
    emitStrip(site, edge(-0.036, 1.2), edge(-0.036, 4.47), edge(0.036, 4.47), edge(0.036, 1.2), 2.6)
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
  // A shadow reveal below the nosing anchors the last board to the setts.
  site.main.quad(p(-0.95, h - 0.146, 4.54), p(0.95, h - 0.146, 4.54), p(0.95, h, 4.54), p(-0.95, h, 4.54), 0x62412a)
  site.main.quad(
    p(-0.93, h - 0.26, 4.517),
    p(0.93, h - 0.26, 4.517),
    p(0.93, h - 0.119, 4.517),
    p(-0.93, h - 0.119, 4.517),
    0x332920,
  )
  for (const u of [-0.946, 0.946]) {
    const [a, b] = u > 0 ? [4.54, 4.08] : [4.08, 4.54]
    site.main.quad(p(u, h - 0.25, a), p(u, h - 0.25, b), p(u, h - 0.117, b), p(u, h - 0.117, a), 0x544132)
  }
  bedding(site, waterY, dusk, sprays)
}
