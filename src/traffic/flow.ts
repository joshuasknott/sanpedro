import { clamp, mix, random } from '../math.ts'
import type { Grid, Point, Pose } from '../math.ts'
import type { Streets } from '../world/town.ts'
import { signalLens } from '../roads/signs.ts'
import { calle7, network, radius, Route } from './routes.ts'
import type { Start } from './routes.ts'
import { bounds, vehicle } from './vehicles.ts'
import type { Car } from './vehicles.ts'
import type { MovingDisc } from '../game/collision.ts'

export const capacity = 42
const interval = 0.1,
  stride = 2.25

function d2(a: Point, x: number, z: number) {
  return (a.x - x) ** 2 + (a.z - z) ** 2
}

export class Driver {
  readonly id: number
  readonly origin: number
  readonly path: Route
  readonly car: Car
  readonly pace: number
  readonly forecast = Array.from({ length: 14 }, () => ({ x: 0, z: 0 }))
  speed = 0
  goal = 0
  braking = false
  private brakeHold = 0
  distance = 0
  signal = 0
  waiting = 0
  yielding = 0
  hold = 0

  constructor(start: Start, id: number, time: number, parked?: Point) {
    const rng = random(start.id * 45351 + id * 743)
    this.id = id
    this.origin = start.id
    this.pace = 0.87 + 0.16 * rng()
    this.path = new Route(start, rng, parked)
    this.car = vehicle(this.path, rng, true)
    this.plan(time)
    this.speed = this.goal * (0.72 + 0.23 * rng())
  }

  plan(time: number) {
    const { points, progress } = this.path
    let s = -progress,
      limit2 = 300,
      j = 0
    this.signal = 0
    if (this.hold > 0 && --this.hold === 0) this.yielding = 0
    this.goal = Infinity
    for (let i = 1; i < points.length - 2; i++) {
      const a = points[i],
        b = points[i + 1]
      limit2 = Math.min(limit2, (a.limit * this.pace) ** 2 + 4.3 * Math.max(0, s))
      if (!this.signal && s < 15) this.signal = a.signal
      const gate = a.control
      if (gate && s > 3.5 && !a.cleared) {
        if (gate.kind === 'signal') {
          const lens = signalLens(gate.x, gate.z, time)
          // Commit on amber only when a comfortable stop is no longer possible.
          if (lens === 1 && s < 6.55 + this.speed ** 2 / 6.6) a.cleared = true
          else if (lens !== 2) this.slow(s)
        } else if (gate.kind === 'stop') {
          if (this.waiting > 0.8 && s < 7) a.cleared = true
          else this.slow(s)
        }
      }
      while (j < this.forecast.length && j * stride <= s + a.length) {
        const t = (j * stride - s) / a.length
        const f = this.forecast[j++]
        f.x = mix(a.x, b.x, t)
        f.z = mix(a.z, b.z, t)
      }
      s += a.length
      if (s > 40) break
    }
    this.goal = Math.min(this.goal, Math.sqrt(limit2))
  }

  slow(space: number, ahead = 0) {
    const gap = Math.max(0, space - 6.55)
    this.goal = Math.min(this.goal, Math.sqrt(ahead * ahead + 4.8 * gap), 0.8 * ahead + 0.91 * gap)
    if (this.goal < 0.12) this.goal = 0
  }

  move(dt: number) {
    const before = this.speed
    this.speed += clamp(this.goal - before, -dt * 5.9, dt * 1.95)
    // Gentle braking trims only ~0.2 m/s per decision. Keep the lamps
    // steady across the smaller display steps between decisions.
    // Don't briefly release the lamps during the final crawl to rest.
    const slowing = this.goal < before - 0.08 || (this.brakeHold > 0 && this.goal < before)
    this.brakeHold = slowing ? 0.3 : Math.max(0, this.brakeHold - dt)
    this.braking = this.speed < 0.35 || this.brakeHold > 0
    this.waiting = this.speed < 0.25 ? this.waiting + dt : 0
    const travel = (before + this.speed) * 0.5 * dt
    this.distance += travel
    this.path.advance(travel)
  }
}

