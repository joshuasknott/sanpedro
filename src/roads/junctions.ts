import { Grid } from '../math.ts'
import { ink } from './atlas.ts'
import { giveWay, quiet, stop } from './survey.ts'
import type { Frame, Track } from './path.ts'
import { shift } from './path.ts'
import type { Paint } from './paint.ts'
import type { Sites } from './sites.ts'

interface Arm {
  t: Track
  s: number
  away: number
  dx: number
  dz: number
}
export interface Approach extends Arm {
  gap: number
  next: Arm[]
  circle: boolean
  priority?: number
  actual: boolean
}

const dot = (a: Arm, b: Arm) => a.dx * b.dx + a.dz * b.dz
const cross = (a: Arm, b: Arm) => a.dx * b.dz - a.dz * b.dx

export function junctions(tracks: Track[]): Approach[] {
  const graph = new Map<number, Arm[]>()
  for (const t of tracks) {
    const path = t.path
    if (!t.road.rank) continue
    for (let i = 0; i < path.length; i++) {
      const { key, s } = path[i]
      let arms = graph.get(key)
      if (!arms) graph.set(key, (arms = []))
      if (i) arms.push({ t, s, away: -1, dx: -path[i - 1].dx, dz: -path[i - 1].dz })
      if (i + 1 < path.length) arms.push({ t, s, away: 1, dx: path[i].dx, dz: path[i].dz })
    }
  }
  const result: Approach[] = []
  for (const arms of graph.values()) {
    if (arms.length < 3) continue
    const circle = arms.some((a) => a.t.road.curve)
    for (const arm of arms) {
      const { t, away, s } = arm,
        r = t.road
      if (r.curve) continue
      const branches = arms.filter((b) => b !== arm && (b.t !== t || Math.abs(b.s - s) > 0.01))
      if (!branches.length) continue
      // Compute the distance to the far edge of each crossing carriageway.
      // A small angle on a slip road needs a longer unpainted gore.
      let gap = 1
      for (const b of branches) {
        if (dot(arm, b) < -0.85) continue
        gap = Math.max(gap, b.t.side / Math.max(Math.abs(cross(arm, b)), t.fast ? 0.22 : 0.48) + 0.45)
      }
      const follows = arms.some(
        (b) => b !== arm && dot(arm, b) < -0.86 && (b.t === t || (r.name && b.t.road.name === r.name)),
      )
      const major = branches.some((b) => b.t.road.rank >= r.rank)
      const cut = t.fast && follows ? 0 : follows && !major ? 0.65 : gap
      if (cut) t.reserve(away > 0 ? s : s - cut, away > 0 ? s + cut : s)
      const next = arms.filter((b) => b !== arm && (!b.t.road.one || b.away > 0))
      if (r.one && away > 0) continue
      const through = next.some((b) => dot(arm, b) < -0.78)
      const stronger = branches.some((b) => b.t.road.rank > r.rank && Math.abs(cross(arm, b)) > 0.43)
      const tee = !through && branches.some((b, i) => branches.slice(i + 1).some((c) => dot(b, c) < -0.74))
      let priority: number | undefined
      if (circle) priority = ink.yield
      else if (!t.fast && !follows && !quiet.has(r.id) && (stronger || (tee && r.rank === 1 && !!r.name))) {
        priority = tee && stronger ? ink.stop : ink.yield
      }
      // Both northbound arms of Calle 9 meet Calle 8 at a shallow
      // angle around a planted splitter. The through road keeps priority.
      if ((r.id === 1379142736 || r.id === 1379142738) && next.some((q) => q.t.road.id === 63223304)) {
        priority = ink.yield
      }
      // The photographed STOP faces traffic leaving Calle 6A at its first node. Calle 6 keeps priority.
      if (r.id === 66496549 && s === 0 && next.some((q) => q.t.road.id === 63225155)) priority = ink.stop
      result.push({ ...arm, next, gap, circle, priority, actual: false })
    }
  }
  // Keep stop controls that are some way back from the shared intersection
  // node. They also supersede a generic roundabout priority estimate.
  for (const t of tracks)
    for (const p of t.path) {
      const slot = stop.has(p.key) ? ink.stop : giveWay.has(p.key) ? ink.yield : undefined
      if (slot === undefined) continue
      const match = result
        .filter((a) => a.t === t && a.away < 0 && a.s > p.s - 0.1 && a.s - p.s < 31)
        .sort((a, b) => a.s - b.s)[0]
      if (match) {
        match.actual = true
        match.priority = slot
        match.gap = Math.max(match.gap, match.s - p.s)
      } else {
        result.push({
          t,
          s: p.s,
          dx: -p.dx,
          dz: -p.dz,
          away: -1,
          gap: 0,
          next: [],
          circle: false,
          priority: slot,
          actual: true,
        })
      }
    }
  return result
}

