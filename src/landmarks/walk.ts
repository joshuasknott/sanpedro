import { CubicBezierCurve3, CurvePath, Vector3 } from 'three'
import { clamp, distance, ease, Grid, mix, type Point } from '../math.ts'
import type { Disc } from '../game/collision.ts'
import {
  churchFront,
  churchYaw,
  eastFork,
  join,
  routes,
  split,
  westFork,
  type Height,
  type Point as Knot,
} from './sites.ts'

interface Vertex extends Point {
  y: number
}
interface Section extends Vertex {
  nx: number
  nz: number
  w: number
  bank: number
  fork?: Section
}
interface Panel {
  a: Vertex
  b: Vertex
  c: Vertex
  d: Vertex
}

function section([x, z]: Knot, y: number, width: number, angle: number): Section {
  return { x, z, y, nx: -Math.sin(angle), nz: Math.cos(angle), w: width / 2, bank: 0 }
}

function at(p: Section, side: number, along = 0): Vertex {
  return { x: p.x + side * p.nx + along * p.nz, z: p.z + side * p.nz - along * p.nx, y: p.y + side * p.bank }
}

function branch(p: Section, side: number) {
  return { ...p, fork: p, ...at(p, (side * p.w) / 2), w: p.w / 2 }
}

// Match the visual bridge's arc length samples and width tapers without building
// a second set of meshes and textures. The tests compare against the actual boards.
function path(
  start: Section,
  knots: readonly Knot[],
  end: Section,
  width: number,
  rise = (_t: number) => 0,
  spacing = 1.48,
  steps?: number,
) {
  const points = [
    new Vector3(start.x, 0, start.z),
    ...knots.map(([x, z]) => new Vector3(x, 0, z)),
    new Vector3(end.x, 0, end.z),
  ]
  const dir = points.map((_, i) =>
    i === 0
      ? new Vector3(start.nz, 0, -start.nx)
      : i === points.length - 1
        ? new Vector3(end.nz, 0, -end.nx)
        : points[i + 1]
            .clone()
            .sub(points[i - 1])
            .normalize(),
  )
  const curve = new CurvePath<Vector3>()
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      k = a.distanceTo(b) / 3
    const segment = new CubicBezierCurve3(
      a,
      a.clone().addScaledVector(dir[i - 1], k),
      b.clone().addScaledVector(dir[i], -k),
      b,
    )
    segment.arcLengthDivisions = 16
    curve.add(segment)
  }
  const length = curve.getLength(),
    n = steps ?? Math.ceil(length / spacing)
  const taper = Math.min(length / 2, 9),
    half = width / 2
  const samples = [start]
  for (let i = 1; i < n; i++) {
    const t = i / n,
      { x, z } = curve.getPoint(t),
      tangent = curve.getTangent(t)
    const w =
      half +
      (start.w - half) * (1 - ease((length * t) / taper)) +
      (end.w - half) * (1 - ease((length * (1 - t)) / taper))
    samples.push({ x, z, y: mix(start.y, end.y, t) + rise(t), w, nx: -tangent.z, nz: tangent.x, bank: 0 })
  }
  samples.push(end)
  return samples
}

function triangle(p: Point, a: Vertex, b: Vertex, c: Vertex) {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    ex = c.x - a.x,
    ez = c.z - a.z
  const det = dx * ez - dz * ex
  if (Math.abs(det) < 1e-9) return
  const u = ((p.x - a.x) * ez - (p.z - a.z) * ex) / det
  const v = (dx * (p.z - a.z) - dz * (p.x - a.x)) / det
  if (u >= -1e-7 && v >= -1e-7 && u + v <= 1.0000001) return a.y + u * (b.y - a.y) + v * (c.y - a.y)
}

function slide(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x,
    dz = b.z - a.z
  const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz))
  const x = p.x - a.x - dx * t,
    z = p.z - a.z - dz * t
  const d2 = x * x + z * z
  if (d2 > 0 && d2 < 0.28 ** 2) {
    const push = 0.28 / Math.sqrt(d2) - 1
    p.x += x * push
    p.z += z * push
  }
}