// A waiting car can straddle two branches of a fork. Its rear bumper
// must clear the through lane before a follower can pass.
function occupied(p: Point, b: Route) {
  const x = p.x - b.x,
    z = p.z - b.z
  const along = clamp(x * b.dx + z * b.dz, -1.41, 1.41)
  return (x - along * b.dx) ** 2 + (z - along * b.dz) ** 2 < 5.4
}

// First shared piece of road along two curved forecasts. Give the car
// already there priority, then circulating traffic and the earlier arrival.
function yieldPair(a: Driver, b: Driver) {
  const p = a.path,
    q = b.path
  const x = q.x - p.x,
    z = q.z - p.z
  const parallel = p.dx * q.dx + p.dz * q.dz
  if (parallel > 0.78) {
    const along = x * p.dx + z * p.dz
    if (along > 0 && Math.abs(z * p.dx - x * p.dz) < 2.1) a.slow(along, b.speed)
    if (along < 0 && Math.abs(z * q.dx - x * q.dz) < 2.1) b.slow(-along, a.speed)
  }
  const fa = a.forecast,
    fb = b.forecast
  let ia = 0,
    ib = 0,
    best = Infinity
  const na = Math.min(fa.length, Math.max(7, Math.ceil(a.speed * 1.06) + 4))
  const nb = Math.min(fb.length, Math.max(7, Math.ceil(b.speed * 1.06) + 4))
  for (let i = 0; i < na && i < best; i++) {
    for (let j = 0; j < nb && i + j < best; j++) {
      if ((!j && occupied(fa[i], q)) || (!i && occupied(fb[j], p)) || d2(fa[i], fb[j].x, fb[j].z) < 5.4) {
        ia = i
        ib = j
        best = i + j
      }
    }
  }
  if (!Number.isFinite(best)) return
  const ra = p.points[1].road,
    rb = q.points[1].road
  const ta = (ia * stride) / Math.max(3.4, a.speed) - (ra.curve ? 1.15 : ra.rank * 0.13)
  const tb = (ib * stride) / Math.max(3.4, b.speed) - (rb.curve ? 1.15 : rb.rank * 0.13)
  // Keep the grant while the paths conflict. Reassigning it every tick
  // makes opposing left turns creep into the same piece of carriageway.
  let aFirst = ta === tb ? a.id < b.id : ta < tb
  if (a.yielding === b.id) aFirst = false
  else if (b.yielding === a.id) aFirst = true
  if ((ia === 0 || ib === 0) && ia !== ib) aFirst = ia < ib
  const behind = aFirst ? b : a,
    ahead = aFirst ? a : b
  const following = parallel > 0.78 && (aFirst ? ia : ib) === 0
  if (!following) {
    behind.yielding = ahead.id
    behind.hold = 6
  }
  behind.slow((aFirst ? ib : ia) * stride + (parallel < -0.3 ? -1 : 0.85), following ? ahead.speed : 0)
}

// A fixed obstacle can sit between two forecast points. Project it along
// the approaching segment so the stop target doesn't jump 2.25 m at a time.
function stopFor(a: Driver, i: number, x: number, z: number) {
  const f = a.forecast[i],
    prev = a.forecast[i - 1]
  const along = ((x - f.x) * (f.x - prev.x) + (z - f.z) * (f.z - prev.z)) / stride
  a.slow(i * stride + along - 1)
}

// While the player walks, their parked car still occupies the road. Project
// onto its actual axle line so a parallel car clear of the lane can be passed.
function yieldParked(a: Driver, car: Pose) {
  const dx = Math.sin(car.yaw),
    dz = Math.cos(car.yaw)
  for (let i = 1; i < a.forecast.length; i++) {
    const x = a.forecast[i].x - car.x,
      z = a.forecast[i].z - car.z
    const along = clamp(x * dx + z * dz, -1.31, 1.31)
    if ((x - along * dx) ** 2 + (z - along * dz) ** 2 < 5.4) {
      stopFor(a, i, car.x, car.z)
      return
    }
  }
}

