import { clamp, distance, heading, turn } from '../../src/math.ts'
import type { Point } from '../../src/math.ts'
import type { Road } from '../../src/world/town.ts'
import type { Input, Vehicle } from '../../src/game/physics.ts'
import { Route } from '../../src/game/route.ts'
import type { Trial } from '../../src/game/trial.ts'

// Take a wide entry into isolated hairpins. The map joins two straight
// centre lines at a point, but even at walking pace the car needs ~4 m radius.
function drivingLine(route: Route) {
  const points: Route['points'] = []
  function add(p: Point, road: Road) {
    const last = points.at(-1)
    const length = last ? distance(last, p) : 0
    if (!last || length > 0.01) points.push({ x: p.x, z: p.z, road, s: (last?.s ?? 0) + length })
  }
  for (const [i, p] of route.points.entries()) {
    const prev = route.points[i - 1],
      next = route.points[i + 1]
    if (!prev || !next || p.road.curve || next.road.curve) {
      add(p, p.road)
      continue
    }
    const yaw = heading(p.x - prev.x, p.z - prev.z)
    const delta = turn(heading(next.x - p.x, next.z - p.z) - yaw)
    if (Math.abs(delta) < 1.8) {
      add(p, p.road)
      continue
    }
    const sign = Math.sign(delta),
      radius = 4.9,
      taper = 6
    const outside = Math.min(1.55, Math.min(p.road.width, next.road.width) / 2 - 1.4)
    const trim = (radius - outside) * Math.tan(Math.abs(delta) / 2)
    if (trim + taper >= Math.min(p.s - prev.s, next.s - p.s) * 0.5) {
      // Round the tip of short doglegs where a full arc would overlap
      // the preceding bend or the start of the next turn.
      add(route.smooth(p.s, 5), p.road)
      continue
    }
    add(route.at(p.s - trim - taper), p.road)
    const entry = route.at(p.s - trim)
    const x = entry.x - sign * (radius - outside) * Math.cos(yaw)
    const z = entry.z + sign * (radius - outside) * Math.sin(yaw)
    for (let j = 0; j <= 12; j++) {
      const a = yaw + (delta * j) / 12
      add({ x: x + sign * radius * Math.cos(a), z: z - sign * radius * Math.sin(a) }, p.road)
    }
    add(route.at(p.s + trim + taper), next.road)
  }
  return new Route(points)
}

// Sample three bend lengths so a whole roundabout doesn't look like a
// straight and a gentle sweep does not hide a much sharper turn in its middle.
function speedPlan(line: Route) {
  const limits = new Float64Array(Math.ceil(line.length) + 1)
  for (let s = limits.length - 1; s >= 0; s--) {
    const { road, yaw } = line.at(s)
    let curve = 0
    for (const half of [4, 10, 22]) {
      const before = line.at(s - half).yaw,
        after = line.at(s + half).yaw
      const bend = Math.max(
        Math.abs(turn(after - before)),
        Math.abs(turn(yaw - before)),
        Math.abs(turn(after - yaw)),
      )
      curve = Math.max(curve, bend / (2 * half))
    }
    // Vehicle's steering lock limits curvature to 13.8 / (v² + 51).
    const cap = [11, 29, 40, 44][road.rank]
    const corner = Math.max((road.curve || curve > 0.2 ? 2.9 : 3.9) ** 2, 10.9 / curve - 51)
    // Work backwards in v², allowing 10 m/s² braking, below full pedal.
    limits[s] = Math.min(cap * cap, corner, s + 1 < limits.length ? limits[s + 1] + 20 : Infinity)
  }
  // Allow the engine to pull away smoothly between close bends.
  for (let i = 1; i < limits.length; i++) limits[i] = Math.min(limits[i], limits[i - 1] + 12)
  return limits
}

/** Create once per run. Call with the live car before each fixed Session.step. */
export function createDriver(source: Trial | Route) {
  const line = drivingLine('route' in source ? source.route : source)
  const plan = speedPlan(line)
  let progress = 0
  return (car: Readonly<Vehicle>): Input => {
    // Local projection keeps intersecting and returning streets separate.
    progress = line.closest(car, Math.max(0, progress - 4), progress + 7).s
    const v = Math.max(0, car.speed)
    const i = Math.floor(progress),
      a = plan[i],
      b = plan[i + 1] ?? a
    const target = Math.sqrt(a + (b - a) * (progress - i))
    // d(v²)/ds = 2a. Track the plan with throttle and brake, compensating
    // for rolling resistance and engine braking from Vehicle.step.
    const accel = 5 * (target - v) + (b - a) / 2
    const gas = clamp((accel + 0.36 + v * v * 0.00142) / (7.85 - v * 0.071))
    const brake = gas ? 0 : clamp((-accel - 0.98 - v * v * 0.00142) / 14.9)

    // Pure pursuit from the predicted velocity vector. Allow time for the
    // steering rack, yaw response and tyre grip, especially on fast straights.
    const delay = 0.23
    const direction = car.yaw - Math.atan2(car.side, Math.max(v, 1))
    const rotation = car.rate * delay
    const look = 2.5 + 0.4 * v
    const s = progress + v * delay + look
    const aim = line.at(s)
    const beyond = Math.max(0, s - line.length)
    const dx = aim.x - beyond * Math.sin(aim.yaw) - car.x + v * delay * Math.sin(direction + rotation / 2)
    const dz = aim.z - beyond * Math.cos(aim.yaw) - car.z + v * delay * Math.cos(direction + rotation / 2)
    const error = heading(dx, dz) - direction - rotation
    const curvature = (2 * Math.sin(error)) / Math.max(1, Math.hypot(dx, dz))
    const lock = Math.atan((2.57 * 13.8) / (v * v + 51))
    const steer = clamp(Math.atan(2.57 * curvature) / lock, -1, 1)
    return { steer, gas, brake, boost: false, slide: false, lookBack: false }
  }
}
