import { clamp, distance, heading, mix, ease } from '../math.ts'
import type { Pose } from '../math.ts'
import type { Collision } from './collision.ts'
import type { Race } from './events.ts'
import type { Pace } from './pace.ts'
import { neutral, Vehicle } from './physics.ts'
import { Route } from './route.ts'

function across(p: Pose, d: number): Pose {
  return { x: p.x + d * Math.cos(p.yaw), z: p.z - d * Math.sin(p.yaw), yaw: p.yaw }
}

function lateral(p: Pose, origin: Pose) {
  return (p.x - origin.x) * Math.cos(origin.yaw) - (p.z - origin.z) * Math.sin(origin.yaw)
}

// Resample in distance travelled. Recorded time and gate progress are poor
// steering coordinates when held up, pushed backwards or rounding a hairpin.
function racingLine(race: Race, pace: Pace, physics: Collision) {
  const points: Route['points'] = []
  const speeds: number[] = []
  const ratio = pace.time / race.targets[1]
  let t = 0
  for (;;) {
    const p = pace.sample(t)
    // Recordings start in the solo grid slot. Blend both lanes into
    // the racing line from the road centre, leaving room at lights out.
    if (p.progress < 18) {
      const middle = race.route.at(p.progress)
      const f = ease((p.progress - 8) / 10)
      p.x = mix(middle.x, p.x, f)
      p.z = mix(middle.z, p.z, f)
    }
    // Leave a little extra steering margin beside the tightest kerbs.
    const road = physics.streets.nearest(p.x, p.z)
    if (road && road.edge > -1.8) {
      const inward = clamp((road.edge + 1.8) / Math.max(distance(p, road), 0.1))
      p.x = mix(p.x, road.x, inward)
      p.z = mix(p.z, road.z, inward)
    }
    const last = points.at(-1)
    const ds = last ? distance(p, last) : 0
    if (!last || ds > 0.04) {
      points.push({ x: p.x, z: p.z, road: race.route.at(p.progress).road, s: (last?.s ?? 0) + ds })
      speeds.push((p.speed * ratio) ** 2)
    }
    if (t >= pace.time) break
    t = Math.min(pace.time, t + 0.75 / Math.max(p.speed, 3))
  }
  return { line: new Route(points), speeds }
}

// The same wheelbase and radius as Collision, with a continuous spine so
// parallel cars slide alongside without snagging on each other's axles.
function contact(a: Vehicle, b: Vehicle, physics: Collision) {
  if (distance(a, b) > 4.45) return
  const ax = Math.sin(a.yaw),
    az = Math.cos(a.yaw)
  const bx = Math.sin(b.yaw),
    bz = Math.cos(b.yaw)
  let dx = 0,
    dz = 0,
    best = 1.82 ** 2
  function check(x: number, z: number, ux: number, uz: number) {
    const along = clamp(x * ux + z * uz, -1.31, 1.31)
    x -= along * ux
    z -= along * uz
    const d = x * x + z * z
    if (d < best) {
      best = d
      dx = x
      dz = z
    }
  }
  for (const end of [-1.31, 1.31]) {
    check(a.x - b.x + ax * end, a.z - b.z + az * end, bx, bz)
    check(a.x - b.x - bx * end, a.z - b.z - bz * end, ax, az)
  }
  const gap = Math.sqrt(best)
  if (gap >= 1.82) return
  const nx = gap ? dx / gap : az,
    nz = gap ? dz / gap : -ax
  const approach = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz
  const impulse = Math.max(0, approach) * 0.55
  function move(c: Vehicle, depth: number) {
    c.x += nx * depth
    c.z += nz * depth
    const wall = physics.touch(c, false)
    if (!wall) return 0
    c.x += wall.nx * (wall.depth + 0.001)
    c.z += wall.nz * (wall.depth + 0.001)
    return (wall.nx * nx + wall.nz * nz) * wall.depth
  }
  function push(c: Vehicle, amount: number) {
    c.vx += nx * amount
    c.vz += nz * amount
    c.speed = -Math.sin(c.yaw) * c.vx - Math.cos(c.yaw) * c.vz
    c.side = Math.cos(c.yaw) * c.vx - Math.sin(c.yaw) * c.vz
    if (approach > 2.9) c.impact = Math.max(c.impact, approach)
  }
  const depth = (1.822 - gap) / 2
  const blocked = move(a, depth)
  const rest = move(b, -depth + blocked)
  if (rest > 0) move(a, rest)
  push(a, impulse)
  push(b, -impulse)
}

