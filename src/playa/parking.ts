import { Group } from 'three'
import { random } from '../math.ts'
import type { District } from '../view/scene.ts'
import type { Assets } from '../world/assets.ts'
import { Batch, colorMaterial, type V } from '../world/batch.ts'
import { bayDepth, rows } from './parkingSite.ts'

export function createParking({ streets, textures }: Assets): District {
  const root = new Group()
  root.name = 'Guadalmina Playa · aparcamientos'
  const surface = new Batch(),
    trim = new Batch()
  const tone = random(10102)
  for (const row of rows) {
    const { at, pitch, count, length, garden } = row
    function point(u: number, d: number, lift: number): V {
      const { x, z } = at(u, d)
      return [x, streets.surface(x, z) + lift, z]
    }
    // The OSM polygons end at the painted toes. Carry the same course of
    // aggregate to the bumper overhang, stopping short of the drive aisle.
    // Shared vertices pick out the darker gutter and the wheel tracks.
    const depths = [0, 0.22, 1.25, 2.49, 3.73, bayDepth]
    const cols = count * 4
    for (let i = 0; i <= cols; i++) {
      const u = (i * pitch) / 4
      for (let j = 0; j < depths.length; j++) {
        const d = depths[j]
        const p = point(u, d, 0.014)
        const shade = j === 0 ? 0.51 : j === 1 ? 0.89 : j === 5 ? 0.86 : i % 2 ? 0.92 : 1.05
        const k = surface.vertex(p, 0xecf1f8, p[0] * 0.19, p[2] * 0.19, (1.28 + tone() * 0.16) * shade)
        if (i && j) {
          const prev = k - depths.length
          surface.triangle(prev - 1, prev, k)
          surface.triangle(prev - 1, k, k - 1)
        }
      }
    }

    // Subdivide the worn paint so the long strokes stay on the surveyed
    // grade. Use short gaps, small width variations and faded outer ends.
    function mark(a: number, b: number, c: number, d: number, light: number) {
      trim.quad(
        point(a, c, 0.024),
        point(a, d, 0.024),
        point(b, d, 0.024),
        point(b, c, 0.024),
        0xefeadd,
        1,
        1,
        0,
        0,
        light,
        light * (0.78 + tone() * 0.24),
      )
    }
    const toe = garden === 'lawn' ? 3.92 : 3.78
    for (let i = 0; i <= count; i++) {
      const u = i * pitch,
        half = 0.045 + 0.01 * tone(),
        strength = 0.62 + 0.31 * tone()
      for (let j = 0; j < 4; j++) {
        const d = 0.09 + (j * (toe - 0.09)) / 4
        const gap = tone() < 0.13 ? 0.11 * tone() : 0
        mark(u - half, u + half, d + gap, d + (toe - 0.09) / 4, strength * (0.75 + 0.25 * tone()))
      }
      if (i < count) {
        mark(u + half, u + pitch / 2, toe - 0.09, toe, strength * 0.87)
        mark(u + pitch / 2, u + pitch - 0.056, toe - 0.09, toe, strength * 0.78)
      }
    }

    // Short precast kerb lengths. Shift back along u to keep the joints
    // square to the kerb, independently of the angle of the painted stalls.
    const n = Math.ceil(length / 1.24)
    for (let i = 0; i < n; i++) {
      const start = (i * length) / n,
        end = ((i + 1) * length) / n - 0.012
      const p = (u: number, d: number, h: number) => point(u - d * row.skew, d, h)
      function edge(d: number, y: number, v: number, h: number, tint: number) {
        trim.quad(p(start, d, y), p(end, d, y), p(end, v, h), p(start, v, h), tint)
      }
      const tint = [0xded5c4, 0xe4dac8, 0xd1cabc][i % 3]
      edge(0, -0.035, 0, 0.103, 0x968f80)
      edge(0, 0.103, -0.036, 0.135, 0xefe6d6)
      edge(-0.036, 0.135, -0.215, 0.135, tint)
      edge(-0.215, 0.135, -0.215, -0.04, 0xa39987)
      if (i === 0 || i === n - 1) {
        const u = i === 0 ? start : end
        trim.quad(p(u, 0, -0.035), p(u, 0, 0.103), p(u, -0.215, 0.135), p(u, -0.215, -0.035), 0xb5ad9c)
      }
      if (garden === 'lawn' || (garden === 'wall' && start >= 5)) {
        // Terracotta top course along the two eastern garden edges. Stop
        // short of the existing wall return.
        edge(-0.215, 0.089, -0.83, 0.089, i % 4 === 0 ? 0xc48166 : 0xb5745d)
        edge(-0.83, 0.089, -0.83, -0.03, 0x855741)
      }
    }
    // Dark inlets visible against the back of the empty eastern row.
    if (garden === 'wall') {
      for (const u of [3.5 * pitch, 8.5 * pitch]) {
        const plate = (a: number, b: number, d: number, e: number, h: number, tint: number) =>
          trim.quad(point(a, d, h), point(a, e, h), point(b, e, h), point(b, d, h), tint)
        plate(u - 0.53, u + 0.53, 0.057, 0.39, 0.026, 0x383835)
        for (let j = -6; j <= 6; j++)
          plate(u + 0.074 * j - 0.017, u + 0.074 * j + 0.017, 0.085, 0.36, 0.032, 0x817c70)
      }
    }
  }

  const tar = colorMaterial(textures.worn)
  tar.polygonOffset = true
  tar.polygonOffsetFactor = tar.polygonOffsetUnits = -1
  surface.addTo(root, tar)
  const paint = colorMaterial()
  paint.polygonOffset = true
  paint.polygonOffsetFactor = paint.polygonOffsetUnits = -1
  const details = trim.addTo(root, paint)!
  root.visible = false
  return {
    root,
    // The low kerbs are walkable. Parking registers the cars' collision.
    solids: [],
    update(x, z, _time, range, _evening, detail) {
      const distance2 = (x + 1240) ** 2 + (z - 1762) ** 2
      root.visible = distance2 < (range + 94) ** 2
      details.visible = distance2 < (detail + 94) ** 2
    },
  }
}
