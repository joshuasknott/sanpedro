import type { createCrossing } from '../landmarks/walk.ts'
import { clamp, distance, edges, Grid, inside } from '../math.ts'
import type { Point, Pose } from '../math.ts'
import { rivers, streams } from '../trees/survey.ts'
import type { Streets } from '../world/town.ts'
import type { Collision } from './collision.ts'

// The map compiler (scripts/map/paving.py) bakes these classes into the
// terrain. Unclassified ground in the villa districts is often a back garden.
//                 lot, road, kerb, bike, plaza, walk, parking, pitch, green, beach, centre
const costByKind = [3.5, 1.9, 1.35, 1.3, 1, 1, 1.6, 3.8, 2.8, 1.25, 1.4]
const stride = 1.25
const range = 320

type Area = (x: number, z: number) => boolean
const water = new WeakMap<Streets, Grid<Area>>()

function waterIndex(streets: Streets) {
  const cached = water.get(streets)
  if (cached) return cached
  const grid = new Grid<Area>(16)
  for (const [x, z, r] of streets.data.fountains) {
    grid.add(x, z, (a, b) => (a - x) ** 2 + (b - z) ** 2 < (r + 0.6) ** 2, r + 0.6)
  }
  for (const p of streets.data.pools) {
    let x0 = Infinity,
      z0 = Infinity,
      x1 = -Infinity,
      z1 = -Infinity
    edges(p, (x, z) => {
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      z0 = Math.min(z0, z)
      z1 = Math.max(z1, z)
    })
    grid.add(
      x0,
      z0,
      (x, z) => {
        if (inside(x, z, p)) return true
        for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
          const dx = p[i] - p[j],
            dz = p[i + 1] - p[j + 1],
            u = x - p[j],
            v = z - p[j + 1]
          const t = clamp((u * dx + v * dz) / (dx * dx + dz * dz || 1))
          if ((u - t * dx) ** 2 + (v - t * dz) ** 2 < 0.25) return true
        }
        return false
      },
      0.5,
      x1,
      z1,
    )
  }
  // Golf water is a separate mesh, absent from Town and the physics grid.
  // Keep to the road decks at river crossings. Allow for the wider tidal pool.
  for (const line of [...rivers, ...streams])
    edges(
      line,
      (x, z, xx, zz) => {
        const dx = xx - x,
          dz = zz - z
        const r = rivers.includes(line) ? (Math.max(z, zz) > 2040 ? 19 : 10) : 2
        grid.add(
          x,
          z,
          (a, b) => {
            const t = clamp(((a - x) * dx + (b - z) * dz) / (dx * dx + dz * dz))
            return (
              (a - x - t * dx) ** 2 + (b - z - t * dz) ** 2 < r * r &&
              (streets.nearest(a, b)?.edge ?? Infinity) > 0.8
            )
          },
          r,
          xx,
          zz,
        )
      },
      false,
    )
  // Conservative bounds of the five in-map golf ponds (OSM water hazards,
  // © OpenStreetMap contributors, ODbL, same survey as scripts/map/golf.py).
  for (const [x, z, xx, zz] of [
    [-1715, 1423, -1656, 1530],
    [-1370, -318, -1291, -198],
    [-2854, -470, -2811, -436],
    [-2563, -198, -2530, -164],
    [-2041, -224, -2018, -192],
  ]) {
    grid.add(x, z, (a, b) => a >= x && a <= xx && b >= z && b <= zz, 0, xx, zz)
  }
  water.set(streets, grid)
  return grid
}

interface Step extends Point {
  key: number
  cost: number
  rank: number
  prev?: Step
}

// Immutable queue entries allow a cheaper arrival to supersede a queued one.
function push(queue: Step[], item: Step) {
  let i = queue.length
  while (i > 0) {
    const parent = (i - 1) >> 1
    if (queue[parent].rank <= item.rank) break
    queue[i] = queue[parent]
    i = parent
  }
  queue[i] = item
}

function pop(queue: Step[]) {
  const first = queue[0],
    last = queue.pop()!
  if (queue.length) {
    let i = 0
    while (2 * i + 1 < queue.length) {
      let child = 2 * i + 1
      if (child + 1 < queue.length && queue[child + 1].rank < queue[child].rank) child++
      if (last.rank <= queue[child].rank) break
      queue[i] = queue[child]
      i = child
    }
    queue[i] = last
  }
  return first
}

