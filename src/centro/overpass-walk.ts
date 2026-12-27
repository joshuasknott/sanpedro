import { clamp, distance, mix, type Point } from '../math.ts'
import type { Disc } from '../game/collision.ts'

type Surface = (x: number, z: number) => number
export interface Section extends Point {
  y: number
  nx: number
  nz: number
}

// Guadalmina, OSM way 187471084 © OpenStreetMap contributors (ODbL).
// Retain the two surveyed lips. Set the ramps back from the A-7 to pass
// behind the lights at (-1434.75,710.76) and (-1370.51,710.83), leaving
// space for the inner rail of each flight at the eastern switchback.
export function overpassPlan(surface: Surface) {
  const line: Point[] = [
    { x: -1460.97, z: 709.87 },
    { x: -1458.17, z: 710.94 },
    { x: -1446.88, z: 714.02 },
    { x: -1407.25, z: 698.61 },
    { x: -1397.76, z: 722.51 },
    { x: -1358.24, z: 707.75 },
    { x: -1357.3, z: 709.76 },
    { x: -1414.09, z: 731.24 },
    { x: -1416.84, z: 732.43 },
  ]
  const ground = (i: number) => surface(line[i].x, line[i].z)
  const north = ground(1) + 0.085,
    south = ground(7) + 0.085
  const span = Math.max(ground(3), ground(4)) + 6.35
  const turn = mix(south, span, 0.59)
  const heights = [north, mix(north, span, 0.2), span, span, turn, turn, south]
  const axes = line.slice(1, -2).map((p, i) => {
    const q = line[i + 2],
      length = distance(p, q)
    return { dx: (q.x - p.x) / length, dz: (q.z - p.z) / length, length }
  })
  // Mitre each flat landing. The offsets at +/-1 are the actual corners
  // shared by both slabs, so neither the floor nor the rail has a gap.
  const corners = heights.map((y, i) => {
    const a = axes[i - 1] ?? axes[0],
      b = axes[i] ?? a
    const scale = 1 / (1 + a.dx * b.dx + a.dz * b.dz)
    return { ...line[i + 1], y, nx: -(a.dz + b.dz) * scale, nz: (a.dx + b.dx) * scale }
  })
  const piers: (Section & { bearing?: boolean })[] = []
  const panels = axes.flatMap(({ dx, dz, length }, i) => {
    const a = corners[i],
      b = corners[i + 1]
    const at = (u: number, y: number) => ({ x: a.x + u * dx, z: a.z + u * dz, y, nx: -dz, nz: dx })
    const sections = [a]
    if (i === 2 || i === 3) {
      piers.push({ ...a, nx: -axes[2].dz, nz: axes[2].dx, bearing: true })
    } else if (i) piers.push(at(0, a.y))
    // Start the slope beyond the inner corner. No intermediate columns
    // under the span or the short end of the hairpin.
    if (a.y !== b.y) {
      const from = i ? 1.4 : 0,
        to = i === axes.length - 1 ? length : length - 1.4
      if (from) sections.push(at(from, a.y))
      const bays = Math.ceil((to - from) / 11)
      for (let j = 1; j < bays; j++) {
        const p = at(mix(from, to, j / bays), mix(a.y, b.y, j / bays))
        sections.push(p)
        piers.push(p)
      }
      if (to < length) sections.push(at(to, b.y))
    }
    sections.push(b)
    return sections.slice(1).map((end, j) => {
      const start = sections[j]
      return { start, end, dx, dz, length: distance(start, end), span: i === 2 }
    })
  })
  return { line, panels, piers }
}