function yieldPlayer(a: Driver, x: number, z: number, vx: number, vz: number, walking: boolean) {
  const p = a.path
  const along = (x - p.x) * p.dx + (z - p.z) * p.dz
  // Without a reported heading, a stationary player might be broadside.
  const speed2 = vx * vx + vz * vz
  const stopped = speed2 < 0.49
  // A faster car following us can project onto our lane ahead. Braking for
  // that projection closes the gap. Still check its actual position on bends.
  const forward = vx * p.dx + vz * p.dz
  const side = Math.abs((z - p.z) * p.dx - (x - p.x) * p.dz)
  const trailing = along < 0 && side < 2.34 && forward > 0 && forward * forward > 0.64 * speed2
  // A walker on the pavement beside a narrow one-way street is clear
  // of the lane. Still check projected crossings between forecast samples.
  if (along > 0 && side < (walking ? 1.95 : stopped ? 3.16 : 2.34) && along < 12) {
    a.slow(along - 1)
  }
  // Check the current position as well as the projected crossing. A player
  // overtaking in an adjacent lane shouldn't cause a stream of emergency stops.
  const current2 = walking ? 2.1 ** 2 : stopped ? 11.4 : 6.6
  const projected2 = walking ? 2.1 ** 2 : 7.6
  for (let i = 1; i < a.forecast.length; i++) {
    const f = a.forecast[i],
      distance = stride * i
    const t = Math.min(1.6, distance / Math.max(4, a.speed))
    if (d2(f, x, z) < current2 || (!trailing && d2(f, x + vx * t, z + vz * t) < projected2)) {
      if (walking && stopped) stopFor(a, i, x, z)
      else a.slow(distance - 0.5)
      break
    }
  }
}

export class Flow {
  readonly drivers: Driver[] = []
  readonly moving: MovingDisc[] = []
  private streets: Streets
  private starts: Grid<Start>
  private pool: MovingDisc[] = []
  private lastX = Infinity
  private lastZ = Infinity
  private vx = 0
  private vz = 0
  private refill = 0
  private think = 0
  private serial = 0
  private clock = 0
  private nextArrival = new Map<number, number>()

  constructor(streets: Streets) {
    this.streets = streets
    this.starts = network(streets)
  }

  reset(x: number, z: number, parked?: Pose) {
    this.lastX = x
    this.lastZ = z
    this.vx = this.vz = this.think = this.serial = this.clock = this.drivers.length = 0
    this.nextArrival.clear()
    this.populate(x, z, true, parked)
    this.colliders(x, z)
  }

  // Only check at refill time. A line that stays on the carriageway or
  // its verges can expose a distant car even from the opposite pavement.
  private openStreet(p: Point, x: number, z: number) {
    let onSeven = false
    for (const t of [0.5, 0.25, 0.75, 0.125, 0.375, 0.625, 0.875]) {
      const snap = this.streets.nearest(mix(x, p.x, t), mix(z, p.z, t), false)
      if (!snap || snap.edge > 2) return false
      if (snap.segment.road.id === calle7) onSeven = true
    }
    return onSeven
  }

