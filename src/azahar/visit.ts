import { clamp, ease, type Grid, type Point, type Pose } from '../math.ts'
import { angle, local, world } from './site.ts'

// Sliding gates are a free-roam interaction. Each wall in the collision
// grid is anchored at the pocket and can shorten within its closed bounds.
const openingRate = 1.05
type Walker = Pose & { speed: number }
type Edge = Point & { dx: number; dz: number; il: number }

export class Gate {
  readonly x: number
  readonly z: number
  readonly dx: number
  readonly dz: number
  readonly length: number
  readonly edge: Edge
  offset = 0
  private phase = 0

  constructor(u: number, v: number, du: number, dv: number) {
    const length = Math.hypot(du, dv)
    this.x = u
    this.z = v
    this.dx = du / length
    this.dz = dv / length
    this.length = length
    const a = world(u + du, v + dv),
      b = world(u, v)
    this.edge = { ...a, dx: b.x - a.x, dz: b.z - a.z, il: 1 / (length * length) }
  }

  point(along: number, out = 0) {
    return { x: this.x + along * this.dx + out * this.dz, z: this.z + along * this.dz - out * this.dx }
  }

  private fraction(dx: number, dz: number) {
    return clamp((this.dx * dx + this.dz * dz) / this.length)
  }

  private distance(p: Point) {
    const dx = p.x - this.x,
      dz = p.z - this.z
    const d = this.length * this.fraction(dx, dz)
    return Math.hypot(dx - this.dx * d, dz - this.dz * d)
  }

  private approaching(walker: Walker) {
    const d = this.distance(walker)
    if (d < (this.phase ? 3.5 : 2.32)) return true
    // A runner needs a full opening cycle before reaching the panel.
    // Preserve walking range when moving parallel to or away from it.
    if (Math.abs(walker.speed) <= 2.3) return false
    const side = (walker.x - this.x) * this.dz - (walker.z - this.z) * this.dx
    const closing =
      Math.sign(side) * walker.speed * (Math.sin(walker.yaw) * this.dz - Math.cos(walker.yaw) * this.dx)
    return d < 0.36 + closing / openingRate
  }

  step(dt: number, walker: Walker | undefined, car: Point, facing: number, speed: number) {
    const onFoot = walker && this.approaching(walker)
    const d = this.distance(car)
    // Lead an approaching bumper by one opening cycle. A car moving
    // parallel to the wall, or away down the street, gets no extra range.
    const side = (car.x - this.x) * this.dz - (car.z - this.z) * this.dx
    const closing = -Math.sign(side) * speed * facing
    const lead = Math.min(6.5, Math.max(0, closing * 1.1))
    const approach = Math.abs(facing) > 0.56 && d < 4.95 + lead
    // Keep a parked vehicle clear even if the walker leaves the driveway.
    const opening = onFoot || approach || (this.phase > 0 && d < 2.57)
    const next = clamp(this.phase + dt * (opening ? openingRate : -0.7))
    if (next === this.phase) return
    this.phase = next
    this.offset = this.length * ease(next)
    const { x, z } = this.point(this.offset)
    const end = world(x, z)
    this.edge.dx = end.x - this.edge.x
    this.edge.dz = end.z - this.edge.z
    const span = this.length - this.offset
    this.edge.il = span > 0.001 ? 1 / (span * span) : 0
  }
}

export class GardenVisit {
  readonly east = new Gate(2.94, -9.16, 0.067, 6.64)
  readonly west = new Gate(-39.21, -9.45, -0.55, 4.93)
  readonly gates = [this.east, this.west]

  constructor(walls: Grid<Edge>) {
    for (const { edge } of this.gates) walls.add(edge.x, edge.z, edge, 2, edge.x + edge.dx, edge.z + edge.dz)
  }

  step(dt: number, walker: Walker | undefined, car: Pose & { speed?: number }) {
    const p = walker ?? car
    if ((p.x < -1478 || p.x > -1401 || p.z < 936 || p.z > 1024) && !this.east.offset && !this.west.offset) return
    const c = local(car.x, car.z)
    const w = walker && { ...local(walker.x, walker.z), yaw: walker.yaw + angle, speed: walker.speed }
    const front = local(car.x - Math.sin(car.yaw), car.z - Math.cos(car.yaw))
    for (const gate of this.gates)
      gate.step(dt, w, c, (front.x - c.x) * gate.dz - (front.z - c.z) * gate.dx, car.speed ?? 0)
  }
}
