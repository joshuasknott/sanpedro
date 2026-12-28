import { inArcadaPath } from '../arcada/paths.ts'
import { gardenWater } from '../azahar/floor.ts'
import { gardenPlot, local, world } from '../azahar/site.ts'
import type { GardenVisit } from '../azahar/visit.ts'
import type { createOverpass } from '../centro/overpass-walk.ts'
import { viaRamp } from './paths/bridge.ts'
import type { createCrossing } from '../landmarks/walk.ts'
import { clamp, distance, edges, Grid, inside } from '../math.ts'
import type { Point, Pose } from '../math.ts'
import { rivers, streams } from '../trees/survey.ts'
import type { Streets } from '../world/town.ts'
import type { Collision } from './collision.ts'
import { coastalRoute, nearCoastalPath, type WalkPoint } from './paths/index.ts'
import { overChopo } from './paths/chopo.ts'

// The map compiler (scripts/map/paving.py) bakes these classes into the
// terrain. Unclassified ground in the villa districts is often a back garden.
//                 lot, road, kerb, bike, plaza, walk, parking, pitch, green, beach, centre
const costByKind = [3.5, 1.9, 1.35, 1.3, 1, 1, 1.6, 3.8, 2.8, 1.25, 1.4]
export const localRange = 320

export function walkInRange(start: Point, goal: Point) {
  return distance(start, goal) <= localRange || (nearCoastalPath(start) && nearCoastalPath(goal))
}

type Area = (x: number, z: number) => boolean
const obstacles = new WeakMap<Streets, Grid<Area>>()

function obstacleIndex(streets: Streets) {
  const cached = obstacles.get(streets)
  if (cached) return cached
  const grid = new Grid<Area>(16)
  // Keep every ground-level connection on its own side of the motorway.
  // Include both frontage lanes. The footbridge is the only link here.
  const highway = new Set([220905458, 77958867, 1573674983, 476767867, 427268242, 888604857, 1573674982, 158563409])
  for (const { x, z, dx, dz, length, road } of streets.segments) {
    if (!highway.has(road.id)) continue
    const r = road.width * 0.5 + 0.35
    grid.add(
      x,
      z,
      (a, b) => {
        const t = clamp((a - x) * dx + (b - z) * dz, 0, length)
        return (a - x - t * dx) ** 2 + (b - z - t * dz) ** 2 < r * r
      },
      r,
      x + dx * length,
      z + dz * length,
    )
  }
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
              (streets.nearest(a, b)?.edge ?? Infinity) > 0.8 &&
              !overChopo(a, b)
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
  obstacles.set(streets, grid)
  return grid
}

