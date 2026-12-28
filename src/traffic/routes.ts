import { clamp, Grid, mix, random } from '../math.ts'
import type { Point } from '../math.ts'
import { giveWay, lanes1, lanes2, limits, nodeKey, quiet, signals, stop, zebra } from '../roads/survey.ts'
import { foot, tables } from '../roads/tables.ts'
import type { Road, Streets } from '../world/town.ts'
import { models } from './vehicles.ts'

interface Control extends Point {
  kind: 'signal' | 'stop' | 'yield' | 'crossing'
}

interface Lane extends Point {
  dx: number
  dz: number
  road: Road
  length: number
  right: number
  control?: Control
  next: Lane[]
}

export interface Start extends Point {
  lane: Lane
  along: number
  id: number
  approach?: Start
}

export const radius = 315
export const calle7 = 63225159
const step = 1.35
const half = 4

const raised = new Map<number, Point[]>()
for (const t of tables) {
  if (!raised.has(t.road)) raised.set(t.road, [])
  raised.get(t.road)!.push(t)
}
// Include the front axle and one guide interval before the ramp. The rolling
// speed planner then handles the approach, holding until the rear axle is clear.
const tableReach = foot + Math.max(...models.map((m) => m.axle)) + step

function singleFile(r: Road) {
  return r.one && !r.curve && r.width <= 4.5
}

function offset(r: Road) {
  if (singleFile(r)) return 0
  if (!r.one) return Math.min(2.26, r.width * (r.width < 6 ? 0.224 : 0.245))
  if (lanes1.has(r.id)) return 0.35
  if (r.width >= 10.6) return r.width * 0.315
  if (lanes2.has(r.id) || r.width >= 7.65) return r.width * (r.curve ? 0.196 : 0.24)
  return r.curve ? 0.42 : 0.35
}

// Preserve OSM's directed links. Only shared road vertices are junctions.
// In particular, a pair of close parallel carriageways is never a turn.
export function network(streets: Streets) {
  const outgoing = new Map<number, Lane[]>()
  const lanes: Lane[] = []
  function link(x: number, z: number, dx: number, dz: number, length: number, road: Road) {
    const lane: Lane = { x, z, dx, dz, length, road, right: offset(road), next: [] }
    const id = nodeKey(x, z)
    const kind = signals.has(id)
      ? 'signal'
      : stop.has(id)
        ? 'stop'
        : giveWay.has(id)
          ? 'yield'
          : zebra.has(id)
            ? 'crossing'
            : undefined
    if (kind) lane.control = { x, z, kind }
    if (!outgoing.has(id)) outgoing.set(id, [])
    outgoing.get(id)!.push(lane)
    lanes.push(lane)
  }
  for (const { x, z, dx, dz, length, road } of streets.segments) {
    if (road.rank < 1) continue
    link(x, z, dx, dz, length, road)
    if (!road.one) link(x + dx * length, z + dz * length, -dx, -dz, length, road)
  }
  for (const a of lanes) {
    const end = nodeKey(a.x + a.dx * a.length, a.z + a.dz * a.length)
    a.next = (outgoing.get(end) ?? []).filter((b) => a.dx * b.dx + a.dz * b.dz > -0.42)
  }
  // Prune all paths to dead ends, including roads clipped at the map boundary.
  const parents = new Map<Lane, Lane[]>(),
    closed: Lane[] = []
  for (const lane of lanes) {
    if (!lane.next.length) closed.push(lane)
    for (const target of lane.next) {
      if (!parents.has(target)) parents.set(target, [])
      parents.get(target)!.push(lane)
    }
  }
  for (const dead of closed) {
    for (const from of parents.get(dead) ?? []) {
      from.next.splice(from.next.indexOf(dead), 1)
      if (!from.next.length) closed.push(from)
    }
  }
  const starts = new Grid<Start>(140)
  const rng = random(71249)
  // Calle 16 has two starts bunched at the Calle 8 junction and none for
  // almost 300 m through the villas. Reuse the short exit's arrival upstream
  // without increasing the population or changing other streets' random seeds.
  const middle = tables.find((t) => t.node === 784845808)
  const villas =
    middle &&
    outgoing
      .get(nodeKey(middle.x, middle.z))
      ?.find((a) => a.road.id === middle.road && a.length > 16 && a.next.length)
  let id = 0
  for (const lane of lanes) {
    const { road, x, z, dx, dz, length, right } = lane
    if (!lane.next.length || road.curve) continue
    // Southbound beach access off Calle 8. These short links otherwise
    // almost never get an arrival between the villas and the mini-roundabout.
    if (road.id === 576772587 && dz > 0 && length > 25) {
      const px = x + dx * 12 - right * dz,
        pz = z + dz * 12 + right * dx
      starts.add(px, pz, { x: px, z: pz, lane, along: 12, id: ++id }, radius)
    }
    const spacing = road.rank === 1 ? (road.one ? 154 : 228) : road.rank === 2 ? 77 : 95
    for (let s = 7.2 + rng() * spacing; s < length - 2; s += (0.8 + rng() * 0.4) * spacing) {
      if (villas && road === villas.road && lane.next.every((b) => b.road !== road)) {
        const along = villas.length - 8
        const px = villas.x + along * villas.dx,
          pz = villas.z + along * villas.dz
        starts.add(px, pz, { x: px, z: pz, lane: villas, along, id: ++id }, radius)
        continue
      }
      const px = x + s * dx - right * dz,
        pz = z + s * dz + right * dx
      const start: Start = { x: px, z: pz, lane, along: s, id: ++id }
      // The two inbound starts either side of Calle 7E can instead round
      // its corner. Keep the original trip ID and commit to the same turn.
      if (road.id === calle7 && dz < 0) {
        for (const target of [lane, ...lane.next]) {
          const side = parents.get(target)?.find((a) => a.road.id === 187611989 && a.length > 36)
          if (!side) continue
          const along = side.length - 28
          start.approach = {
            x: side.x + along * side.dx - side.right * side.dz,
            z: side.z + along * side.dz + side.right * side.dx,
            lane: { ...side, next: [target] },
            along,
            id,
          }
          break
        }
      }
      starts.add(px, pz, start, radius)
    }
  }
  return starts
}

