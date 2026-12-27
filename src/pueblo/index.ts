import { Group } from 'three'
import type { Assets } from '../world/assets.ts'
import { Batch, colorMaterial } from '../world/batch.ts'
import type { V } from '../world/batch.ts'
import { gate } from './sites.ts'
import { azulejo, entries } from './entries.ts'
import { paveLane } from './lane.ts'
import { houses } from './houses.ts'

const chalk = 0xfffbf2,
  oxide = 0x984f45,
  stone = 0xceb79c
const { x, z, ux, uz } = gate
const point = (u: number, h: number, d: number): V => [x + u * ux - d * uz, h, z + u * uz + d * ux]

// North entrance, seen from both Calle 8 and the private lane. The central
// opening, two pedestrian arches and espadaña share an axis. Proportions
// estimated from the street photograph in the R5133313 listing.
export function createPueblo({ streets, textures }: Assets) {
  const root = new Group(),
    wall = new Batch(),
    lane = new Batch()
  root.name = 'Pueblo de Guadalmina · Calle 8'
  const solids: { x: number; z: number; r: number }[] = []
  const base = streets.surface(x, z)
  const local = (u: number, h: number, d: number) => point(u, base + h, d)
  const box = (u: number, h: number, d: number, w: number, height: number, depth: number, color: number) => {
    const [a, y, b] = local(u, h, d)
    wall.box(a, y, b, w, height, depth, color, ux, uz, true)
  }
  const stop = (u: number, d: number, r: number) => {
    const [a, , b] = point(u, 0, d)
    solids.push({ x: a, z: b, r })
  }
  // A solid ribbon with a curved lower and/or upper edge. Close the reveal
  // even on the reverse side, where the bell is silhouetted against the sky.
  function ribbon(a: number, b: number, l: number, r: number, p: number, q: number, d: number, color: number) {
    for (const t of [-d, d])
      wall.quad(local(a, l, t), local(b, r, t), local(b, q, t), local(a, p, t), color, 1, 1, 0, 0, 0.86, 1)
    wall.quad(local(a, l, d), local(b, r, d), local(b, r, -d), local(a, l, -d), color, 1, 1, 0, 0, 0.69, 0.78)
    wall.quad(local(a, p, d), local(b, q, d), local(b, q, -d), local(a, p, -d), color)
  }
  function arch(
    u: number,
    radius: number,
    spring: number,
    rise: number,
    top: number,
    depth: number,
    steps: number,
  ) {
    let a = u - radius,
      l = spring
    for (let i = 1; i <= steps; i++) {
      const t = (Math.PI * i) / steps,
        b = u - radius * Math.cos(t),
        r = spring + rise * Math.sin(t)
      ribbon(a, b, l, r, top, top, depth, chalk)
      a = b
      l = r
    }
  }
  arch(0, 1.92, 2.72, 1.7, 4.72, 0.275, 18)
  // The moulding shares every spring and chord with the existing opening.
  // The front and soffit meet behind the raised limestone keystone.
  for (const sign of [-1, 1]) {
    const rim = (i: number, width: number, depth: number) => {
      const t = (Math.PI * i) / 18
      return local(-(1.92 + width) * Math.cos(t), 2.72 + (1.7 + width) * Math.sin(t), sign * depth)
    }
    for (let i = 0; i < 18; i++) {
      wall.quad(rim(i, 0, 0.275), rim(i + 1, 0, 0.275), rim(i + 1, 0, 0.34), rim(i, 0, 0.34), 0xbea78d)
      wall.quad(rim(i, 0, 0.34), rim(i + 1, 0, 0.34), rim(i + 1, 0.14, 0.34), rim(i, 0.14, 0.34), 0xead6ba)
      wall.quad(rim(i, 0.14, 0.34), rim(i + 1, 0.14, 0.34), rim(i + 1, 0.14, 0.275), rim(i, 0.14, 0.275), 0xf5e9d6)
    }
    box(0, 4.568, sign * 0.338, 0.31, 0.294, 0.14, stone)
    azulejo(wall, (u, h, d) => local(u, 5.438 + h, sign * (0.211 + d)), 0.29)
  }
  box(0, 4.77, 0, 5.04, 0.11, 0.72, oxide)
  box(0, 4.9, 0, 4.88, 0.15, 0.62, chalk)
  box(0, 5, 0, 4.98, 0.065, 0.71, oxide)
  for (const sign of [-1, 1]) {
    arch(2.96 * sign, 0.52, 2.36, 0.56, 3.13, 0.21, 10)
    box(2.96 * sign, 3.16, 0, 1.18, 0.08, 0.55, oxide)
    for (const [offset, width, h] of [
      [2.18, 0.52, 4.72],
      [3.7, 0.44, 3.13],
    ]) {
      const u = offset * sign
      box(u, h / 2 - 0.22, 0, width, h + 0.44, width + 0.12, chalk)
      box(u, 0.09, 0, width + 0.1, 0.75, width + 0.21, stone)
      box(u, 0.48, 0, width + 0.14, 0.07, width + 0.26, oxide)
      box(u, 2.62, 0, width + 0.12, 0.17, width + 0.24, chalk)
      box(u, 2.73, 0, width + 0.16, 0.073, width + 0.29, oxide)
      box(u, h, 0, width + 0.16, 0.105, width + 0.31, oxide)
      stop(u, 0, width / 2 + 0.06)
    }
    // Curved shoulders under the bell, flanked by two small pinnacles.
    for (let j = 0; j < 6; j++) {
      const a = 0.82 + j * 0.16,
        b = a + 0.16
      const curve = (v: number) => 5.045 + 0.77 * ((1.78 - v) / 0.96) ** 2.6
      const p = curve(a),
        q = curve(b)
      ribbon(sign * a, sign * b, 5.03, 5.03, p, q, 0.18, chalk)
      ribbon(sign * a, sign * b, p, q, p + 0.07, q + 0.07, 0.22, oxide)
    }
    box(sign * 2.16, 5.13, 0, 0.35, 0.24, 0.35, chalk)
    const [a, y, b] = local(sign * 2.16, 5.25, 0)
    wall.cylinder(a, y, b, 0.16, 0.025, 0.32, 6, stone)
    box(sign * 0.64, 5.93, 0, 0.36, 1.81, 0.42, chalk)
    for (const h of [5.86, 6.48, 6.85]) box(sign * 0.64, h, 0, 0.43, 0.075, 0.5, oxide)

    // Splayed returns meet the ends of the estate boundary, behind the kerb.
    const [ax, , az] = point(sign * 3.7, 0, 0)
    const [bx, bz] = sign < 0 ? [-1354.44, 1589.45] : [-1346.86, 1583.05]
    const dx = bx - ax,
      dz = bz - az,
      length = Math.hypot(dx, dz)
    const cx = (ax + bx) / 2,
      cz = (az + bz) / 2
    wall.box(cx, base + 0.46, cz, length, 1.62, 0.26, chalk, dx / length, dz / length)
    wall.box(cx, base + 1.31, cz, length, 0.09, 0.34, stone, dx / length, dz / length)
    const n = Math.ceil(length / 0.48)
    for (let i = 1; i < n; i++) solids.push({ x: ax + (dx * i) / n, z: az + (dz * i) / n, r: 0.19 })
  }
  box(0, 5.44, 0, 0.92, 0.83, 0.39, chalk)
  arch(0, 0.46, 6.48, 0.33, 6.895, 0.21, 10)
  for (let i = 0; i < 10; i++) {
    const a = (i - 5) * 0.124,
      b = a + 0.124
    const p = 7.22 - 0.79 * a * a,
      q = 7.22 - 0.79 * b * b
    ribbon(a, b, 6.895, 6.895, p, q, 0.21, chalk)
    ribbon(a, b, p, q, p + 0.09, q + 0.09, 0.255, oxide)
  }
  box(0, 6.54, 0, 0.96, 0.1, 0.14, 0x554235)
  box(0, 6.45, 0, 0.14, 0.2, 0.17, 0x43382c)
  wall.cylinder(x, base + 6.14, z, 0.19, 0.12, 0.37, 12, 0x886436)
  wall.cylinder(x, base + 6.37, z, 0.16, 0.155, 0.035, 12, 0xc29858)
  wall.cylinder(x, base + 6.025, z, 0.273, 0.26, 0.045, 12, 0x936d3b)
  wall.cylinder(x, base + 6.07, z, 0.26, 0.19, 0.075, 12, 0xb08c50)
  wall.cylinder(x, base + 5.99, z, 0.045, 0.04, 0.13, 6, 0x4c4030)

  // OSM node 5531029859: closed chain. Keep the collision line under
  // the span and both pedestrian passages open. Alternating open links
  // and edge-on links follow the same sag from either side of the gate.
  for (const side of [-1, 1]) {
    box(side * 1.8, 0.44, -0.76, 0.15, 1.12, 0.16, 0x434645)
    box(side * 1.8, 1.01, -0.76, 0.18, 0.06, 0.19, stone)
    box(side * 1.8, 0.9, -0.76, 0.165, 0.075, 0.17, oxide)
  }
  const link = (u: number, y: number, d = 0) => local(u, 0.47 + 0.146 * u * u + y, -0.76 + d)
  for (let i = -17; i <= 17; i++) {
    const a = i * 0.1
    if (i % 2) {
      const l = a - 0.062,
        r = a + 0.062
      wall.quad(link(l, -0.011), link(r, -0.011), link(r, 0.011), link(l, 0.011), 0x554e44)
      wall.quad(link(l, 0, -0.025), link(r, 0, -0.025), link(r, 0, 0.025), link(l, 0, 0.025), 0xc8bca5)
    } else {
      for (const s of [-1, 1]) {
        const l = a + s * 0.062,
          r = a + s * 0.044
        wall.quad(link(l, -0.026), link(r, -0.014), link(r, 0.014), link(l, 0.026), 0x766e61)
        wall.quad(
          link(a - 0.062, s * 0.026),
          link(a + 0.062, s * 0.026),
          link(a + 0.044, s * 0.014),
          link(a - 0.044, s * 0.014),
          s > 0 ? 0xe2d9c5 : 0x4c473e,
        )
      }
    }
  }
  for (let i = -4; i <= 4; i++) stop(i * 0.43, -0.76, 0.22)

  paveLane(streets, point, lane)
  const greenery = new Batch(),
    joinery = new Batch(),
    plaster = colorMaterial()
  entries(streets, wall, lane, greenery, solids)
  houses(streets, joinery, solids)
  wall.addTo(root, plaster, true)
  const trim = joinery.addTo(root, plaster, true)
  const paving = colorMaterial(textures.stone)
  paving.polygonOffset = true
  paving.polygonOffsetFactor = paving.polygonOffsetUnits = -1
  lane.addTo(root, paving)
  const foliage = colorMaterial(textures.foliage)
  foliage.alphaTest = 0.45
  greenery.addTo(root, foliage, true)
  return {
    root,
    solids,
    update(px: number, pz: number, _time: number, range: number, _evening: boolean, detail: number) {
      // Keep the gate silhouette at range. Only resolve window trim and
      // fine ironwork near the entrance and the first bend.
      root.visible = (px + 1371) ** 2 + (pz - 1652) ** 2 <= (range + 82) ** 2
      if (trim) trim.visible = (px + 1339) ** 2 + (pz - 1604) ** 2 < Math.min(detail + 8, 88) ** 2
    },
  }
}
