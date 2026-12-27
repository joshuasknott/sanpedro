import { Group } from 'three'
import { clamp, ease, mix } from '../math.ts'
import type { District } from '../view/scene.ts'
import type { Assets } from '../world/assets.ts'
import { Batch, colorMaterial, type V } from '../world/batch.ts'

// Private asphalt driveway, OSM way 1379142739 © OpenStreetMap contributors
// (ODbL 1.0). Gate nodes 12770612414 and 12770612415 land on the game's wider carriageways.
// Seat them behind the walks. IGN PNOA MA (scne.es) shows the shaded strip,
// not the ironwork or exact width beneath the trees. Those are estimates.
const x0 = -1340.57,
  z0 = 1731.7
const dx = -1257.15 - x0,
  dz = 1658.19 - z0,
  length = Math.hypot(dx, dz),
  ux = dx / length,
  uz = dz / length
const south = 6.8,
  north = 104.72,
  half = 2.04

// In the frame of the chord, the middle OSM vertex is 81 cm to the
// right. Ease the last few metres round the existing Calle 11 wall pier.
function offset(u: number) {
  const along = clamp(u, south, north)
  return 0.81 * Math.min(along / 48.52, (length - along) / (length - 48.52)) + 1.96 * ease((along - 70) / 34)
}

function point(u: number, d: number) {
  const v = offset(u) + d
  return { x: x0 + ux * u - uz * v, z: z0 + uz * u + ux * v }
}

// Also used by the tree and groundcover passes. Keep the original street
// graph, surface types and pedestrian routes along both public footways.
export function laneClearance(x: number, z: number, pad = 0) {
  if (x < -1341 - pad || x > -1255 + pad || z < 1657 - pad || z > 1734 + pad) return false
  const u = (x - x0) * ux + (z - z0) * uz
  const d = (z - z0) * ux - (x - x0) * uz - offset(u)
  if (u < 4.7 - pad || u > 108.8 + pad || Math.abs(d) > half + 0.35 + pad) return false
  // Stop before the turning circle on Calle 11.
  return u < north || Math.hypot(x - (x0 + dx), z - (z0 + dz)) >= 4.75 - pad
}

