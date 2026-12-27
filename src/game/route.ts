import { clamp, distance, heading, mix, turn } from '../math.ts'
import type { Point, Pose } from '../math.ts'
import type { Road, Snap, Streets } from '../world/town.ts'

interface Link {
  to: Vertex
  road: Road
  cost: number
}

interface Vertex extends Point {
  arms: number
  links: Link[]
  cost: number
  in?: { via: Vertex; road: Road }
}

interface Waypoint extends Point {
  fork?: boolean
  exitHere?: boolean
  road: Road
  s: number
}

export interface Direction {
  s: number
  /** Distance along the route at the selected roundabout exit. */
  exit?: number
  /** Pass the last intervening exit before signalling. */
  indicateFrom?: number
  delta: number
  name: string
  circle: boolean
  /** Local X direction of an indicated junction. Ordinary bends have no signal. */
  signal: -1 | 0 | 1
}

// A vertex can improve while an older entry is still queued. Keep the
// queued cost immutable so that relaxations never violate the heap order.
type Entry = { vertex: Vertex; cost: number }
function insert(q: Entry[], v: Entry) {
  let i = q.length
  q.push(v)
  while (i) {
    const parent = (i - 1) >> 1
    if (q[parent].cost <= v.cost) break
    q[i] = q[parent]
    i = parent
  }
  q[i] = v
}

function pop(q: Entry[]) {
  const first = q[0],
    last = q.pop()!
  if (!q.length) return first
  let i = 0
  for (;;) {
    let k = i * 2 + 1
    if (k >= q.length) break
    if (k + 1 < q.length && q[k + 1].cost < q[k].cost) k++
    if (q[k].cost >= last.cost) break
    q[i] = q[k]
    i = k
  }
  q[i] = last
  return first
}

const key = (x: number, z: number) => Math.round(x * 100) * 1000000 + Math.round(z * 100)
const vertex = (x: number, z: number): Vertex => ({ x, z, arms: 0, links: [], cost: Infinity })
const penalty = [2.9, 1.15, 1, 0.99]

/** A routing graph over real street junctions. Split only the first and last
 * edge of a query. Interior vertices stay shared across navigation requests. */
export class Navigator {
  private graph = new Map<number, Vertex>()
  private streets: Streets
  constructor(streets: Streets) {
    this.streets = streets
    const find = (x: number, z: number) => {
      const id = key(x, z)
      let v = this.graph.get(id)
      if (!v) {
        v = vertex(x, z)
        this.graph.set(id, v)
      }
      return v
    }
    for (const s of streets.segments) {
      const a = find(s.x, s.z),
        b = find(s.x + s.length * s.dx, s.z + s.length * s.dz)
      const cost = s.length * penalty[s.road.rank]
      // Count physical arms separately from legal exits. A one-way
      // approach is visible at a fork even when we cannot drive into it.
      a.arms++
      b.arms++
      a.links.push({ to: b, cost, road: s.road })
      if (!s.road.one) b.links.push({ to: a, cost, road: s.road })
    }
  }

  private path(start: Snap, finish: Snap) {
    const src = vertex(start.x, start.z),
      dst = vertex(finish.x, finish.z)
    const ends = (snap: Snap, start: boolean) => {
      const s = snap.segment,
        road = s.road
      const a = this.graph.get(key(s.x, s.z))!,
        b = this.graph.get(key(s.x + s.dx * s.length, s.z + s.dz * s.length))!
      const f = penalty[road.rank]
      if (start) {
        src.links.push({ to: b, cost: (s.length - snap.along) * f, road })
        if (!road.one || snap.along < 0.01) src.links.push({ to: a, cost: snap.along * f, road })
      } else {
        a.links.push({ to: dst, cost: snap.along * f, road })
        if (!road.one || s.length - snap.along < 0.01)
          b.links.push({ to: dst, cost: (s.length - snap.along) * f, road })
      }
      return [a, b]
    }
    ends(start, true)
    const finishNodes = ends(finish, false)
    if (start.segment === finish.segment && (!start.segment.road.one || start.along <= finish.along)) {
      src.links.push({
        to: dst,
        road: start.segment.road,
        cost: distance(src, dst) * penalty[start.segment.road.rank],
      })
    }

    src.cost = 0
    const q = [{ vertex: src, cost: 0 }],
      touched: Vertex[] = []
    while (q.length) {
      const { vertex: v, cost: queued } = pop(q)
      if (queued !== v.cost) continue
      if (v === dst) break
      for (const { to, cost, road } of v.links) {
        const total = v.cost + cost + (v.in && v.in.road.name !== road.name ? 2.5 : 0)
        if (total >= to.cost) continue
        if (!isFinite(to.cost)) touched.push(to)
        to.cost = total
        to.in = { via: v, road }
        insert(q, { vertex: to, cost: total })
      }
    }
    const points: Waypoint[] = []
    for (let node = dst; node.in; node = node.in.via) {
      const { road, via } = node.in
      // The graph contains outgoing lanes only. A one-way entrance is
      // never a valid exit, nor is the temporary endpoint for a map pin.
      const exitHere = road.curve && node.links.some((l) => !l.road.curve && l.to !== dst && l.to !== via)
      points.push({ x: node.x, z: node.z, road, s: 0, exitHere, fork: node.arms > 2 })
    }
    if (points.length) points.push({ x: src.x, z: src.z, road: points.at(-1)!.road, s: 0 })
    for (const v of touched) {
      v.in = undefined
      v.cost = Infinity
    }
    for (const v of finishNodes) if (v.links.at(-1)?.to === dst) v.links.pop()
    return points.reverse()
  }