// On foot a tap can target a path, the beach or the elevated deck,
// including the part of the span directly over the motorway.
export function canWalkTo(collision: Collision, p: Point) {
  const streets = collision.streets
  return (
    p.z < streets.shore(p.x) - 0.6 &&
    !streets.inBuilding(p.x, p.z) &&
    !collision.test(p.x, p.z, 0.35, false) &&
    (gardenPlot(p.x, p.z)
      ? !gardenWater(p.x, p.z)
      : !obstacleIndex(streets)
          .at(p.x, p.z)
          .some((contains) => contains(p.x, p.z)))
  )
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
function simplifyDeck(path: Point[]): WalkPoint[] {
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
  return result.map(({ x, z }) => ({ x, z, raised: true as const }))
}

// The mapped plot includes a strip of pavement beyond the west wall.
// Use the actual gate lines to distinguish the drive from that verge.
function inGarden(p: Point, garden: GardenVisit) {
  if (!gardenPlot(p.x, p.z)) return false
  const { x, z } = local(p.x, p.z)
  const side = (g: GardenVisit['east']) => (x - g.x) * g.dz - (z - g.z) * g.dx
  return side(garden.west) > 0 && side(garden.east) < 0
}

// The two long wings separate the pool garden from the surrounding streets.
// This outline runs through the buildings and only selects a route via the
// Calle 17 opening. The collision grid still checks every step on both legs.
const adelfasCourt = [-1545, 899, -1548, 835, -1444, 782, -1438, 812, -1473, 863, -1518, 882, -1533, 899]
const adelfasEntrance = { x: -1426.42, z: 782.65 }
function viaAdelfasGate(start: Point, goal: Point) {
  const inCourt = (p: Point) =>
    p.x >= -1548 && p.x <= -1438 && p.z >= 782 && p.z <= 899 && inside(p.x, p.z, adelfasCourt)
  const leaving = inCourt(start)
  if (leaving === inCourt(goal)) return false
  const outside = leaving ? goal : start
  // Keep the west car park and internal lane on the local search. The
  // separate parking apron south of the hedge is on the street side.
  return outside.x > -1498 && (outside.z >= 870 || !inArcadaPath(outside.x, outside.z, 3))
}

/** One local query at dismount or retarget. Includes a snapshot of the
 * walker, which is the entire route if the postcard is already in reach. */
export function findWalkRoute(
  collision: Collision,
  walker: Pose,
  car: Pose,
  goal: Point & { name?: string; parking?: boolean },
  radius: number,
  preferred?: readonly Point[],
  surface?: {
    crossing: ReturnType<typeof createCrossing>
    overpass?: ReturnType<typeof createOverpass>
    garden?: GardenVisit
    deck?: number
  },
): WalkPoint[] | undefined {
  const start = { x: walker.x, z: walker.z }
  const span = distance(start, goal)
  if (!Number.isFinite(span + radius + car.x + car.z + car.yaw) || radius < 0) return
  // The leaves open on approach. Plan to either side of the threshold,
  // keeping the live collision edges intact while the player is still away.
  // A public trip must never depend on taking a shortcut through the villa.
  const garden = surface?.garden
  const fromGarden = garden && inGarden(start, garden)
  const toGarden = garden && inGarden(goal, garden)
  function yardRoute(a: Point, b: Point, reach: number) {
    // Split long trips at the end of the drive serving that side of the house.
    // Otherwise the search can exhaust its budget against the opposite wall
    // and take a full street block to reach the other gate.
    const [drive, lawn] = [local(a.x, a.z), local(b.x, b.z)].sort((p, q) => p.z - q.z)
    if (drive.z < -4 && lawn.z > 0) {
      const west = lawn.x < -21 || (lawn.x < -9.5 && lawn.z < 20)
      const x = west ? -38.75 : 1
      const corner = world(x, west ? -6.95 : -6.3)
      if (Math.abs(drive.x - x) > 5 && !collision.test(corner.x, corner.z, 0.345, false)) {
        const first = groundRoute(collision, a, car, corner, 0, { yard: true })
        const last = first && groundRoute(collision, corner, car, b, reach, { yard: true })
        if (first && last) return first.concat(last.slice(1))
      }
    }
    return groundRoute(collision, a, car, b, reach, { yard: true })
  }
  if (fromGarden && toGarden) {
    return yardRoute(start, goal, radius)?.map((p) => ({ ...p, precise: true }))
  }
  if (surface && garden && fromGarden !== toGarden && span > radius) {
    const clearCar = carClearance(car)
    const outside = fromGarden ? goal : start
    const gates = [...garden.gates].sort((a, b) => distance(a.edge, outside) - distance(b.edge, outside))
    const street = { ...surface, garden: undefined }
    for (const gate of gates) {
      const sign = gate === garden.east ? 1 : -1
      // Try the middle first, then the sides if a vehicle is parked across it.
      for (const u of [gate.length / 2, 1, gate.length - 1]) {
        const at = (d: number) => {
          const p = gate.point(u, sign * d)
          return world(p.x, p.z)
        }
        const inner = at(-0.65),
          outer = at(0.65)
        // A 1.3 m gap straddles the moving leaf. Check the parked car and
        // solid posts throughout it, even while the leaf itself is shut.
        if (
          ![inner, at(0), outer].every(
            (p) =>
              clearCar(p.x, p.z, 1.3) && !collision.props.at(p.x, p.z).some((o) => distance(o, p) < o.r + 0.46),
          )
        )
          continue
        const yard = fromGarden ? yardRoute(start, inner, 0) : yardRoute(inner, goal, radius)
        if (!yard) continue
        const road = fromGarden
          ? findWalkRoute(collision, { ...outer, yaw: walker.yaw }, car, goal, radius, preferred, street)
          : findWalkRoute(collision, walker, car, outer, 0, undefined, street)
        if (!road) continue
        // Do not advance the arrows before the walker has cleared the gate
        // posts or rounded the parked car.
        road[fromGarden ? 0 : road.length - 1].precise = true
        for (const p of yard) p.precise = true
        return fromGarden ? [...yard, ...road] : [...road, ...yard]
      }
    }
  }
  const overpass = surface?.overpass
  const crossing = surface?.crossing
  // Resolve each raised endpoint before looking for a route between
  // the two street entrances. A journey can involve both bridges.
  const fromRamp = !!overpass && surface?.deck !== undefined && overpass.deck(start) !== undefined
  const toRamp = !!overpass && !goal.name && overpass.deck(goal) !== undefined
  const fromBridge = !!crossing && surface?.deck !== undefined && crossing.deck(start) !== undefined
  const toBridge =
    !!crossing && !goal.parking && (!goal.name || (fromBridge && radius > 3)) && crossing.deck(goal) !== undefined
  if (overpass && (fromRamp || toRamp))
    return viaRamp(overpass.line, start, goal, fromRamp, toRamp, (end) =>
      fromRamp ? connect(end, goal, radius, preferred) : connect(start, end, 0),
    )
  return connect(start, goal, radius, preferred, overpass?.line)

  function connect(start: Point, goal: Point, radius: number, preferred?: readonly Point[], bridge?: Point[]) {
    if (crossing && (fromBridge || toBridge)) {
      const onDeck = fromBridge
      if (onDeck && toBridge && distance(start, goal) <= radius) return [start]
      if (onDeck && toBridge) return simplifyDeck([start, ...crossing.deckPaths(start, goal)[0]])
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
          ? groundRoute(collision, approach, car, goal, radius, { preferred, entrance: { approach, lip }, bridge })
          : groundRoute(collision, start, car, approach, 0, { entrance: { approach, lip }, bridge })
        if (!ground) continue
        const deck = simplifyDeck([onDeck ? start : { x: goal.x, z: goal.z }, ...path])
        return onDeck ? deck.concat(ground) : ground.concat(deck.reverse())
      }
      return
    }
    // On the east side of Las Adelfas the long wings make the direct
    // search run out of room. Split street trips at the open Calle 17 gate,
    // retaining the normal search for local walks and a blocked opening.
    if (!preferred && !fromRamp && !toRamp && span <= localRange && span > radius && viaAdelfasGate(start, goal)) {
      const first = groundRoute(collision, start, car, adelfasEntrance, 0, { connector: true })
      const last = first && groundRoute(collision, adelfasEntrance, car, goal, radius, { connector: true })
      if (first && last) {
        first.at(-1)!.precise = true
        return first.concat(last.slice(1))
      }
    }
    return groundRoute(collision, start, car, goal, radius, { preferred, bridge })
  }
}