export function createLane({ streets, textures }: Assets): District {
  const root = new Group()
  root.name = 'Pueblo de Guadalmina · acceso privado'
  const surface = new Batch(),
    gates = new Batch()
  const solids: District['solids'] = []

  // Two darker wheel tracks and a shallow precast drain on each edge.
  // Keep shared vertices along the grade but split the gutter seam.
  const widths = [-half, -1.77, -0.84, 0, 0.84, 1.77, half]
  const tones = [0.59, 0.96, 0.8, 1.02, 0.85, 0.97, 0.63]
  const count = Math.ceil((north - south) / 2.2)
  for (let i = 0; i <= count; i++) {
    const u = mix(south, north, i / count)
    function vertex(d: number, lift: number, light: number, tint: number) {
      const { x, z } = point(u, d)
      const shade = (i === 0 || i === count ? 0.78 : 0.94) + 0.06 * Math.sin(u * 0.43 + 0.4 * d)
      const p: V = [x, streets.surface(x, z) + lift, z]
      return surface.vertex(p, tint, x * 0.21, z * 0.21, light * shade)
    }
    // Each cross-section has a further three vertices per gutter.
    function join(a: number, b: number) {
      if (i === 0) return
      const stride = widths.length + 6
      surface.triangle(a - stride, b - stride, b)
      surface.triangle(a - stride, b, a)
    }
    for (let j = 0; j < widths.length; j++) {
      const id = vertex(widths[j], 0.022, tones[j] * 1.34, 0xf3f1ed)
      if (j) join(id - 1, id)
    }
    for (const side of [-1, 1]) {
      const outer = side * (half + 0.16)
      const a = vertex(side * half, 0.022, 1.8, 0xeee4d7)
      const b = vertex(outer, 0.045, i % 3 ? 2.14 : 1.93, 0xffefdc)
      const c = vertex(outer, -0.042, 1.04, 0xb7ab9c)
      if (side < 0) {
        join(c, b)
        join(b, a)
      } else {
        join(a, b)
        join(b, c)
      }
    }
  }

  function apron(u: number, facing: number) {
    // Square limestone sill and channel across the opening. Taper the
    // lighter outer course down to the back of the existing paving.
    function bed(d: number, out: number, lift: number): V {
      const { x, z } = point(u + facing * out, d)
      return [x, streets.surface(x, z) + lift, z]
    }
    function walk(d: number) {
      // Oblique Calle 10 and the two tangents of the Calle 11 turning head.
      return facing < 0 ? 1.44 + 0.25 * d - 0.08 * Math.max(0, d - 1) : 1.69 + 0.16 * d + 0.59 * Math.max(0, d)
    }
    const end = facing < 0 ? 0.73 : 1.08
    for (let j = 0; j < 8; j++) {
      const a = (j - 4) * 0.48,
        b = a + 0.48
      const tint = j % 3 === 0 ? 0xc2ad91 : 0xcbb89c
      gates.quad(bed(a, 0, 0.022), bed(b, 0, 0.022), bed(b, 0.14, 0.017), bed(a, 0.14, 0.017), 0xa0947f)
      gates.quad(
        bed(a, 0.29, 0.017),
        bed(b, 0.29, 0.017),
        bed(b, end, 0.012),
        bed(a, end, 0.012),
        tint,
        0.6,
        0.8,
        0,
        0,
        0.76,
        1,
      )
      gates.quad(
        bed(a, end, 0.012),
        bed(b, end, 0.012),
        bed(b, walk(b), 0.005),
        bed(a, walk(a), 0.005),
        j % 2 ? 0xd9c39f : 0xd2bd9c,
        0.5,
        1,
        0,
        0,
        0.84,
        1,
      )
      gates.quad(bed(a, 0.14, 0.017), bed(b, 0.14, 0.017), bed(b, 0.29, 0.017), bed(a, 0.29, 0.017), 0x595951)
      for (let i = 0; i < 4; i++) {
        const d = a + i * 0.115 + 0.041
        gates.quad(
          bed(d, 0.16, 0.02),
          bed(d + 0.052, 0.16, 0.02),
          bed(d + 0.052, 0.27, 0.02),
          bed(d, 0.27, 0.02),
          0x222320,
        )
      }
    }
  }

  // Step the whitewash down towards the gardens, with a stained splash
  // course and a projecting clay coping like the neighbouring boundary.
  function wing(u: number, d: number, path: [number, number, number][], tieIn = false) {
    let a = point(u, d)
    for (const [along, across, height] of path) {
      const b = point(along, across)
      const span = Math.hypot(b.x - a.x, b.z - a.z)
      const tx = (b.x - a.x) / span,
        tz = (b.z - a.z) / span
      const x = (a.x + b.x) / 2,
        z = (a.z + b.z) / 2,
        y = streets.surface(x, z)
      gates.box(x, y + height / 2 - 0.08, z, span + 0.13, height + 0.16, 0.31, 0xe9e3d6, tx, tz)
      gates.box(x, y + 0.04, z, span + 0.14, 0.33, 0.35, 0xb9ae9c, tx, tz)
      gates.box(x, y + height + 0.026, z, span + 0.16, 0.072, 0.39, 0xb07151, tx, tz, true)
      // The short north infill already lies between two solid piers.
      if (!tieIn) {
        const steps = Math.ceil(span / 0.42)
        for (let j = 1; j <= steps; j++) {
          solids.push({ x: mix(a.x, b.x, j / steps), z: mix(a.z, b.z, j / steps), r: 0.22 })
        }
      }
      a = b
    }
  }

  function entrance(u: number, facing: number) {
    apron(u, facing)
    const left = point(u, -half),
      right = point(u, half)
    const floor = Math.max(streets.surface(left.x, left.z), streets.surface(right.x, right.z))
    const iron = facing < 0 ? 0x30453f : 0x3c494a
    function box(
      d: number,
      y: number,
      out: number,
      w: number,
      h: number,
      depth: number,
      tint: number,
      bottom = false,
    ) {
      const p = point(u, d)
      gates.box(p.x + ux * out * facing, floor + y, p.z + uz * out * facing, w, h, depth, tint, -uz, ux, bottom)
    }
    // Level paired leaves. Sink the feet of both posts through the crossfall.
    for (const side of [-1, 1]) {
      const post = side * 2.14
      box(post, 0.84, 0, 0.46, 2.06, 0.48, 0xeee7d9)
      box(post, 0.08, 0, 0.49, 0.48, 0.51, 0xb9ab98)
      box(post, 1.89, 0, 0.53, 0.08, 0.55, 0xc2ac8c, true)
      box(post, 1.96, 0, 0.56, 0.08, 0.58, 0xf5f1e5, true)
      const middle = side * 0.96
      box(middle, 0.34, 0, 1.84, 0.45, 0.05, iron)
      for (const y of [0.12, 0.58, 1.49, 1.65]) box(middle, y, 0, 1.88, 0.064, 0.082, iron, true)
      for (const d of [0.055, 1.862]) box(side * d, 0.89, 0, 0.076, 1.61, 0.094, iron)
      for (let j = 1; j < 10; j++) {
        box(side * (0.055 + (1.807 * j) / 10), 1.11, 0, 0.032, 1.04, 0.032, iron)
      }
      for (const y of [0.33, 1.49]) box(side * 1.89, y, 0.048, 0.15, 0.108, 0.056, 0x62645c, true)
    }
    // Entry phone and lock, on the street face only.
    box(facing * 2.14, 1.23, 0.265, 0.21, 0.32, 0.058, 0x736f65, true)
    box(facing * 2.14, 1.28, 0.299, 0.147, 0.116, 0.014, 0x222828)
    box(facing * 2.14, 1.145, 0.299, 0.05, 0.04, 0.015, 0xd3bc8a)
    box(0.088, 1, 0.052, 0.147, 0.223, 0.044, 0x54605a)
    box(0.137, 1.04, 0.09, 0.155, 0.03, 0.04, 0xc9b289, true)
    for (let j = 0; j <= 10; j++) {
      solids.push({ ...point(u, mix(-2.14, 2.14, j / 10)), r: j === 0 || j === 10 ? 0.33 : 0.23 })
    }
  }
  entrance(south, -1)
  entrance(north, 1)

  wing(south, -2.14, [
    [7.5, -5.03, 1.32],
    [8.45, -8.04, 1.15],
    [9.95, -8.62, 0.96],
  ])
  wing(south, 2.14, [
    [6.5, 4.33, 1.24],
    [6.8, 5.82, 1.03],
  ])
  wing(north, 2.14, [
    [105.3, 3.76, 1.28],
    [106.5, 5.68, 1.05],
  ])
  wing(north, -2.14, [[105.05, -2.81, 1.01]], true)

  const tar = colorMaterial(textures.worn)
  tar.polygonOffset = true
  tar.polygonOffsetFactor = tar.polygonOffsetUnits = -1
  surface.addTo(root, tar)
  const lime = colorMaterial(textures.plaster)
  lime.color.setRGB(3.6, 3.9, 4.4)
  gates.addTo(root, lime, true)
  root.visible = false
  return {
    root,
    solids,
    update(x, z, _time, range) {
      root.visible = Math.hypot(x + 1299, z - 1695) < Math.min(range, 235) + 56
    },
  }
}