function priority(a: Approach, paint: Paint, sites: Sites) {
  const { t, away, priority: slot, circle, actual } = a,
    road = t.road
  if (slot === undefined || t.fast || (!actual && (t.length < 12 || road.rank === 0))) return
  const halt = slot === ink.stop,
    dir = -away
  const width = (road.one ? road.width : t.side) - 0.37
  let s = a.s + away * (a.gap + 0.5)
  // When a zebra lies at the give-way point, a driver waits behind the
  // pedestrian crossing. Never put STOP letters on the zebra itself.
  for (let i = 0; i < 17 && s > 0 && s < t.length && !t.free(s, 0.24); i++) s += away * 0.5
  const usable = t.free(s, 0.22)
  if (!usable && !actual) return
  const size = road.rank === 3 ? 1.12 : road.rank === 1 ? 0.9 : 1
  const station = Math.max(1, Math.min(t.length - 1, s))
  const extra = circle ? 'circle' : undefined
  if (!sites.beside(t, station, dir, slot, extra, size) && (actual || road.id === 1379142738)) {
    sites.beside(t, station, dir, slot, extra, size, -1)
  }
  if (!usable) return
  const f = t.tangent(s, dir, 1.3),
    g = shift(f, road.one ? 0 : t.side * 0.5)
  if (halt) paint.print(g, width, 0.38)
  else {
    const count = Math.max(3, Math.round(width / 1.04))
    for (let i = 0; i < count; i++) {
      paint.print(shift(g, width * ((i + 0.5) / count - 0.5)), (width / count) * 0.62, 0.39)
    }
  }
  t.reserve(s - 0.25, s + 0.25)
  const length = halt ? 1.65 : 2.7
  let at = s + away * (1.4 + length / 2)
  for (let i = 0; i < 14 && !t.free(at, length / 2 + 0.2); i++) at += away * 0.5
  if (t.free(at, length / 2 + 0.15)) {
    for (const middle of t.centres()) {
      paint.print(shift(t.tangent(at, dir), middle), halt ? 2.38 : 1.86, length, halt ? ink.stopLine : ink.triangle)
    }
    t.reserve(at - length / 2, at + length / 2, false)
  }
}

function arrows(a: Approach, paint: Paint) {
  const { t, away, next } = a,
    r = t.road
  if (r.id === 1379142741 || r.id === 1379142743) return
  if (t.fast || !next.length || t.length < 28 || (r.rank < 2 && !r.one) || quiet.has(r.id)) return
  const straight = a.circle || next.some((b) => dot(a, b) < -0.77)
  const left = !a.circle && next.some((b) => cross(a, b) > 0.64)
  const right = !a.circle && next.some((b) => cross(a, b) < -0.64)
  const centres = t.centres()
  if (!straight && ((!left && !right) || (left && right && centres.length === 1))) return
  if (straight && r.rank < 2 && !left && !right && !a.circle) return
  const length = r.rank === 1 ? 3.35 : 4.4
  const s = a.s + away * (a.gap + (a.priority !== undefined ? 12 : 8))
  if (!t.free(s, length / 2 + 1.5)) return
  const f = t.tangent(s, -away)
  centres.forEach((offset, i) => {
    const turn = i === 0 && left ? -1 : i === centres.length - 1 && right ? 1 : 0
    if (!straight && !turn) return
    const slot =
      turn < 0
        ? straight
          ? ink.straightLeft
          : ink.left
        : turn > 0
          ? straight
            ? ink.straightRight
            : ink.right
          : ink.straight
    const width = turn ? 1.82 : 1.05
    paint.print(shift(f, offset + turn * (turn && straight ? 0.42 : 0.27)), width, length, slot)
  })
  t.reserve(s - length, s + length, false)
}

export function controls(arms: Approach[], paint: Paint, sites: Sites) {
  const used = new Grid<Frame>(12)
  for (const a of arms.sort((a, b) => Number(b.actual) - Number(a.actual))) {
    if (a.priority === undefined) continue
    const f = a.t.at(a.s + a.away * a.gap, -a.away)
    if (
      !a.actual &&
      used.at(f.x, f.z).some((g) => (f.x - g.x) ** 2 + (f.z - g.z) ** 2 < 110 && f.dx * g.dx + f.dz * g.dz > 0.72)
    )
      continue
    priority(a, paint, sites)
    used.add(f.x, f.z, f, 11)
  }
  for (const a of arms) arrows(a, paint)
}
