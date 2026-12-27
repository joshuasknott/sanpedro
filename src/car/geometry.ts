import { BufferGeometry, Color, Float32BufferAttribute, Mesh } from 'three'
import type { Group, Material } from 'three'

// All dimensions are metres. Surfaces use [0,1] parameters in both directions.
export type V = [number, number, number]
export type Surface = (u: number, v: number) => V
export type Curve = (u: number) => V
export type Tint = number | ((u: number, v: number) => number)
export const up: V = [0, 1, 0]
const out: V = [1, 0, 0]
export const aft: V = [0, 0, 1]
export const tau = Math.PI * 2
export const sides = [-1, 1] as const
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp = (x: number) => Math.max(0, Math.min(1, x))
export function smooth(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const sum = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const between = (a: V, b: V, t: number): V => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
export const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: V) => {
  const d = Math.hypot(...a) || 1
  return [a[0] / d, a[1] / d, a[2] / d] as V
}
export const arc = (u: number, n = 1): [number, number] => {
  const c = Math.cos(tau * u),
    s = Math.sin(tau * u)
  return [
    Math.abs(c) < 1e-12 ? 0 : Math.sign(c) * Math.abs(c) ** n,
    Math.abs(s) < 1e-12 ? 0 : Math.sign(s) * Math.abs(s) ** n,
  ]
}

/** Hermite interpolation with shared station tangents. */
export function profile(points: [number, number][]) {
  const last = points.length - 1
  const slopes = points.map((p, i) => {
    const a = points[Math.max(0, i - 1)],
      b = points[Math.min(last, i + 1)]
    // Preserve horizontal tangents at the crests of the wings.
    if (i && i < last && (p[1] - a[1]) * (b[1] - p[1]) <= 0) return 0
    return (b[1] - a[1]) / (b[0] - a[0])
  })
  return (s: number) => {
    let i = 0
    while (i < last - 1 && points[i + 1][0] < s) i++
    const [x, y] = points[i],
      [z, w] = points[i + 1],
      d = z - x
    const t = clamp((s - x) / d)
    return mix(y, w, t * t * (3 - 2 * t)) + d * t * (1 - t) * mix(slopes[i], -slopes[i + 1], t)
  }
}

const palette = new Map<number, number[]>()
function linear(hex: number) {
  let c = palette.get(hex)
  if (!c) {
    c = new Color(hex).toArray()
    palette.set(hex, c)
  }
  return c
}

/** Collect the parts of a material directly into one indexed mesh. */
export class Batch {
  private points: number[] = []
  private colors: number[] = []
  private faces: number[] = []
  private borders: number[] = []

  protected get vertexCount() {
    return this.points.length / 3
  }

  clone() {
    const batch = new Batch()
    batch.points = this.points.slice()
    batch.colors = this.colors.slice()
    batch.faces = this.faces.slice()
    batch.borders = this.borders.slice()
    return batch
  }

  // The hint points out of the surface near its centre. Closed sections share
  // indices at the seam so a highlight can travel all the way around the part.
  grid(n: number, m: number, at: Surface, hint: V | boolean, tint: Tint = 0xffffff, loop = false) {
    const solid = typeof tint === 'number' ? linear(tint) : null
    let reverse = hint === true
    if (typeof hint !== 'boolean') {
      const a = at(0.5, 0.5)
      const du = sum(at(0.501, 0.5), a, -1),
        dv = sum(at(0.5, 0.501), a, -1)
      reverse = dot(cross(du, dv), hint) < 0
    }
    let last = 0,
      lastPole = false
    for (let j = 0; j <= m; j++) {
      const v = j / m,
        row = this.points.length / 3
      // Use a triangle fan at a pole instead of a ring of coincident vertices.
      const pole = loop && (j === 0 || j === m) && Math.hypot(...sum(at(0, v), at(0.5, v), -1)) < 1e-7
      const stride = pole ? 1 : loop ? n : n + 1
      for (let i = 0; i < stride; i++) {
        const u = i / n
        const p = at(u, v)
        this.points.push(p[0], p[1], p[2])
        const c = solid ?? linear((tint as (u: number, v: number) => number)(u, v))
        this.colors.push(c[0], c[1], c[2])
        if (!loop && (i === 0 || i === n || j === 0 || j === m)) this.borders.push(row + i)
      }
      if (j > 0)
        for (let i = 0; i < n; i++) {
          const next = loop && i === n - 1 ? 0 : i + 1
          const a = last + i,
            b = lastPole ? last : last + next
          const c = pole ? row : row + i,
            d = row + next
          if (!lastPole) this.faces.push(a, reverse ? c : b, reverse ? b : c)
          if (!pole) this.faces.push(b, reverse ? c : d, reverse ? d : c)
        }
      last = row
      lastPole = pole
    }
  }

