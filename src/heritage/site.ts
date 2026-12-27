import * as THREE from 'three'
import type { Streets } from '../world/town.ts'
import { Batch } from '../world/batch.ts'
import type { V } from '../world/batch.ts'

export type Solid = { x: number; z: number; r: number }
export type P = [number, number]
export type Frame = (u: number, y: number, depth: number) => V

/** X runs along this façade, Z points out of it. */
export function frame(x: number, z: number, angle: number): Frame {
  const a = Math.cos(angle),
    b = Math.sin(angle)
  return (u, y, d) => [x + u * a - d * b, y, z + u * b + d * a]
}

export class Site {
  readonly root = new THREE.Group()
  readonly near = new THREE.Group()
  readonly stone = new Batch()
  readonly lime = new Batch()
  readonly main = new Batch()
  readonly fine = new Batch()
  readonly panels = new Batch()
  readonly veil = new Batch()
  readonly radius: number
  private readonly project: Frame
  private readonly streets: Streets
  private readonly solids: Solid[]

  constructor(streets: Streets, solids: Solid[], name: string, x: number, z: number, radius: number, angle = 0) {
    this.root.name = name
    this.radius = radius
    this.streets = streets
    this.solids = solids
    this.project = frame(x, z, angle)
    this.root.position.set(x, streets.surface(x, z), z)
    this.root.rotation.y = -angle
    this.root.add(this.near)
  }

  ground(x: number, z: number) {
    const p = this.project(x, 0, z)
    return this.streets.surface(p[0], p[2]) - this.root.position.y
  }

  solid(u: number, v: number, r: number) {
    const [x, , z] = this.project(u, 0, v)
    this.solids.push({ x, z, r })
  }

  // Overlapping circles keep narrow walls solid, including at diagonal approaches.
  barrier([x, z]: P, [xx, zz]: P, r: number) {
    const n = Math.max(1, Math.ceil(Math.hypot(xx - x, zz - z) / (r * 1.7)))
    for (let i = 0; i <= n; i++) this.solid(x + ((xx - x) * i) / n, z + ((zz - z) * i) / n, r)
  }

  sign(row: number, face: Frame, u: number, y: number, d: number, w: number) {
    const h = w * 0.25
    this.panels.quad(
      face(u - w / 2, y, d),
      face(u + w / 2, y, d),
      face(u + w / 2, y + h, d),
      face(u - w / 2, y + h, d),
      0xffffff,
      0.984,
      0.243,
      0.008,
      (3 - row) * 0.25 + 0.0035,
    )
  }
}

export function tri(batch: Batch, a: V, b: V, c: V, tint: number) {
  const vertex = (p: V) => batch.vertex(p, tint, p[0] / 3.6, p[2] / 3.6)
  batch.triangle(vertex(a), vertex(b), vertex(c))
}

/** Sloping and diagonal members. Four sides, ends embedded in their supports. */
export function bar(batch: Batch, a: V, b: V, width: number, tint: number) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2]
  const horizontal = Math.hypot(dx, dz),
    length = Math.hypot(horizontal, dy)
  if (length < 1e-6) return
  const nx = horizontal ? -dz / horizontal : 1,
    nz = horizontal ? dx / horizontal : 0
  const corner = (p: V, i: number, j: number): V => [
    p[0] + ((i * nx - (j * nz * dy) / length) * width) / 2,
    p[1] + (((j * horizontal) / length) * width) / 2,
    p[2] + ((i * nz + (j * nx * dy) / length) * width) / 2,
  ]
  const ring = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]
  const start = ring.map(([i, j]) => corner(a, i, j))
  const end = ring.map(([i, j]) => corner(b, i, j))
  for (let k = 0; k < 4; k++) {
    const n = (k + 1) % 4
    batch.quad(start[k], start[n], end[n], end[k], tint)
  }
}

/** A round opening with a recessed inner surface and separate arch blocks. */
export function arch(
  batch: Batch,
  face: Frame,
  width: number,
  sill: number,
  spring: number,
  border: number,
  stone: number,
  inset: number,
  depth = 0.13,
) {
  const r = width / 2
  const archPoint = (t: number, radius: number, d: number) =>
    face(Math.cos(t) * radius, spring + Math.sin(t) * radius, d)
  const shade = 0x736457
  batch.quad(face(-r, sill, 0), face(r, sill, 0), face(r, spring, 0), face(-r, spring, 0), inset)
  for (const side of [-1, 1]) {
    const x = r * side,
      xx = (r + border) * side
    batch.quad(face(x, sill, 0), face(x, sill, depth), face(x, spring, depth), face(x, spring, 0), shade)
    batch.quad(face(x, sill, depth), face(xx, sill, depth), face(xx, spring, depth), face(x, spring, depth), stone)
    batch.quad(face(xx, sill, 0), face(xx, sill, depth), face(xx, spring, depth), face(xx, spring, 0), stone)
  }
  for (let i = 0; i < 13; i++) {
    const a = (i * Math.PI) / 13,
      b = ((i + 1) * Math.PI) / 13
    const p = archPoint(a, r, 0),
      q = archPoint(b, r, 0)
    tri(batch, face(0, spring, 0), p, q, inset)
    const s = archPoint(a, r, depth),
      t = archPoint(b, r, depth)
    batch.quad(p, q, t, s, shade)
    batch.quad(
      s,
      archPoint(a, r + border, depth),
      archPoint(b, r + border, depth),
      t,
      stone,
      1,
      1,
      0,
      0,
      i % 3 ? 0.9 : 0.78,
      1,
    )
    batch.quad(
      archPoint(a, r + border, 0),
      archPoint(b, r + border, 0),
      archPoint(b, r + border, depth),
      archPoint(a, r + border, depth),
      stone,
    )
  }
}