function steady(car: Vehicle) {
  return (
    car.speed >= 14 &&
    !car.braking &&
    !car.impact &&
    !car.offroad &&
    car.edge <= -0.9 &&
    Math.abs(car.rate) < 0.18 &&
    Math.abs(car.side) < 1.2 &&
    car.slip < 0.1
  )
}

export class Duel {
  readonly rival: Vehicle
  progress = 0
  finish = 0
  /** Slipstream buildup for the HUD, from 0 to 1. */
  draft = 0
  private race: Race
  private line: Route
  private speeds: number[]
  private physics: Collision
  private s = 0
  private index = 0
  private gate = 0
  private lane = 0
  private limit = Infinity
  private think = 0
  private stopping = false

  constructor(race: Race, pace: Pace, player: Vehicle, physics: Collision) {
    this.race = race
    this.physics = physics
    const { line, speeds } = racingLine(race, pace, physics)
    this.line = line
    this.speeds = speeds
    // Share all static geometry, even props added later, without inheriting
    // ambient traffic or writing to its renderer-owned list.
    const track: Collision = Object.create(physics)
    track.moving = []
    this.rival = new Vehicle(track)

    // Shift the whole grid if scenery occupies one slot. Never put the
    // rival ahead of the player in order to find a clear starting position.
    for (const d of [0, 3, 6, 9]) {
      const grid = race.route.at(d)
      for (const width of [1.43, 1.26, 1.1]) {
        const left = across(grid, -width),
          right = across(grid, width)
        if (physics.clear(left) && physics.clear(right)) {
          player.place(right, true)
          this.rival.place(left)
          this.s = d
          return
        }
      }
    }
    for (let d = 5; d < 15; d += 1) {
      const pose = {
        x: player.x + d * Math.sin(player.yaw),
        z: player.z + d * Math.cos(player.yaw),
        yaw: player.yaw,
      }
      if (physics.clear(pose)) {
        this.rival.place(pose)
        return
      }
    }
    throw Error('No clear starting grid for ' + race.id)
  }

  // A recovery starts at rest. Leave the other driver reaction and braking
  // distance. If they're bearing down on the checkpoint, rejoin behind them.
  rejoin(checkpoint: number): Pose {
    this.draft = 0
    const route = this.race.route,
      car = this.rival
    const at = Math.min(checkpoint + 1, route.length - 1)
    const normal = this.physics.spawn(route.at(at, 1))
    const v = Math.hypot(car.vx, car.vz)
    const margin = 7 + 0.4 * v + (v * v) / 24
    const ahead = (p: Pose) => -(p.x - car.x) * Math.sin(car.yaw) - (p.z - car.z) * Math.cos(car.yaw)
    const safe = (p: Pose) => distance(p, car) > margin || ahead(p) < -6
    if (safe(normal)) return normal

    for (let s = Math.min(at, this.progress - 7); s >= Math.max(0, at - margin - 20); s -= 2) {
      for (const lane of [1, 0, -1]) {
        const pose = route.at(s, lane)
        if (safe(pose) && this.physics.clear(pose)) return pose
      }
    }
    // At the first grid there may be no road behind us. Take the free
    // side of the grid and let the opponent reconsider its line immediately.
    this.think = 0
    const start = route.at(at)
    const side = lateral(car, start) > 0 ? -1 : 1
    for (const d of [1.5, 1.25, 1.05]) {
      const pose = across(start, side * d)
      if (Math.abs(lateral(car, pose)) > 2.15 && this.physics.clear(pose)) return pose
    }
    for (const back of [6, 9, 12, 15]) {
      const pose = { x: car.x + back * Math.sin(car.yaw), z: car.z + back * Math.cos(car.yaw), yaw: car.yaw }
      if (this.physics.clear(pose) && (this.physics.streets.nearest(pose.x, pose.z)?.edge ?? 0) < -1) return pose
    }
    return normal
  }

