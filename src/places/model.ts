import * as THREE from 'three'
import { Batch, type V } from '../world/batch.ts'
import { TAU } from '../math.ts'
import type { Streets } from '../world/town.ts'

export type Plan = [x: number, z: number]
export type Solid = { x: number; z: number; r: number }

export function frame(x: number, z: number, angle: number) {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return (u: number, v: number): Plan => [x + u * c - v * s, z + u * s + v * c]
}

export const point = ([x, z]: Plan, y: number): V => [x, y, z]
export const move = (a: V, x: number, y: number, z: number): V => [a[0] + x, a[1] + y, a[2] + z]
export const polar = (x: number, z: number, r: number, t: number): Plan => [
  x + Math.sin(t) * r,
  z + Math.cos(t) * r,
]

export class Masonry extends Batch {
  tri(a: V, b: V, c: V, color: number) {
    this.triangle(this.vertex(a, color), this.vertex(b, color), this.vertex(c, color))
  }

  // Closed rings perpendicular to a rail, rigging wire or sculpted limb.
  rod(a: V, b: V, radius: number, color: number, sides = 6, end = radius) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
    const u = new THREE.Vector3(0, 1, 0)
    if (Math.abs(d.y) > 0.98) u.set(1, 0, 0)
    u.cross(d).normalize()
    const v = d.clone().cross(u)
    const ring = (o: V, r: number, i: number): V => {
      const c = Math.cos((i * TAU) / sides) * r,
        s = Math.sin((i * TAU) / sides) * r
      return move(o, u.x * c + v.x * s, u.y * c + v.y * s, u.z * c + v.z * s)
    }
    let p = ring(a, radius, 0),
      q = ring(b, end, 0)
    for (let i = 1; i <= sides; i++) {
      const pp = ring(a, radius, i),
        qq = ring(b, end, i)
      this.quad(p, pp, qq, q, color)
      p = pp
      q = qq
    }
  }

  // Squashed ellipsoids, including explicitly closed poles. Use smooth
  // shared ring normals for cast pieces, contrasting the cut masonry.
  oval(o: V, rx: number, ry: number, rz: number, color: number, sides = 9, rings = 6) {
    let last = [this.vertex(move(o, 0, -ry, 0), color)]
    for (let j = 1; j <= rings; j++) {
      const a = Math.PI * (j / rings - 0.5)
      const curr: number[] = []
      for (let i = 0; i < (j === rings ? 1 : sides); i++) {
        const b = (TAU * i) / sides
        curr.push(
          this.vertex(
            move(o, Math.sin(b) * rx * Math.cos(a), ry * Math.sin(a), Math.cos(b) * rz * Math.cos(a)),
            color,
          ),
        )
      }
      for (let i = 0; i < sides; i++) {
        const k = (i + 1) % sides
        if (j > 1) this.triangle(last[i], last[k], curr[i] ?? curr[0])
        if (j < rings) this.triangle(last[k] ?? last[0], curr[k], curr[i])
      }
      last = curr
    }
  }
}

export class Place {
  readonly stone = new Masonry()
  readonly near = new Masonry()
  readonly water = new Batch()
  readonly spray = new Batch()
  readonly solids: Solid[] = []
  readonly streets: Streets

  constructor(streets: Streets) {
    this.streets = streets
  }

  floor(x: number, z: number) {
    return this.streets.index ? this.streets.surface(x, z) : this.streets.height(x, z) + 0.135
  }

  surface(p: Plan, rise: number): V {
    return point(p, this.floor(...p) + rise)
  }

  solid(x: number, z: number, r: number) {
    this.solids.push({ x, z, r })
  }
}

export type Sculpt = (x: number, h: number, z: number) => V
type Section = [h: number, rx: number, rz: number, z?: number, x?: number]

// Elliptical sections give sculpted figures a continuous silhouette.
export function shape(m: Masonry, at: Sculpt, profile: Section[], color: number, folds = 0) {
  const n = folds ? 20 : 12
  const row = ([h, rx, rz, z = 0, x = 0]: Section) => {
    const indices = []
    for (let i = 0; i < n; i++) {
      const t = (TAU * i) / n,
        k = 1 + folds * Math.sin(7 * t + h * 1.7)
      indices.push(
        m.vertex(
          at(x + k * rx * Math.sin(t), h, z + k * rz * Math.cos(t)),
          color,
          0,
          0,
          1 + 0.09 * Math.cos(5 * t + h),
        ),
      )
    }
    return indices
  }
  let a = row(profile[0])
  for (let i = 1; i < n - 1; i++) m.triangle(a[0], a[i + 1], a[i])
  for (const r of profile.slice(1)) {
    const b = row(r)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      m.triangle(a[i], a[j], b[j])
      m.triangle(a[i], b[j], b[i])
    }
    a = b
  }
  for (let i = 1; i < n - 1; i++) m.triangle(a[0], a[i], a[i + 1])
}