function carClearance(car: Pose) {
  const sn = Math.sin(car.yaw),
    cs = Math.cos(car.yaw)
  return (x: number, z: number, r: number) => {
    const u = x - car.x,
      v = z - car.z,
      t = clamp(u * sn + v * cs, -1.3, 1.3)
    return (u - t * sn) ** 2 + (v - t * cs) ** 2 >= r * r
  }
}

function groundRoute(
  collision: Collision,
  start: Point,
  car: Pose,
  goal: Point,
  radius: number,
  {
    preferred,
    entrance,
    connector,
    bridge,
    yard,
  }: {
    preferred?: readonly Point[]
    entrance?: { approach: Point; lip: Point }
    connector?: boolean
    bridge?: Point[]
    yard?: boolean
  },
): WalkPoint[] | undefined {
  const streets = collision.streets,
    blocked = yard ? undefined : obstacleIndex(streets)
  const clearCar = carClearance(car)
  // The narrow strip between an open car door and the wall can be
  // missed by a street-sized step. Keep the finer search inside the plot.
  const stride = yard ? 0.35 : 1.25
  const clearance = yard ? 0.345 : 0.45
  const hit = { kind: 5 }

  function clear(x: number, z: number, pad: number, leaving = false) {
    // A legal start may be touching the door or standing in shallow surf.
    // Let the first stride leave contact, then restore the usual margin.
    if (!clearCar(x, z, leaving ? 1.209 : 1.25)) return false
    if (!leaving && z > streets.shore(x) - 0.6) return false
    // Here the detailed pool rims already enforce walker clearance. The map's
    // extra half metre would block the narrow passage along the house.
    if (blocked) {
      for (const contains of blocked.at(x, z)) if (contains(x, z)) return false
    } else if (!gardenPlot(x, z) || gardenWater(x, z)) return false
    return !collision.test(x, z, pad, false)
  }
  if (!clear(start.x, start.z, 0.309, true) || streets.inBuilding(start.x, start.z)) return
  if (entrance && !visible(entrance.approach, entrance.lip)) return
  if (distance(start, goal) <= radius) return [start]

  // Overlapping .45 m probes every .6 m cover a swept .31 m walker,
  // including at tangencies. A door exit only guarantees .35 m clearance,
  // so sample more closely on the first segment. Facades have solid edges.
  function visible(a: Point, b: Point, checkedEnd = false) {
    const first = a.x === start.x && a.z === start.z
    const length = distance(a, b)
    const n = Math.ceil(length / (first || yard ? 0.22 : 0.6))
    for (let i = checkedEnd ? n - 1 : n; i > 0; i--) {
      const leaving = first && i < n && (i * length) / n < 1.9
      const pad = leaving ? 0.31 : first && i < n ? 0.345 : clearance
      if (!clear(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, pad, leaving)) return false
    }
    return true
  }

  function weight(x: number, z: number) {
    // The baked lot cost penalises every step around the house equally.
    if (yard) return 1
    streets.index?.sample(x, z, hit)
    // The Las Adelfas paths are surfaced over soil. Keep the lot cost everywhere off the paving.
    if (hit.kind === 0 && inArcadaPath(x, z)) return 1
    return costByKind[hit.kind] ?? 3.5
  }

  // Shortcuts must be clear and preserve the surface preference. Otherwise
  // a straight segment can undo the whole detour around a private garden.
  function simplify(end: Step): WalkPoint[] {
    const raw: Step[] = []
    for (let p: Step | undefined = end; p; p = p.prev) raw.push(p)
    raw.reverse()
    const result: WalkPoint[] = [start]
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
    // Session normally advances the arrow 1.65 m before a turn. Keep it
    // on the corner if that early turn would clip a wall or a parked car.
    for (let i = 1; i < result.length - 1; i++) {
      const a = result[i - 1],
        b = result[i],
        t = Math.min(1, 1.65 / distance(a, b))
      const early = { x: b.x + (a.x - b.x) * t, z: b.z + (a.z - b.z) * t }
      if (!visible(early, result[i + 1], true)) b.precise = true
    }
    return result
  }

  // Weighted A* on a walker-relative lattice. Bound both attempts together,
  // including the case where a destination is completely enclosed.
  let remaining = connector ? 1100 : 2800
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
            rate = clear(x, z, clearance) ? weight(x, z) : Infinity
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

  // Bound short searches independently of the distance to the final pin.
  // For long walks follow the checked footways between two local searches.
  function viaCoast() {
    if (connector || yard) return
    return coastalRoute(
      start,
      goal,
      radius,
      (a, b, r) => groundRoute(collision, a, car, b, r, { connector: true }),
      visible,
      bridge,
    )
  }
  const span = distance(start, goal)
  if (span > localRange) return viaCoast()
  // Prefer the surveyed pavements for longer walks. A local search can
  // spend its entire budget on the wrong side of a garden or the A-7.
  const nearby = !connector && !preferred && span > 175
  const streetPath = nearby ? viaCoast() : undefined
  if (streetPath) {
    let along = 0
    for (let i = 1; i < streetPath.length; i++) along += distance(streetPath[i - 1], streetPath[i])
    if (along < span * 1.65 + 25) return streetPath
  }

  const last = preferred?.at(-1)
  if (
    preferred &&
    last &&
    preferred.length <= 64 &&
    distance(last, goal) <= radius &&
    preferred.every((p) => distance(start, p) <= localRange) &&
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
  return search(goal, radius - Math.min(1.5, radius * 0.5)) ?? (nearby ? streetPath : viaCoast())
}