  private clearLane(lane: number, from: number, to: number) {
    for (let d = from; d <= to; d += 1.5) {
      const p = across(this.line.at(d), lane)
      if ((this.physics.streets.nearest(p.x, p.z)?.edge ?? 1) > -0.68 || this.physics.touch(p, false)) return false
    }
    return true
  }

  private decide(player: Vehicle, progress: number) {
    const car = this.rival,
      line = this.line,
      s = this.s
    this.lane = s < 8 ? -1.43 : 0
    this.limit = Infinity
    const range = 22 + car.speed ** 2 / 20
    if (distance(car, player) > range || Math.abs(this.progress - progress) > range + 15) return
    const near = line.closest(player, Math.max(0, s - 30), s + range)
    if (near.distance > 5) return
    const ref = line.at(near.s),
      ahead = near.s - s
    const offset = lateral(player, ref),
      current = lateral(car, line.at(s))
    const speed = -Math.sin(ref.yaw) * player.vx - Math.cos(ref.yaw) * player.vz
    if ((ahead < -6 && speed <= car.speed) || (ahead > 10 && speed > car.speed + 2)) return
    const side = current > offset ? 1 : -1
    const extent = (Math.abs(speed) < 0.5 ? 2.12 : 2.32) + 1.31 * Math.abs(Math.sin(player.yaw - ref.yaw))
    // Prefer the side already occupied. Never cut through a car alongside.
    for (const sign of [side, -side]) {
      const shift = sign * Math.max(sign * this.lane, extent + offset * sign)
      if (Math.abs(shift) > 3.6 || (sign !== side && Math.abs(ahead) < 6)) continue
      if (!this.clearLane(shift, s + 2, Math.max(s + 5, near.s + 4))) continue
      this.lane = shift
      if (Math.abs(current - offset) >= extent - 0.28 || ahead < 2 || ahead > 10 + car.speed) return
      this.limit = Math.max(2.6, speed + (ahead - 5) * 0.65)
      return
    }
    if (ahead > 1.5 && Math.abs(offset) < extent) {
      this.limit = Math.sqrt(Math.max(0, Math.max(speed, 0) ** 2 + 18 * (ahead - 7.8)))
    }
  }

  private drive(dt: number) {
    const car = this.rival,
      s = this.s,
      v = Math.max(car.speed, 0)
    const points = this.line.points
    while (this.index > 0 && points[this.index].s > s) this.index--
    while (this.index + 2 < points.length && points[this.index + 1].s <= s) this.index++
    const i = this.index
    // Interpolating squared speed gives constant acceleration per segment.
    const a = this.speeds[i],
      b = this.speeds[i + 1],
      ds = points[i + 1].s - points[i].s
    const target = Math.sqrt(mix(a, b, (s - points[i].s) / ds))
    const accel = Math.min(
      5 * (target - v) + (b - a) / (2 * ds),
      4 * (this.limit - v),
      7 * (Math.sqrt(23 * (this.line.length - s) + 15 ** 2) - v) - 11.5,
    )
    const input = neutral()
    input.gas = clamp((accel + 0.36 + v * v * 0.00142) / (7.85 - v * 0.071))
    if (!input.gas && v > 0.12) input.brake = clamp((-accel - 0.98 - v * v * 0.00142) / 14.9)

    // Pure pursuit as in the course QA driver, with rack and tyre lag.
    const delay = 0.23,
      rotation = car.rate * delay
    const direction = car.yaw - Math.atan2(car.side, Math.max(v, 1))
    const aimAt = s + 2.3 + v * (0.39 + delay)
    const aim = across(this.line.at(aimAt), this.lane)
    const beyond = Math.max(0, aimAt - this.line.length)
    const dx = aim.x - beyond * Math.sin(aim.yaw) - car.x + v * delay * Math.sin(direction + rotation / 2)
    const dz = aim.z - beyond * Math.cos(aim.yaw) - car.z + v * delay * Math.cos(direction + rotation / 2)
    const error = heading(dx, dz) - direction - rotation
    const curvature = (2 * Math.sin(error)) / Math.max(1, Math.hypot(dx, dz))
    const lock = Math.atan((2.57 * 13.8) / (v * v + 51))
    input.steer = clamp(Math.atan(2.57 * curvature) / lock, -1, 1)
    car.step(dt, input, false)
  }

