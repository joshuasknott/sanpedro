import { clamp } from '../math.ts'
import type { Point } from '../math.ts'
import type { Road } from '../world/town.ts'
import { autovia, lanes1, lanes2, nodeKey } from './survey.ts'

export interface Frame extends Point {
  dx: number
  dz: number
}
export interface Station extends Frame {
  s: number
  key: number
}
export interface Span {
  start: number
  end: number
}

export function shift(f: Frame, right: number, ahead = 0): Frame {
  return { x: f.x - f.dz * right + f.dx * ahead, z: f.z + f.dx * right + f.dz * ahead, dx: f.dx, dz: f.dz }
}

export function facing(f: Frame, sign: number): Frame {
  return { x: f.x, z: f.z, dx: f.dx * sign, dz: f.dz * sign }
}

/** True arc length, including the intervening shape points. Do not restart
 * the dash phase or an intersection setback at every OSM vertex. */
export class Track {
  road: Road
  path: Station[] = []
  length = 0
  lanes: number
  fast: boolean
  side: number
  gaps: Span[] = []
  breaks: Span[] = []
  constructor(road: Road) {
    this.road = road
    this.side = road.width * 0.5
    this.fast = autovia.has(road.id)
    this.lanes = !road.one
      ? 2
      : lanes1.has(road.id)
        ? 1
        : road.width >= 10.6
          ? 3
          : lanes2.has(road.id) || road.width >= 7.65
            ? 2
            : 1
    const a = this.path
    for (let i = 0; i < road.p.length; i += 2) {
      const x = road.p[i],
        z = road.p[i + 1],
        prev = a[a.length - 1]
      if (prev) {
        const length = Math.hypot(x - prev.x, z - prev.z)
        if (length < 0.01) continue
        prev.dx = (x - prev.x) / length
        prev.dz = (z - prev.z) / length
        this.length += length
      }
      a.push({ x, z, s: this.length, dx: prev?.dx ?? 0, dz: prev?.dz ?? 0, key: nodeKey(x, z) })
    }
  }

  index(s: number) {
    let i = 0,
      j = this.path.length - 1
    while (i + 1 < j) {
      const mid = (i + j) >>> 1
      if (s < this.path[mid].s) j = mid
      else i = mid
    }
    return i
  }
  at(s: number, sign = 1): Frame {
    const p = this.path[this.index(s)]
    const a = clamp(s, 0, this.length) - p.s
    return { x: p.x + a * p.dx, z: p.z + a * p.dz, dx: p.dx * sign, dz: p.dz * sign }
  }
  tangent(s: number, sign = 1, half = 2.5) {
    const p = this.at(s)
    const a = this.at(s - half),
      b = this.at(s + half)
    const n = Math.hypot(b.x - a.x, b.z - a.z)
    if (n < 0.01) return facing(p, sign)
    p.dx = ((b.x - a.x) / n) * sign
    p.dz = ((b.z - a.z) / n) * sign
    return p
  }
  // The normal of a mitre spans two adjoining strokes without cracks or double paint.
  section(s: number, offset: number): Frame {
    const i = this.index(s),
      pt = this.path[i],
      p = this.at(s)
    if (i && Math.abs(s - pt.s) < 0.0001) {
      const prev = this.path[i - 1],
        d = Math.max(1.35, 1 + p.dx * prev.dx + p.dz * prev.dz)
      p.dx = (p.dx + prev.dx) / d
      p.dz = (p.dz + prev.dz) / d
    }
    return offset ? shift(p, offset) : p
  }
  // Reserve a clear approach. Only 'breaks' interrupts edge and lane strokes.
  reserve(start: number, end: number, stopLine = true) {
    const span = { start, end }
    this.gaps.push(span)
    if (stopLine) this.breaks.push(span)
  }
  free(s: number, half: number) {
    return s > half && s + half < this.length && !this.gaps.some((p) => s + half > p.start && s - half < p.end)
  }
  // Right-hand driving. Offset is relative to the driver's right, even for reverse travel.
  centres() {
    if (!this.road.one) return [this.side * 0.5]
    if (this.lanes === 1) return [0]
    if (this.lanes === 3) return [-this.road.width / 3, 0, this.road.width / 3]
    return [-this.side * 0.48, this.side * 0.48]
  }
}
