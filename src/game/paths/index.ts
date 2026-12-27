import type { Point } from '../../math.ts'
import { distance, mix } from '../../math.ts'
import { boulevard } from './boulevard.ts'
import { banos } from './banos.ts'
import { cuatro } from './cuatro.ts'
import { cinco } from './cinco.ts'
import { siete } from './siete.ts'
import { villas } from './villas.ts'
import { catorce } from './catorce.ts'
import { trece } from './trece.ts'
import { casasola } from './casasola.ts'
import { cortijo } from './cortijo.ts'
import { baths } from './baths.ts'
import { shops } from './shops.ts'
import { calle8 } from './calle8.ts'
import { chapel } from './chapel.ts'
import { pueblo } from './pueblo.ts'
import { linda } from './linda.ts'
import { shore } from './shore.ts'
import { publicLane } from '../../pasaje/sites.ts'

export const walk = [
  [-1513.73, 2022.94],
  [-1525.95, 2048.33],
  [-1527.38, 2052.66],
  [-1527.12, 2060.12],
  [-1521.99, 2072.54],
  [-1516.75, 2083.38],
  [-1511.34, 2090.91],
  [-1501.2, 2100.46],
  [-1483.41, 2114.12],
  [-1460, 2126],
].map(([x, z]) => ({ x, z }))

export const coastalPaths = [
  ...calle8,
  ...casasola,
  ...cuatro,
  ...cinco,
  ...siete,
  ...villas,
  ...catorce,
  ...trece,
  ...banos,
  ...cortijo,
  ...boulevard,
  ...pueblo,
  ...chapel,
  ...shops,
  ...baths,
  walk.flatMap((p) => [p.x, p.z]),
  ...shore,
  ...linda,
  // South pavement of Calle 3, then the signed passage east of the baths.
  [-507.1, 1182.15, -503.8, 1185.25, ...publicLane.flatMap((p) => [p.x, p.z])],
]

export interface WalkPoint extends Point {
  raised?: true
  precise?: true
}

interface Junction extends Point {
  links: Junction[]
}

// Lines share exact junctions. Split long stretches of pavement and sand
// so someone midway along a beach can join in either direction.
function build(lines: number[][]) {
  const nodes = new Map<string, Junction>()
  function at(x: number, z: number) {
    const key = x + ',' + z
    let node = nodes.get(key)
    if (!node) {
      node = { x, z, links: [] }
      nodes.set(key, node)
    }
    return node
  }
  for (const line of lines) {
    let from = at(line[0], line[1])
    for (let i = 2; i < line.length; i += 2) {
      const a = from,
        b = at(line[i], line[i + 1])
      const n = Math.ceil(distance(a, b) / 18)
      for (let j = 1; j <= n; j++) {
        const to = j === n ? b : at(mix(a.x, b.x, j / n), mix(a.z, b.z, j / n))
        from.links.push(to)
        to.links.push(from)
        from = to
      }
    }
  }
  return [...nodes.values()]
}
const network = build(coastalPaths)
const within = (p: Point, node: Point) => (p.x - node.x) ** 2 + (p.z - node.z) ** 2 <= 110 ** 2
export function nearCoastalPath(p: Point) {
  return network.some((node) => within(p, node))
}

type Connect = (a: Point, b: Point, radius: number) => Point[] | undefined

// Limit the number of short-range searches if a car blocks the nearest
// connection, or a map pin is behind a wall.
function join(p: Point, segment: (node: Junction) => Point[] | undefined) {
  const options = network.filter((node) => within(p, node)).sort((a, b) => distance(a, p) - distance(b, p))
  for (const node of options.slice(0, 4)) {
    const path = segment(node)
    if (path) return { node, path }
  }
}

function shortest(start: Junction, end: Junction, bridge?: Point[]) {
  // Only the two landings are accessible from the street. The folded
  // concrete ramps may pass within metres of each other in plan view.
  const landing = (p: Point) => network.find((n) => n.x === p.x && n.z === p.z)
  const north = bridge && landing(bridge[0])
  const south = bridge && landing(bridge.at(-1)!)
  const length = bridge?.reduce((d, p, i) => d + (i ? distance(p, bridge[i - 1]) : 0), 0) ?? 0
  const next = new Set([start])
  const cost = new Map([[start, 0]])
  const prior = new Map<Junction, Junction>()
  // Only a handful of branches are open at any one time.
  while (next.size) {
    let current: Junction | undefined
    for (const p of next) if (!current || cost.get(p)! < cost.get(current)!) current = p
    if (!current) break
    if (current === end) {
      const result: WalkPoint[] = []
      for (let p: Junction | undefined = end; p; p = prior.get(p)) {
        const q = prior.get(p)
        result.push({ x: p.x, z: p.z })
        if (bridge && q && ((p === north && q === south) || (p === south && q === north))) {
          const ramp = bridge.slice(1, -1)
          if (p === south) ramp.reverse()
          for (const r of ramp) result.push({ x: r.x, z: r.z, raised: true })
        }
      }
      return result.reverse()
    }
    next.delete(current)
    const across = current === north ? south : current === south ? north : undefined
    for (const p of across ? current.links.concat(across) : current.links) {
      const d = cost.get(current)! + (p === across ? length : distance(current, p))
      if (d >= (cost.get(p) ?? Infinity)) continue
      cost.set(p, d)
      prior.set(p, current)
      next.add(p)
    }
  }
}

export function coastalRoute(
  start: Point,
  goal: Point,
  radius: number,
  connect: Connect,
  clear: (a: Point, b: Point) => boolean,
  bridge?: Point[],
) {
  if (!nearCoastalPath(start) || !nearCoastalPath(goal)) return
  const entry = join(start, (p) => connect(start, { x: p.x, z: p.z }, 0))
  if (!entry) return
  const exit = join(goal, (p) => connect({ x: p.x, z: p.z }, goal, radius))
  if (!exit) return
  const trunk = shortest(entry.node, exit.node, bridge)
  if (!trunk) return
  // Check each link against the current game. A parked car can straddle
  // the pavement even though the underlying path itself is clear.
  const path: WalkPoint[] = entry.path
  for (let i = 1; i < trunk.length; i++) {
    const a = path.at(-1)!,
      b = trunk[i]
    if (a.raised || b.raised || clear(a, b)) {
      path.push(b)
      continue
    }
    let bypass: Point[] | undefined
    const limit = Math.min(i + 3, trunk.length - 1)
    for (; i <= limit; i++) {
      if (trunk[i].raised) break
      bypass = connect(a, trunk[i], 0)
      if (bypass) break
    }
    if (!bypass) return
    path.push(...bypass.slice(1))
  }
  return path.concat(exit.path.slice(1))
}