// Stay within 20 cm of the sampled centre line, including around the
// hairpin turns between a ramp and the neighbouring flight of stairs.
function simplifyDeck(path: Point[]) {
  const result = [path[0]]
  function chord(i: number, j: number) {
    const a = path[i],
      b = path[j],
      dx = b.x - a.x,
      dz = b.z - a.z
    let worst = 0.2,
      pivot = -1
    for (let k = i + 1; k < j; k++) {
      const x = path[k].x - a.x,
        z = path[k].z - a.z
      const t = clamp((dx * x + dz * z) / (dx * dx + dz * dz || 1))
      const d = Math.hypot(x - t * dx, z - t * dz)
      if (d > worst) {
        worst = d
        pivot = k
      }
    }
    if (pivot < 0) result.push(b)
    else {
      chord(i, pivot)
      chord(pivot, j)
    }
  }
  chord(0, path.length - 1)
  return result
}

/** One local query at dismount or retarget. Includes a snapshot of the
 * walker, which is the entire route if the postcard is already in reach. */
export function findWalkRoute(
  collision: Collision,
  walker: Pose,
  car: Pose,
  goal: Point & { name?: string },
  radius: number,
  preferred?: readonly Point[],
  surface?: { crossing: ReturnType<typeof createCrossing>; deck?: number },
): Point[] | undefined {
  const start = { x: walker.x, z: walker.z }
  const span = distance(start, goal)
  if (!Number.isFinite(span + radius + car.x + car.z + car.yaw) || span > range || radius < 0) return
  const crossing = surface?.crossing
  if (crossing) {
    // Church steps also set Session.deck. Only the Pasarela panels have
    // separate routes above the streets and ground-level collision discs.
    const onDeck = surface.deck !== undefined && crossing.deck(start) !== undefined
    // Named roads and postcard areas can be reached from below. A dropped
    // pin on the boards requires a real entrance, even directly overhead.
    const toDeck = (!goal.name || (onDeck && radius > 3)) && crossing.deck(goal) !== undefined
    if (onDeck || toDeck) {
      if (onDeck && span <= radius) return [start]
      if (onDeck && toDeck) return simplifyDeck([start, ...crossing.deckPaths(start, goal)[0]])
      const street = onDeck ? goal : start
      const paths = crossing.deckPaths(onDeck ? start : goal)
      function score(path: Point[]) {
        let cost = distance(path.at(-1)!, street)
        for (let i = 1; i < path.length; i++) {
          const a = path[i - 1],
            b = path[i],
            c = path[i + 1]
          cost += distance(a, b)
          // Prefer continuing down the ramp over doubling back at a fork
          // to save just a few metres via the adjacent staircase.
          if (c && (b.x - a.x) * (c.x - b.x) + (b.z - a.z) * (c.z - b.z) < 0) cost += 12
        }
        return cost
      }
      paths.sort((a, b) => score(a) - score(b))
      for (const path of paths) {
        const approach = path.pop()!,
          lip = path.at(-1)!
        const ground = onDeck
          ? groundRoute(collision, approach, car, goal, radius, preferred, { approach, lip })
          : groundRoute(collision, start, car, approach, 0, undefined, { approach, lip })
        if (!ground) continue
        const deck = simplifyDeck([onDeck ? start : { x: goal.x, z: goal.z }, ...path])
        return onDeck ? deck.concat(ground) : ground.concat(deck.reverse())
      }
      return
    }
  }
  return groundRoute(collision, start, car, goal, radius, preferred)
}

