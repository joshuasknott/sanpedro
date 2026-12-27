export const TAU = 2 * Math.PI
export const clamp = (v: number, lo = 0, hi = 1) => Math.min(Math.max(v, lo), hi)
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const damp = (a: number, b: number, k: number, dt: number) => mix(a, b, 1 - Math.exp(-k * dt))
export function ease(t: number) {
  t = clamp(t)
  return t * t * (3 - t * 2)
}
export const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export const heading = (dx: number, dz: number) => Math.atan2(-dx, -dz)
export interface Point {
  x: number
  z: number
}
export interface Pose extends Point {
  yaw: number
}
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

export function random(seed: number) {
  let state = seed | 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) | 0
    return (state >>> 0) / 4294967296
  }
}

export function edges(
  points: number[],
  fn: (x: number, z: number, xx: number, zz: number, i: number) => void,
  closed = true,
) {
  for (let i = 0, end = points.length - (closed ? 0 : 2); i < end; i += 2) {
    const j = (i + 2) % points.length
    fn(points[i], points[i + 1], points[j], points[j + 1], i)
  }
}

export function centroid(points: number[]): Point {
  let x = 0,
    z = 0
  for (let i = 0; i < points.length; i += 2) {
    x += points[i]
    z += points[i + 1]
  }
  return { x: (x * 2) / points.length, z: (z * 2) / points.length }
}

export function inside(x: number, z: number, p: number[]) {
  let odd = false
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i])
      odd = !odd
  }
  return odd
}

export class Grid<T> {
  readonly cells = new Map<number, T[]>()
  readonly step: number
  constructor(step: number) {
    this.step = step
  }
  add(x: number, z: number, item: T, r: number, xx = x, zz = z) {
    const s = this.step
    const xmax = Math.floor((Math.max(x, xx) + r) / s),
      zmax = Math.floor((Math.max(z, zz) + r) / s)
    for (let i = Math.floor((Math.min(x, xx) - r) / s); i <= xmax; i++) {
      for (let j = Math.floor((Math.min(z, zz) - r) / s); j <= zmax; j++) {
        const key = i * 65536 + j
        const cell = this.cells.get(key)
        if (cell) cell.push(item)
        else this.cells.set(key, [item])
      }
    }
  }
  at(x: number, z: number): readonly T[] {
    return this.cells.get(Math.floor(x / this.step) * 65536 + Math.floor(z / this.step)) ?? EMPTY
  }
}
const EMPTY: readonly never[] = []
