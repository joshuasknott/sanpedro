import { clamp, distance, type Point } from '../../math.ts'
import type { WalkPoint } from './index.ts'

// Locate the nearest part of a flight rather than the nearest corner.
// This matters at the two closely spaced parallel ramps of the A-7.
function station(line: Point[], p: Point) {
  let best = Infinity,
    along = 0
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i]
    const x = p.x - a.x,
      z = p.z - a.z,
      dx = b.x - a.x,
      dz = b.z - a.z
    const t = clamp((x * dx + z * dz) / (dx * dx + dz * dz))
    const d = (x - t * dx) ** 2 + (z - t * dz) ** 2
    if (d < best) {
      best = d
      along = i - 1 + t
    }
  }
  return along
}

function section(line: Point[], p: Point, q: Point): WalkPoint[] {
  const start = station(line, p),
    end = station(line, q)
  const corners = line.slice(Math.floor(Math.min(start, end)) + 1, Math.ceil(Math.max(start, end)))
  if (end < start) corners.reverse()
  return [p, ...corners, q].map(({ x, z }) => ({ x, z, raised: true }))
}

// A pin or the player is on the elevated walkway. Try both exits and keep
// the shorter complete path. Neither exit is allowed to cross the road below.
export function viaRamp(
  line: Point[],
  start: Point,
  goal: Point,
  onDeck: boolean,
  toDeck: boolean,
  approach: (end: Point) => WalkPoint[] | undefined,
) {
  if (onDeck && toDeck) return section(line, start, goal)
  let shortest = Infinity
  let result: WalkPoint[] | undefined
  for (const end of [line[0], line.at(-1)!]) {
    const street = approach(end)
    if (!street) continue
    const path = onDeck
      ? section(line, start, end).concat(street.slice(1))
      : street.slice(0, -1).concat(section(line, end, goal))
    const length = path.reduce((d, p, i) => d + (i ? distance(path[i - 1], p) : 0), 0)
    if (length < shortest) {
      result = path
      shortest = length
    }
  }
  return result
}