function churchSteps(height: Height, solids: Disc[]) {
  const [x, z] = churchFront,
    c = Math.cos(churchYaw),
    s = Math.sin(churchYaw)
  const base = height(x + s * 3.6, z + c * 3.6) + 0.142
  const add = (u: number, v: number, r: number) => solids.push({ x: x + c * u + s * v, z: z - s * u + c * v, r })
  // Solid nave, close-spaced perimeter, closed gates and stair cheeks.
  for (let i = -2; i <= 2; i++) for (let j = 0; j <= 8; j++) add(i * 3.45, -2.85 - j * 3.6, 2.8)
  for (let i = 0; i <= 32; i++) {
    const u = (i - 16) * 0.575
    add(u, -34.15, 0.52)
    add(u, Math.abs(u) < 4.5 && Math.abs(Math.abs(u) - 1.66) > 0.5 ? -0.68 : -0.4, 0.52)
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 56; i++) add(side * 9.29, -0.45 - i * 0.6, 0.52)
    for (let i = 0; i <= 10; i++) add(side * 8.56, 0.33 * i, 0.25)
  }
  return (p: Point) => {
    const u = (p.x - x) * c - (p.z - z) * s,
      v = (p.x - x) * s + (p.z - z) * c
    if (Math.abs(u) > 8.32 || v < 0 || v > 3.63) return
    const du = clamp(u, -8, 8) - u,
      dv = Math.max(0.44 - v, 0)
    p.x += c * du + s * dv
    p.z += c * dv - s * du
    return base + Math.min(8, 1 + Math.floor((3.63 - v) / 0.385)) * 0.16
  }
}