function preference(a: Lane, b: Lane) {
  if (a.road.curve) return b.road.curve ? 1 : 1.05
  const straight = a.dx * b.dx + a.dz * b.dz
  return (0.6 + Math.max(0, straight) ** 2 * 1.5) * (b.road.rank > a.road.rank ? 1.3 : 1)
}

function exit(a: Lane, rng: () => number, parked?: Point) {
  if (a.next.length === 1) return a.next[0]
  let total = 0
  for (const b of a.next) total += preference(a, b)
  let pick = total * rng()
  for (const b of a.next) {
    pick -= preference(a, b)
    if (pick > 0) continue
    // At Calle 4 the first straight of single-file Calle 16 is visible.
    // Stay on the through road if a parked car blocks the lane by 135B.
    if (parked && b.road.id === 63225150 && singleFile(b.road)) {
      const x = parked.x - b.x,
        z = parked.z - b.z
      const along = x * b.dx + z * b.dz
      if (along > 0 && along < 65 && Math.abs(x * b.dz - z * b.dx) < b.road.width / 2)
        return a.next.find((c) => c.road === a.road) ?? b
    }
    return b
  }
  return a.next[0]
}

interface Guide extends Point {
  lane: Lane
  signal: number
  control?: Control
}

interface Sample extends Point {
  dx: number
  dz: number
  length: number
  limit: number
  road: Road
  signal: number
  bend: number
  control?: Control
  cleared?: boolean
}

// A short rolling path per driver. Sample centre lines by distance, not by
// vertex count, so dense roundabouts and long straights steer equally smoothly.
export class Route {
  private lane: Lane
  private along: number
  private rng: () => number
  private guides: Guide[] = []
  readonly points: Sample[] = []
  progress = 0
  x = 0
  z = 0
  dx = 0
  dz = 0

  parked?: Point

  constructor(start: Start, rng: () => number, parked?: Point) {
    this.parked = parked
    this.rng = rng
    this.lane = start.lane
    this.along = start.along - (half + 1) * step
    for (let i = 0; i <= half * 2; i++) this.guide({ x: 0, z: 0, lane: this.lane, signal: 0 })
    for (let i = 0; i < 36; i++) {
      this.sample({ x: 0, z: 0, dx: 0, dz: 0, length: 0, road: this.lane.road, signal: 0, limit: 0, bend: 0 })
    }
    for (let i = 1; i < 7; i++) this.tangent(i)
    this.advance(0)
  }

  private guide(g: Guide) {
    g.signal = 0
    g.control = undefined
    while (this.along >= this.lane.length) {
      const a = this.lane,
        b = exit(a, this.rng, this.parked)
      this.along -= a.length
      if (b.control) g.control = b.control
      const cross = a.dx * b.dz - a.dz * b.dx
      if (a.road.curve && !b.road.curve) g.signal = 1
      else if (!b.road.curve && Math.abs(cross) > 0.42 && (a.next.length > 1 || a.road.id !== b.road.id)) {
        g.signal = Math.sign(cross)
      }
      this.lane = b
    }
    g.lane = this.lane
    g.x = this.lane.x + this.along * this.lane.dx
    g.z = this.lane.z + this.along * this.lane.dz
    this.along += step
    this.guides.push(g)
  }