  via(points: Point[]) {
    const snaps = points.map((p) => this.streets.nearest(p.x, p.z, false, true))
    const path: Waypoint[] = []
    for (let i = 1; i < snaps.length; i++) {
      const a = snaps[i - 1],
        b = snaps[i]
      if (!a || !b) return
      const section = this.path(a, b)
      if (!section.length) return
      for (const v of section) {
        const prev = path.at(-1),
          ds = prev ? distance(prev, v) : 0
        if (prev && ds < 0.36) continue
        v.s = (prev?.s || 0) + ds
        path.push(v)
      }
    }
    if (path.length >= 2) return new Route(path)
  }
}

export class Route {
  readonly points: Waypoint[]
  readonly length: number
  readonly turns: Direction[] = []
  constructor(points: Waypoint[]) {
    this.points = points
    this.length = points.at(-1)!.s
    // Fuse closely spaced OSM vertices into a single instruction at a bend.
    let last = -10
    for (let i = 1; i < points.length - 1; i++) {
      const p = points[i],
        next = points[i + 1]
      const circle = next.road.curve
      if (this.length - p.s < 8 || (!circle && p.s < 8)) continue
      let end = i + 1
      let indicateFrom: number | undefined
      if (circle) {
        while (end + 1 < points.length && points[end].road.curve) end++
        const selected = points[end].road.curve ? end : end - 1
        for (let j = selected - 1; j > i; j--) {
          if (points[j].exitHere) {
            indicateFrom = points[j].s + 0.25
            break
          }
        }
        i = end - 1
      }
      const s = circle ? points[points[end].road.curve ? end : end - 1].s : p.s
      const delta = turn(this.at(s + 10).yaw - this.at(p.s - 10).yaw)
      const change = p.road !== next.road && (p.road.name !== next.road.name || !p.road.name)
      // Check the incident segments too. A bend beyond a side street
      // should not make a straight continuation flash its indicators.
      const local = p.fork && !circle ? turn(this.at(p.s).yaw - this.at(p.s - 0.1).yaw) : 0
      const aligned = local * delta > 0
      // A shallow turn onto a one-way street still needs a cue to
      // distinguish its entrance from the oncoming arm.
      const split = change && !p.road.one && next.road.one && aligned && Math.abs(local) >= 0.22
      if (!circle && Math.abs(delta) < (split ? 0.22 : 0.51)) continue
      const junction = change || (aligned && Math.abs(local) >= 0.51)
      // Prefer the actual junction to a bend sampled on its approach.
      const previous = this.turns.at(-1)
      if (previous && p.s - last < 12) {
        if ((circle && !previous.circle) || (junction && !previous.signal)) this.turns.pop()
        else if (!circle) continue
      }
      // Positive yaw faces left. In right-hand traffic a roundabout exit
      // is always indicated to the right, irrespective of its total angle.
      const signal = circle ? 1 : !junction ? 0 : delta > 0 ? -1 : 1
      this.turns.push({
        s: p.s,
        delta,
        name: points[end].road.name,
        circle,
        exit: circle ? s : undefined,
        indicateFrom,
        signal,
      })
      last = s
    }
  }
  private index(s: number) {
    let i = 0,
      j = this.points.length - 1
    while (i + 1 < j) {
      const m = (i + j) >>> 1
      if (this.points[m].s <= s) i = m
      else j = m
    }
    return i
  }
  at(s: number, lane = 0): Pose & { road: Road } {
    const i = this.index(s),
      p = this.points[i],
      q = this.points[i + 1]
    const u = clamp((s - p.s) / (q.s - p.s))
    const yaw = heading(q.x - p.x, q.z - p.z)
    const d = q.road.one ? 0 : lane * Math.min(1.7, q.road.width * 0.22)
    return { x: mix(p.x, q.x, u) + d * Math.cos(yaw), z: mix(p.z, q.z, u) - d * Math.sin(yaw), yaw, road: q.road }
  }
  smooth(s: number, radius = 4, lane = 0): Pose {
    const a = this.at(s - radius, lane),
      b = this.at(s + radius, lane),
      c = this.at(s, lane)
    return { x: (a.x + b.x + c.x * 2) * 0.25, z: (a.z + b.z + c.z * 2) * 0.25, yaw: heading(b.x - a.x, b.z - a.z) }
  }

  closest(p: Point, low = 0, high = this.length) {
    let best = Infinity,
      s = 0
    const points = this.points
    for (let i = this.index(low); i < points.length - 1 && points[i].s < high; i++) {
      const a = points[i],
        b = points[i + 1],
        dx = b.x - a.x,
        dz = b.z - a.z
      const l = b.s - a.s
      const along = clamp(
        ((p.x - a.x) * dx + (p.z - a.z) * dz) / l,
        Math.max(0, low - a.s),
        Math.min(l, high - a.s),
      )
      const d = (p.x - a.x - (along * dx) / l) ** 2 + (p.z - a.z - (along * dz) / l) ** 2
      if (d < best) {
        best = d
        s = a.s + along
      }
    }
    return { s, distance: Math.sqrt(best) }
  }
}