export function createOverpass(surface: Surface) {
  const { line, panels, piers } = overpassPlan(surface)
  const solids: Disc[] = piers.map(({ x, z }) => ({ x, z, r: 0.46 }))
  const first = panels[0],
    last = panels.at(-1)!
  const gates = [
    { p: first.start, dx: first.dx, dz: first.dz },
    { p: last.end, dx: -last.dx, dz: -last.dz },
  ]
  for (const { p, dx, dz } of gates) {
    for (const s of [-0.94, 0.94]) {
      const x = p.x + p.nx * s,
        z = p.z + p.nz * s
      solids.push({ x, z, r: 0.095 }, { x: x + dx * 0.52, z: z + dz * 0.52, r: 0.12 })
    }
  }

  // Fill the low soffits for ground-level traffic. Stop short of the lips
  // so a pedestrian can get to the opening before changing floors.
  for (const { start, end, length, dx, dz } of panels) {
    const n = Math.ceil(length / 0.62)
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n,
        x = mix(start.x, end.x, t),
        z = mix(start.z, end.z, t)
      if (mix(start.y, end.y, t) - surface(x, z) > 2.87) continue
      if (gates.some(({ p }) => Math.hypot(x - p.x, z - p.z) < 1.04)) continue
      for (const offset of [-0.47, 0.47]) solids.push({ x: x - dz * offset, z: z + dx * offset, r: 0.56 })
    }
  }

  function deck(p: Point) {
    if (p.x < -1460 || p.x > -1355 || p.z < 696 || p.z > 733) return
    for (const { start, end, length, dx, dz } of panels) {
      const x = p.x - start.x,
        z = p.z - start.z,
        v = z * dx - x * dz
      if (Math.abs(v) > 1.000001) continue
      const u = x * dx + z * dz
      if (u < v * (start.nx * dx + start.nz * dz) - 1e-6) continue
      if (u > length + v * (end.nx * dx + end.nz * dz) + 1e-6) continue
      return mix(start.y, end.y, u / length)
    }
  }

  // Each physical edge is a segment, including the short ends of the
  // divider. Contact slides along its tangent and around its end post.
  const rails = panels.flatMap(({ start, end }) =>
    [-1, 1].map((s) => {
      const x = start.x + s * start.nx,
        z = start.z + s * start.nz,
        dx = end.x + s * end.nx - x,
        dz = end.z + s * end.nz - z
      return { x, z, dx, dz, inv: 1 / (dx * dx + dz * dz) }
    }),
  )

  function step(previous: Point, next: Point, previousSurface: number): number | undefined {
    const before = deck(previous)
    const onDeck = before !== undefined && Math.abs(before - previousSurface) < 0.025
    if (!onDeck && deck(next) === undefined) return
    // The normal physics tick is <5 cm. Subdivide longer moves before a
    // step can clear the rail and land on the other side of the divider.
    const length = distance(previous, next)
    if (onDeck && length > 0.3) {
      const n = Math.ceil(length / 0.25),
        dx = (next.x - previous.x) / n,
        dz = (next.z - previous.z) / n
      let p = previous,
        y = before
      for (let i = 0; i < n; i++) {
        const q = { x: p.x + dx, z: p.z + dz }
        const h = step(p, q, y)
        if (h === undefined) {
          next.x = q.x
          next.z = q.z
          return
        }
        y = h
        if (distance(p, q) < 1e-6) break
        p = q
      }
      next.x = p.x
      next.z = p.z
      return y
    }
    const gate = gates.find(({ p, dx, dz }) => {
      const a = (previous.x - p.x) * dx + (previous.z - p.z) * dz,
        b = (next.x - p.x) * dx + (next.z - p.z) * dz
      if (onDeck ? a < -1e-6 || b >= -1e-6 : a > 1e-6 || b < -1e-6) return false
      const t = a === b ? 0 : a / (a - b)
      const side = (mix(previous.z, next.z, t) - p.z) * dx - (mix(previous.x, next.x, t) - p.x) * dz
      return Math.abs(side) <= 0.660001 && Math.abs(previousSurface - p.y) < 0.3
    })
    if (gate && onDeck) return
    if (!onDeck && !gate) return
    for (const rail of rails) {
      const px = next.x - rail.x,
        pz = next.z - rail.z,
        t = clamp((px * rail.dx + pz * rail.dz) * rail.inv)
      const x = px - t * rail.dx,
        z = pz - t * rail.dz,
        d2 = x * x + z * z
      if (d2 >= 0.34 ** 2 || !d2) continue
      const k = 0.34 / Math.sqrt(d2) - 1
      next.x += x * k
      next.z += z * k
    }
    const y = deck(next)
    if (y !== undefined && Math.abs(y - previousSurface) < 0.3) return y
    next.x = previous.x
    next.z = previous.z
    if (onDeck) return before
  }

  return { deck, step, line, solids }
}