  private sample(p: Sample) {
    // Integrate an 11 m window, then offset by the chord's right normal.
    // On a tight right bend the shorter chord pulls the car away from the
    // kerb. Keep more of the offset on left turns through a narrow median.
    const g = this.guides,
      first = g[0],
      last = g[2 * half],
      mid = g[half]
    let x = 0,
      z = 0,
      right = 0
    for (let i = 0; i < g.length; i++) {
      const w = i === 0 || i === 2 * half ? 0.5 : 1
      x += g[i].x * w
      z += g[i].z * w
      right += g[i].lane.right * w
    }
    const span = step * 2 * half
    const chord2 = (last.x - first.x) ** 2 + (last.z - first.z) ** 2
    const turn = (mid.x - first.x) * (last.z - mid.z) - (mid.z - first.z) * (last.x - mid.x)
    const inner = clamp(chord2 / (span * span) + 0.35, 0.54, 1)
    const bias = mix(inner, Math.min(1.295, span / Math.sqrt(chord2)), clamp(-turn / 8))
    const scale = (right * bias) / (span * 2 * half)
    p.x = x / (half * 2) - (last.z - first.z) * scale
    p.z = z / (half * 2) + (last.x - first.x) * scale
    p.road = mid.lane.road
    p.signal = mid.signal
    p.control = mid.control
    p.cleared = false
    p.limit = p.road.curve ? 5.6 : p.road.rank === 1 ? 7.55 : p.road.rank === 2 ? 10.2 : 14.5
    if (singleFile(p.road)) p.limit = Math.min(p.limit, 5.4)
    const crossings = raised.get(p.road.id)
    if (crossings) {
      for (const t of crossings) {
        if ((mid.x - t.x) ** 2 + (mid.z - t.z) ** 2 <= tableReach ** 2) p.limit = Math.min(p.limit, 3.65)
      }
    }
    const posted = limits.get(p.road.id)
    if (posted) p.limit = Math.min(p.limit, posted / 3.72)
    if (quiet.has(p.road.id)) p.limit = Math.min(p.limit, 4.8)
    if (p.control?.kind === 'yield') p.limit = Math.min(p.limit, 3.6)
    if (p.control?.kind === 'crossing') p.limit = Math.min(p.limit, 6.6)
    if (p.road.rank === 1 && p.x < -1050 && p.z > 1100) {
      p.limit = Math.min(p.limit, p.z > 1650 ? 5.4 : 6.5)
    }
    this.guide(g.shift()!)

    const pts = this.points,
      n = pts.length
    if (n) {
      const a = pts[n - 1]
      a.length = Math.max(0.02, Math.hypot(p.x - a.x, p.z - a.z))
      if (n > 1) {
        const b = pts[n - 2]
        const len = Math.max(0.001, Math.hypot(p.x - b.x, p.z - b.z))
        a.dx = (p.x - b.x) / len
        a.dz = (p.z - b.z) / len
        a.bend =
          ((a.x - b.x) * (p.z - a.z) - (a.z - b.z) * (p.x - a.x)) /
          (b.length * a.length * Math.max(0.25, len * 0.5))
        // Cap lateral acceleration and give the controller time to brake.
        a.limit = Math.min(a.limit, Math.sqrt(2.7 / clamp(Math.abs(a.bend), 0.001, 0.29)))
      }
    }
    pts.push(p)
  }

  // Align to the arc on either side of the axle line, even across very short
  // segments. Evaluate once when a guide enters the near end of the queue.
  private tangent(i: number) {
    const p = this.points,
      a = p[i]
    let x = 0,
      z = 0
    for (const sign of [-1, 1]) {
      let j = i,
        length = 3.74
      while (length > 0) {
        const k = j + sign,
          b = p[j],
          c = p[k]
        const l = p[Math.min(j, k)].length
        const t = k === 0 ? length / l : Math.min(1, length / l)
        x += sign * (c.x - b.x) * t
        z += sign * (c.z - b.z) * t
        if (!k) break
        length -= l
        j = k
      }
    }
    const d = Math.hypot(x, z) || 1
    a.dx = x / d
    a.dz = z / d
  }

  advance(distance: number) {
    const pts = this.points
    this.progress += distance
    while (this.progress >= pts[1].length) {
      this.progress -= pts[1].length
      this.tangent(7)
      this.sample(pts.shift()!)
    }
    const a = pts[1],
      b = pts[2],
      t = this.progress / a.length
    this.x = mix(a.x, b.x, t)
    this.z = mix(a.z, b.z, t)
    const dx = mix(a.dx, b.dx, t),
      dz = mix(a.dz, b.dz, t)
    const len = Math.hypot(dx, dz) || 1
    this.dx = dx / len
    this.dz = dz / len
  }
}