  tube(curve: Curve, steps: number, radius: number, color = 0xffffff, facets = 4, closed = false) {
    const line = Array.from({ length: steps + 1 }, (_, i) => curve(i / steps))
    const axes: [V, V][] = []
    for (let i = 0; i <= steps; i++) {
      const prev = line[i === 0 ? (closed ? steps - 1 : 0) : i - 1]
      const next = line[i === steps ? (closed ? 1 : steps) : i + 1]
      const dir = unit(sum(next, prev, -1))
      const ref = i ? axes[i - 1][0] : Math.abs(dir[1]) > 0.85 ? out : up
      const b = unit(cross(dir, ref))
      axes.push([cross(b, dir), b])
    }
    if (closed) axes[steps] = axes[0]
    this.grid(
      facets,
      steps,
      (u, v) => {
        const i = Math.round(v * steps),
          [a, b] = axes[i],
          [x, y] = arc(u)
        return sum(sum(line[i], a, x * radius), b, y * radius)
      },
      false,
      color,
      true,
    )
  }

  // A rounded solid, with optional local deformation for seats, fairings, etc.
  oval(center: V, radii: V, color: number, exponent = 1, n = 10, m = 6, deform?: (p: V) => V) {
    this.grid(
      n,
      m,
      (u, v) => {
        const [x, z] = arc(u, exponent),
          [r, y] = arc(v * 0.5 - 0.25, exponent)
        const p: V = [center[0] + radii[0] * x * r, center[1] + radii[1] * y, center[2] + radii[2] * z * r]
        return deform ? deform(p) : p
      },
      true,
      color,
      true,
    )
  }

  build(smoothSeams = false) {
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(this.points, 3))
    geo.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    geo.setIndex(this.faces)
    geo.computeVertexNormals()
    if (smoothSeams) {
      // Match derivatives across adjoining lofts, retaining crisp folded edges.
      const normals = geo.getAttribute('normal')
      const groups = new Map<string, number>()
      for (const b of this.borders) {
        const i = b * 3
        const key =
          Math.round(this.points[i] * 1e5) +
          '/' +
          Math.round(this.points[i + 1] * 1e5) +
          '/' +
          Math.round(this.points[i + 2] * 1e5)
        const a = groups.get(key)
        if (a === undefined) {
          groups.set(key, b)
          continue
        }
        const n: V = [normals.getX(a), normals.getY(a), normals.getZ(a)]
        const q: V = [normals.getX(b), normals.getY(b), normals.getZ(b)]
        if (dot(n, q) < 0.64) continue
        const r = unit(sum(n, q))
        normals.setXYZ(a, ...r)
        normals.setXYZ(b, ...r)
      }
    }
    return geo
  }

  mount(parent: Group, material: Material, name: string, smoothSeams = false) {
    return mount(parent, this.build(smoothSeams), material, name)
  }
}

export function mount(parent: Group, geometry: BufferGeometry, material: Material, name: string) {
  const mesh = new Mesh(geometry, material)
  mesh.name = name
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

// Keep the amber lenses in the reflector batch. Only these surfaces get a
// nonzero U coordinate, signed by the side of the car.
class Reflectors extends Batch {
  private readonly lenses: [start: number, end: number, side: number][] = []

  indicator(side: number, draw: (lens: Batch) => void) {
    const start = this.vertexCount
    draw(this)
    this.lenses.push([start, this.vertexCount, side])
  }

  build() {
    const geo = super.build()
    const uv = new Float32BufferAttribute(this.vertexCount * 2, 2)
    for (const [start, end, side] of this.lenses) {
      for (let i = start; i < end; i++) uv.setX(i, side)
    }
    geo.setAttribute('uv', uv)
    return geo
  }
}

export class Coachwork {
  paint = new Batch()
  trim = new Batch()
  alloy = new Batch()
  cabin = new Batch()
  glass = new Batch()
  covers = new Batch()
  optics = new Reflectors()
  head = new Batch()
  tail = new Batch()
  brake = new Batch()
  reverse = new Batch()
}