  private slipstream(dt: number, player: Vehicle, progress: number) {
    const car = this.rival
    const gap = (player.x - car.x) * Math.sin(car.yaw) + (player.z - car.z) * Math.cos(car.yaw)
    // Centre-to-centre distance. Leave room beyond the 4.44 m contact
    // envelope and lose the tow immediately on contact or a pass.
    if (
      this.finish ||
      gap < 7 ||
      progress >= this.progress ||
      !steady(player) ||
      !steady(car) ||
      player.boosting ||
      player.fuel >= 1
    ) {
      this.draft = 0
      return
    }

    const offset = Math.abs(lateral(player, car))
    const route = this.race.route
    if (
      gap > 23 ||
      offset > 1.5 ||
      Math.abs(player.speed - car.speed) > 5 ||
      Math.abs(this.progress - progress - gap) > 3 ||
      Math.cos(player.yaw - car.yaw) < 0.99 ||
      Math.cos(player.yaw - route.at(progress).yaw) < 0.98 ||
      Math.cos(car.yaw - route.at(this.progress).yaw) < 0.98
    ) {
      // Let a small steering correction preserve some buildup, never fuel.
      this.draft = Math.max(0, this.draft - dt * 1.6)
      return
    }

    // Half a second to settle in, 1.25 s to full strength. A centred
    // line earns up to 9% of a tank per second on top of normal regen.
    this.draft = clamp(this.draft + dt * 0.8)
    const precision = (1 - 0.4 * offset) * (1 - 0.5 * clamp((gap - 12) / 11))
    player.fuel = clamp(player.fuel + dt * 0.09 * precision * ease((this.draft - 0.4) / 0.6))
  }

  step(dt: number, time: number, player: Vehicle, progress: number) {
    if (time < 0) {
      this.draft = 0
      return
    }
    const car = this.rival
    if (this.finish) {
      // Use the run-out even after a slow final corner. An immediate stop
      // would leave the car sitting on the line in front of the runner-up.
      const end = this.race.route.at(this.race.route.length)
      const travelled = -(car.x - end.x) * Math.sin(end.yaw) - (car.z - end.z) * Math.cos(end.yaw)
      if (travelled + car.speed ** 2 / 32 >= 6.4 || car.impact) this.stopping = true
      const input = neutral()
      if (this.stopping) input.brake = car.speed > 0.3 ? 1 : 0
      else if (car.speed < 5) input.gas = 0.5
      car.step(dt, input, false)
      contact(car, player, this.physics)
      return
    }
    // Choose a lane at 10 Hz, but steer and resolve contact every tick.
    this.think -= dt
    if (this.think <= 0) {
      this.think += 0.1
      this.decide(player, progress)
    }
    this.drive(dt)
    contact(car, player, this.physics)
    this.s = this.line.closest(car, Math.max(0, this.s - 3), this.s + 4).s

    // Score the live car through the same ordered gate windows as Trial.
    const { gates, route } = this.race
    const next = gates[this.gate]
    this.progress = route.closest(car, Math.max(0, (gates[this.gate - 1] ?? 0) - 15), next + 16).s
    const gate = route.at(next)
    const forward = -(car.x - gate.x) * Math.sin(gate.yaw) - (car.z - gate.z) * Math.cos(gate.yaw)
    if (
      Math.abs(this.progress - next) < 8 &&
      Math.cos(car.yaw - gate.yaw) > 0.08 &&
      forward >= -0.3 &&
      forward < 6 &&
      Math.abs(lateral(car, gate)) < gate.road.width / 2 + 3.5 &&
      distance(car, gate) <= Math.max(8, gate.road.width)
    ) {
      this.progress = Math.max(this.progress, next)
      if (++this.gate === gates.length) this.finish = time
    }
    this.slipstream(dt, player, progress)
  }
}
