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
  const lips: V[][] = [[], []]
  const count = Math.ceil((north - south) / 1.65)
  for (let i = -1; i <= count + 1; i++) {
    const station = mix(south, north, i / count)
    // Meet the oblique walk on Calle 10 and the rounded road end on Calle 11.
    function vertex(d: number, lift: number, light: number, tint: number) {
      const u = i < 0 ? 5.28 - 0.2 * d : i > count ? length - Math.sqrt(25 - (offset(north) + d) ** 2) : station
      const { x, z } = point(u, d)
      const shade = (i === 0 || i === count ? 0.78 : 0.94) + 0.06 * Math.sin(u * 0.43 + 0.4 * d)
      const p: V = [x, streets.surface(x, z) + lift, z]
      if (i < 0 || i > count) lips[i < 0 ? 0 : 1].push(p)
      return surface.vertex(p, tint, x * 0.21, z * 0.21, light * shade)
    }
    // Each cross-section has a further three vertices per gutter.
    function join(a: number, b: number) {
      if (i < 0) return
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

  // Close the edge of the asphalt where it butts against the paving.
  for (const lip of lips) {
    for (let j = 1; j < widths.length; j++) {
      const a = lip[j - 1],
        b = lip[j]
      surface.quad(a, b, [b[0], b[1] - 0.05, b[2]], [a[0], a[1] - 0.05, a[2]], 0x655e51)
    }
  }

  function entrance(u: number, facing: number) {
    const left = point(u, -half),
      right = point(u, half)
    const floor = Math.max(streets.surface(left.x, left.z), streets.surface(right.x, right.z))
    const iron = facing < 0 ? 0x30453f : 0x3c494a
    function box(d: number, y: number, out: number, w: number, h: number, depth: number, tint: number) {
      const p = point(u, d)
      gates.box(p.x + ux * out * facing, floor + y, p.z + uz * out * facing, w, h, depth, tint, -uz, ux, true)
    }
    // Level paired leaves. Sink the feet of both posts through the crossfall.
    for (const side of [-1, 1]) {
      const post = side * 2.14
      box(post, 0.84, 0, 0.46, 2.06, 0.48, 0xeee7d9)
      box(post, 0.08, 0, 0.49, 0.48, 0.51, 0xb9ab98)
      box(post, 1.89, 0, 0.53, 0.08, 0.55, 0xc2ac8c)
      box(post, 1.96, 0, 0.56, 0.08, 0.58, 0xf5f1e5)
      const middle = side * 0.96
      box(middle, 0.34, 0, 1.84, 0.45, 0.05, iron)
      for (const y of [0.12, 0.58, 1.49, 1.65]) box(middle, y, 0, 1.88, 0.064, 0.082, iron)
      for (const d of [0.055, 1.862]) box(side * d, 0.89, 0, 0.076, 1.61, 0.094, iron)
      for (let j = 1; j < 10; j++) {
        box(side * (0.055 + (1.807 * j) / 10), 1.11, 0, 0.032, 1.04, 0.032, iron)
      }
      for (const y of [0.33, 1.49]) box(side * 1.89, y, 0.048, 0.15, 0.108, 0.056, 0x62645c)
    }
    // Entry phone and lock, on the street face only.
    box(facing * 2.14, 1.23, 0.265, 0.21, 0.32, 0.058, 0x736f65)
    box(facing * 2.14, 1.28, 0.299, 0.147, 0.116, 0.014, 0x222828)
    box(facing * 2.14, 1.145, 0.299, 0.05, 0.04, 0.015, 0xd3bc8a)
    box(0.088, 1, 0.052, 0.147, 0.223, 0.044, 0x54605a)
    box(0.137, 1.04, 0.09, 0.155, 0.03, 0.04, 0xc9b289)
    for (let j = 0; j <= 10; j++) {
      solids.push({ ...point(u, mix(-2.14, 2.14, j / 10)), r: j === 0 || j === 10 ? 0.33 : 0.23 })
    }
  }
  entrance(south, -1)
  entrance(north, 1)

  const tar = colorMaterial(textures.worn)
  tar.polygonOffset = true
  tar.polygonOffsetFactor = tar.polygonOffsetUnits = -1
  surface.addTo(root, tar)
  gates.addTo(root, colorMaterial(), true)
  root.visible = false
  return {
    root,
    solids,
    update(x, z, _time, range) {
      root.visible = Math.hypot(x + 1299, z - 1695) < Math.min(range, 235) + 56
    },
  }
}