function groundRoute(
  collision: Collision,
  start: Point,
  car: Pose,
  goal: Point,
  radius: number,
  preferred?: readonly Point[],
  entrance?: { approach: Point; lip: Point },
): Point[] | undefined {
  const streets = collision.streets,
    wet = waterIndex(streets)
  const sn = Math.sin(car.yaw),
    cs = Math.cos(car.yaw)
  const hit = { kind: 5 }

  function clear(x: number, z: number, pad: number) {
    const u = x - car.x,
      v = z - car.z,
      t = clamp(u * sn + v * cs, -1.3, 1.3)
    if ((u - t * sn) ** 2 + (v - t * cs) ** 2 < 1.25 ** 2 || z > streets.shore(x) - 0.6) return false
    for (const contains of wet.at(x, z)) if (contains(x, z)) return false
    return !collision.test(x, z, pad, false)
  }
  if (!clear(start.x, start.z, 0.345) || streets.inBuilding(start.x, start.z)) return
  if (entrance && !visible(entrance.approach, entrance.lip)) return
  if (distance(start, goal) <= radius) return [start]

  // Overlapping .45 m probes every .6 m cover a swept .31 m walker,
  // including at tangencies. A door exit only guarantees .35 m clearance,
  // so sample more closely on the first segment. Facades have solid edges.
  function visible(a: Point, b: Point, checkedEnd = false) {
    const first = a.x === start.x && a.z === start.z
    const n = Math.ceil(distance(a, b) / (first ? 0.28 : 0.6))
    for (let i = checkedEnd ? n - 1 : n; i > 0; i--) {
      const pad = first && i < n ? 0.345 : 0.45
      if (!clear(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, pad)) return false
    }
    return true
  }

  function weight(x: number, z: number) {
    streets.index?.sample(x, z, hit)
    return costByKind[hit.kind] ?? 3.5
  }

  // Shortcuts must be clear and preserve the surface preference. Otherwise
  // a straight segment can undo the whole detour around a private garden.
  function simplify(end: Step): Point[] {
    const raw: Step[] = []
    for (let p: Step | undefined = end; p; p = p.prev) raw.push(p)
    raw.reverse()
    const result = [start]
    for (let i = 0; i < raw.length - 1;) {
      const a = raw[i]
      let j = Math.min(i + 24, raw.length - 1)
      for (; j > i + 1; j--) {
        const b = raw[j],
          d = distance(a, b),
          n = Math.ceil(d)
        let sum = 0
        for (let t = 0.5; t < n; t++) sum += weight(a.x + ((b.x - a.x) * t) / n, a.z + ((b.z - a.z) * t) / n)
        if ((d * sum) / n <= (b.cost - a.cost) * 1.06 + 0.4 && visible(a, b)) break
      }
      // Drop redundant waypoints along a straight run.
      const prev = result.at(-2)
      if (prev && distance(prev, a) + distance(a, raw[j]) <= distance(prev, raw[j]) + 1e-8) result.pop()
      result.push({ x: raw[j].x, z: raw[j].z })
      i = j
    }
    return result
  }

  // Weighted A* on a walker-relative lattice. Bound both attempts together,
  // including the case where a destination is completely enclosed.
  let remaining = 2800
  function search(target: Point, reach: number, reserve = 0): Point[] | undefined {
    const queue: Step[] = [{ ...start, key: 0, cost: 0, rank: 0 }]
    const best = new Map<number, number>([[0, 0]])
    const terrain = new Map<number, number>()
    let closest: Step | undefined
    while (queue.length && remaining > reserve) {
      const p = pop(queue)
      if (best.get(p.key) !== p.cost) continue
      best.set(p.key, -1) // Closed. Each cell is expanded at most once.
      remaining--
      const d = distance(p, target)
      if (d <= reach) return simplify(p)
      if (target === goal && d <= radius && (!closest || d < distance(closest, goal))) closest = p
      if (reach < stride && d < 2 && visible(p, target)) {
        return [...simplify(p), { x: target.x, z: target.z }]
      }
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          if (!i && !j) continue
          const key = p.key + i * 65536 + j,
            old = best.get(key) ?? Infinity
          const length = i && j ? stride * Math.SQRT2 : stride
          if (p.cost + length >= old) continue
          const x = p.x + i * stride,
            z = p.z + j * stride
          let rate = terrain.get(key)
          if (rate === undefined) {
            rate = clear(x, z, 0.45) ? weight(x, z) : Infinity
            terrain.set(key, rate)
          }
          const cost = p.cost + length * rate
          if (cost >= old || !visible(p, { x, z }, true)) continue
          const left = Math.max(0, Math.hypot(x - target.x, z - target.z) - reach)
          // A short unpaved approach is often necessary beyond the last pavement.
          const rank = cost + 1.95 * left + 0.55 * Math.min(left, 20)
          best.set(key, cost)
          push(queue, { x, z, key, cost, rank, prev: p })
        }
    }
    if (closest) return simplify(closest)
  }

  const last = preferred?.at(-1)
  if (
    preferred &&
    last &&
    preferred.length <= 64 &&
    distance(last, goal) <= radius &&
    preferred.every((p) => distance(start, p) <= range) &&
    clear(last.x, last.z, 0.45)
  ) {
    // Join the unblocked suffix ahead of us. The parked car can cover the
    // entrance itself, especially after following the driving directions.
    let join = preferred.length - 1
    while (join > 0) {
      const a = preferred[join - 1],
        b = preferred[join]
      if (!visible(b, a)) break
      // A replan alongside the track should continue forward, even when
      // the nearest waypoint is behind the walker.
      const dx = b.x - a.x,
        dz = b.z - a.z
      const t = clamp(((start.x - a.x) * dx + (start.z - a.z) * dz) / (dx * dx + dz * dz || 1))
      if (t * distance(a, b) > 1 && Math.hypot(start.x - a.x - t * dx, start.z - a.z - t * dz) < 7) break
      join--
    }
    const entry = preferred[join]
    if (!streets.inBuilding(entry.x, entry.z)) {
      const approach = search(entry, 0, 1000)
      if (approach) return approach.concat(preferred.slice(join + 1).map(({ x, z }) => ({ x, z })))
    }
  }
  // Aim comfortably inside the pickup circle, retaining the nearest legal
  // point if only its outer rim is accessible.
  return search(goal, radius - Math.min(1.5, radius * 0.5))
}