export function createCrossing(height: Height) {
  const solids: Disc[] = []
  const church = churchSteps(height, solids)
  const panels = new Grid<Panel>(4)
  const ends: Section[] = []
  const runs: Section[][] = []
  function threshold(point: Knot, width: number, angle: number) {
    const p = section(point, height(...point), width, angle)
    const a = at(p, -p.w),
      b = at(p, p.w)
    const left = height(a.x, a.z),
      right = height(b.x, b.z)
    p.y = Math.max(p.y, (left + right) / 2) + 0.154
    p.bank = (right - left) / width
    ends.push(p)
    return p
  }

  function run(points: Section[], piers: number[], landings?: number[]) {
    runs.push(points)
    const n = points.length - 1
    for (const t of piers) {
      const p = points[Math.round(t * n)],
        spread = Math.min(0.87, p.w - 0.44)
      for (const side of [-1, 1])
        for (const row of [-1, 1]) {
          const { x, z } = at(p, spread * (0.6 * side + 0.82 * row), row * 0.67 - side * 0.71)
          solids.push({ x, z, r: 0.32 })
        }
    }
    const rise = (points[n].y - points[0].y) / (n - (landings?.length ?? 0))
    let y = points[0].y
    for (let i = 1; i <= n; i++) {
      const p = points[i - 1],
        q = points[i]
      const a = at(p, -p.w),
        b = at(p, p.w),
        c = at(q, q.w),
        d = at(q, -q.w)
      if (landings) {
        const next = y + (landings.includes(i) ? 0 : rise),
          top = Math.max(y, next)
        a.y += top - p.y
        b.y += top - p.y
        c.y += top - q.y
        d.y += top - q.y
        y = next
      }
      panels.add(p.x, p.z, { a, b, c, d }, Math.max(p.w, q.w) + 0.5, q.x, q.z)
      // Block the low soffit on the ground. Leave room to approach each lip
      // before ground collision gives way to the deck.
      const x = (p.x + q.x) / 2,
        z = (p.z + q.z) / 2
      if ((a.y + c.y) / 2 - height(x, z) > (landings ? 2.32 : 2.86)) continue
      const count = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.78)
      for (let j = 0; j < count; j++) {
        const t = (j + 0.5) / count,
          cx = mix(p.x, q.x, t),
          cz = mix(p.z, q.z, t)
        if (ends.some((e) => Math.hypot(cx - e.x, cz - e.z) < 1.1)) continue
        for (const side of [-1, 0, 1]) {
          const offset = side * (p.w - 0.49)
          solids.push({ x: cx + offset * p.nx, z: cz + offset * p.nz, r: 0.61 })
        }
      }
    }
  }

  const anchor = (point: Knot, h: number, angle: number) => section(point, height(...point) + h, 5.8, angle)
  const west = anchor(westFork, 5.64, -0.75),
    fork = anchor(split, 6.31, -0.71)
  const link = anchor(join, 6.19, -0.72),
    east = anchor(eastFork, 6.37, -0.78)
  const foot = threshold(routes.westSteps[0], 2.52, -0.812)
  const landing = section(routes.westSteps[1], foot.y + 5.29, 2.52, -0.812)
  run(path(foot, [], landing, 2.52, undefined, 1, 31), [], [])
  run(path(landing, routes.westSteps.slice(2, -1), branch(west, 1), 2.52), [0.03])
  run(
    path(threshold(routes.westRamp[0], 3.04, -0.66), routes.westRamp.slice(1, -1), branch(west, -1), 3.04),
    [0.23, 0.47, 0.73],
  )
  run(
    path(west, routes.westSpan.slice(1, -1), fork, 4.32, (t) => 0.21 * Math.sin(t * Math.PI)),
    [0.08],
  )
  run(
    path(
      branch(fork, -1),
      routes.waves.slice(1, -1),
      branch(link, -1),
      3.02,
      (t) => (0.34 - 0.99 * Math.cos(t * 6 * Math.PI)) * ease(Math.min(t, 1 - t) / 0.13),
      0.74,
    ),
    [0.115, 0.39, 0.68, 0.935],
  )
  run(
    path(
      branch(fork, 1),
      routes.bypass.slice(1, -1),
      branch(link, 1),
      3.04,
      (t) => -0.27 * Math.sin(Math.PI * t) + 0.19 * Math.sin(4 * Math.PI * t),
    ),
    [0.19, 0.5, 0.79],
  )
  run(
    path(link, routes.eastSpan.slice(1, -1), east, 4.15, (t) => 0.19 * Math.sin(t * Math.PI)),
    [0.39],
  )
  run(
    path(
      branch(east, -1),
      routes.eastRamp.slice(1, -1),
      threshold(routes.eastRamp[5], 3.04, -0.62),
      3.04,
      (t) => 0.2 * Math.sin(Math.PI * t),
    ),
    [0.19, 0.44, 0.68, 0.83],
  )
  const base = threshold(routes.eastSteps[9], 2.16, -0.64)
  const head = section([-1.8, -266.24], base.y + 3.15, 2.16, -0.3)
  run(path(branch(east, 1), routes.eastSteps.slice(1, 4), head, 2.8), [0.24, 0.59, 1])
  const stairs = path(
    head,
    [[0.7, -267.18], [1.64, -268.36], [2.82, -269.93], ...routes.eastSteps.slice(6, -1)],
    base,
    2.16,
    undefined,
    1,
    32,
  )
  run(stairs, [], [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 24, 25, 26, 27])
  for (const side of [-1, 1]) {
    const { x, z } = at(stairs[14], side * 0.67)
    solids.push({ x, z, r: 0.15 })
  }

  function deck(p: Point) {
    for (const { a, b, c, d } of panels.at(p.x, p.z)) {
      const y = triangle(p, a, b, c) ?? triangle(p, a, c, d)
      if (y !== undefined) return y
    }
  }

  function nearEnd(p: Point) {
    return ends.some(
      (e) =>
        Math.abs((p.x - e.x) * e.nz - (p.z - e.z) * e.nx) < 0.5 &&
        Math.abs((p.x - e.x) * e.nx + (p.z - e.z) * e.nz) < e.w + 0.01,
    )
  }

  function step(previous: Point, next: Point, previousSurface: number): number | undefined {
    if (next.z < -700) return church(next)
    const nearby = panels.at(next.x, next.z)
    if (!nearby.length) return
    const before = deck(previous)
    const onDeck = before !== undefined && Math.abs(previousSurface - before) < 0.04
    if (!onDeck && (!nearEnd(next) || deck(next) === undefined)) return
    for (const { a, b, c, d } of nearby) {
      slide(next, a, d)
      slide(next, b, c)
    }
    const y = deck(next)
    if (y !== undefined) return y
    if (onDeck && !nearEnd(previous)) {
      next.x = previous.x
      next.z = previous.z
      return before
    }
  }

  // Only plan along the same centre lines used to construct the collision
  // panels. Crossing from one arm to another needs room past the divider:
  // the walker can advance a waypoint while still 1.65 m short of it.
  function deckPaths(from: Point, to?: Point) {
    const graph = new Map<Section, Section[]>()
    const connect = (a: Section, b: Section) => {
      if (!graph.has(a)) graph.set(a, [])
      if (!graph.has(b)) graph.set(b, [])
      graph.get(a)!.push(b)
      graph.get(b)!.push(a)
    }
    for (const run of runs) {
      for (let i = 1; i < run.length; i++) connect(run[i - 1], run[i])
      for (const p of [run[0], run.at(-1)!]) {
        if (!p.fork) continue
        const span = runs.find((r) => r[0] === p.fork || r.at(-1) === p.fork)!
        connect(p, span[0] === p.fork ? span[3] : span.at(-4)!)
      }
    }
    function nearest(p: Point) {
      let best = ends[0]
      for (const q of graph.keys()) if (distance(p, q) < distance(p, best)) best = q
      return best
    }
    const start = nearest(from),
      queue = [start]
    const prev = new Map<Section, Section>([[start, start]])
    for (const p of queue)
      for (const q of graph.get(p)!) {
        if (prev.has(q)) continue
        prev.set(q, p)
        queue.push(q)
      }
    return (to ? [nearest(to)] : ends).map((end) => {
      const path: Point[] = []
      for (let p = end; ; p = prev.get(p)!) {
        path.push({ x: p.x, z: p.z })
        if (p === start) break
      }
      path.reverse()
      if (to) path.push({ x: to.x, z: to.z })
      else {
        // Continue straight past the lip before turning on the pavement.
        const { x, z } = at(end, 0, runs.some((r) => r[0] === end) ? -3.5 : 3.5)
        path.push({ x, z })
      }
      return path
    })
  }

  return { solids, step, deck, deckPaths }
}