  private populate(x: number, z: number, initial: boolean, parked?: Pose) {
    const cars = this.drivers
    this.refill = 1.4
    for (let i = cars.length - 1; i >= 0; i--) {
      const a = cars[i],
        d = d2(a.path, x, z)
      if (d > radius ** 2 || (a.waiting > 10 && d > 180 ** 2)) {
        // Let departures clear the bend, including the turn onto Calle 6.
        const road = a.path.points[1].road.id
        if (
          a.waiting <= 10 &&
          d < (radius + 80) ** 2 &&
          (road === calle7 || road === 63225155) &&
          this.openStreet(a.path, x, z)
        )
          continue
        cars.splice(i, 1)
      }
    }
    const candidates: Start[] = []
    let desired = 0
    for (const seed of this.starts.at(x, z)) {
      const d = d2(seed, x, z)
      if (d < 247 ** 2) desired++
      if (initial ? d < 26 ** 2 || d > 260 ** 2 : d < 184 ** 2 || d > 286 ** 2) continue
      if (!initial && seed.lane.dx * (x - seed.x) + seed.lane.dz * (z - seed.z) < 18) continue
      if (parked && d2(seed, parked.x, parked.z) < 26 ** 2) continue
      candidates.push(seed)
    }
    const count = Math.min(capacity, Math.max(3, desired), initial ? capacity : cars.length + 3)
    if (cars.length >= count) return
    candidates.sort((a, b) => d2(a, x, z) - d2(b, x, z))
    for (const seed of candidates) {
      if ((this.nextArrival.get(seed.id) ?? 0) > this.clock) continue
      if (cars.some((a) => a.origin === seed.id || d2(a.path, seed.x, seed.z) < 25 ** 2)) continue
      // Avoid feeding a queue behind a parked player from the same approach.
      if (
        !initial &&
        cars.some((a) => {
          if (a.waiting < 6) return false
          const r = a.path.points[1].road,
            l = seed.lane
          return (
            (r.id === l.road.id || (r.name && r.name === l.road.name)) && a.path.dx * l.dx + a.path.dz * l.dz > 0.62
          )
        })
      )
        continue
      let start = seed
      if (!initial && seed.lane.road.id === calle7 && this.openStreet(seed, x, z)) {
        const side = seed.approach
        if (!side) continue
        const d = d2(side, x, z)
        if (d < 184 ** 2 || d > radius ** 2 || this.openStreet(side, x, z)) continue
        if (parked && d2(side, parked.x, parked.z) < 26 ** 2) continue
        if (cars.some((a) => d2(a.path, side.x, side.z) < 25 ** 2)) continue
        start = side
      }
      cars.push(new Driver(start, ++this.serial, this.clock, parked))
      this.nextArrival.set(seed.id, this.clock + (seed.lane.road.rank === 1 ? 24 : 14) + (seed.id % 8))
      if (cars.length === count) break
    }
  }

  private colliders(x: number, z: number) {
    let n = 0
    for (const a of this.drivers) {
      if (d2(a.path, x, z) >= 98 ** 2) continue
      const end = bounds(this.pool, n, a.car)
      const vx = a.path.dx * a.speed,
        vz = a.path.dz * a.speed
      for (; n < end; n++) {
        const disc = this.pool[n]
        disc.vx = vx
        disc.vz = vz
        this.moving[n] = disc
      }
    }
    this.moving.length = n
  }

  update(x: number, z: number, dt: number, time = this.clock + dt, clearance = 0, parked?: Pose) {
    if ((x - this.lastX) ** 2 + (z - this.lastZ) ** 2 > 130 ** 2) this.reset(x, z, parked)
    this.clock = time
    if (dt > 0) {
      const t = 1 - Math.exp(-7 * dt)
      this.vx = mix(this.vx, clamp((x - this.lastX) / dt, -45, 45), t)
      this.vz = mix(this.vz, clamp((z - this.lastZ) / dt, -45, 45), t)
    }
    this.lastX = x
    this.lastZ = z
    this.refill -= dt
    if (this.refill <= 0) this.populate(x, z, false, parked)
    const cars = this.drivers
    // Driver decisions at 10 Hz, smooth travel at display cadence.
    while (dt > 1e-8) {
      if (this.think < 1e-8) {
        this.think = interval
        for (const a of cars) {
          a.path.parked = parked
          a.plan(time - dt)
          // Keep yielding on low ramps until the deck clears the road below.
          if (clearance <= 2.87 && d2(a.path, x, z) < 65 ** 2) yieldPlayer(a, x, z, this.vx, this.vz, !!parked)
          if (parked && d2(a.path, parked.x, parked.z) < 40 ** 2) yieldParked(a, parked)
        }
        for (let i = 0; i < cars.length; i++) {
          const a = cars[i]
          for (let j = i + 1; j < cars.length; j++) {
            const b = cars[j]
            if (d2(a.path, b.path.x, b.path.z) < 46 ** 2) yieldPair(a, b)
          }
        }
      }
      const step = Math.min(this.think, dt)
      for (const a of cars) a.move(step)
      dt -= step
      this.think -= step
    }
    this.colliders(x, z)
  }
}
