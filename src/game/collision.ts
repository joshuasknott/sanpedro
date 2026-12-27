import { Grid, clamp, edges } from '../math.ts'
import { occupiedOutline } from '../azahar/site.ts'
import type { Pose, Point } from '../math.ts'
import type { Streets } from '../world/town.ts'

export interface Disc extends Point {
  r: number
}
export interface MovingDisc extends Disc {
  vx?: number
  vz?: number
}
type Wall = Point & { dx: number; dz: number; il: number }
interface Touch {
  nx: number
  nz: number
  depth: number
  traffic: boolean
  obstacleSpeed?: number
}
export const bounds = { minX: -3064, maxX: 1201, minZ: -1451, maxZ: 2580 }
const axles = [-1.31, 0, 1.31]

/** A car-length capsule is approximated by three discs. All static props and
 * facade edges share the same broad phase. Continuous steps move under 55 cm. */
export class Collision {
  readonly streets: Streets
  readonly props = new Grid<Disc>(12)
  readonly walls = new Grid<Wall>(18)
  moving: MovingDisc[] = []
  constructor(streets: Streets) {
    this.streets = streets
    for (const b of streets.data.buildings) {
      edges(occupiedOutline(b), (x, z, xx, zz) => {
        const dx = xx - x,
          dz = zz - z
        const len2 = dx * dx + dz * dz
        if (len2 > 0.001) this.walls.add(x, z, { x, z, dx, dz, il: 1 / len2 }, 2, xx, zz)
      })
    }
  }

  add(solids: Disc[]) {
    for (const o of solids) {
      if (!isFinite(o.x + o.z + o.r) || o.r <= 0) continue
      this.props.add(o.x, o.z, o, o.r + 1.5)
    }
  }

  test(x: number, z: number, r: number, moving = true): Touch | undefined {
    let depth = 0,
      nx = 0,
      nz = 0,
      obstacle: MovingDisc | undefined
    const check = (dx: number, dz: number, span: number, mobile?: MovingDisc) => {
      const d2 = dx * dx + dz * dz
      if (d2 >= span * span) return
      const dist = Math.sqrt(d2)
      if (span - dist <= depth) return
      nx = dist ? dx / dist : 1
      nz = dist ? dz / dist : 0
      depth = span - dist
      obstacle = mobile
    }
    for (const e of this.walls.at(x, z)) {
      const t = clamp(((x - e.x) * e.dx + (z - e.z) * e.dz) * e.il)
      check(x - e.x - t * e.dx, z - e.z - t * e.dz, r)
    }
    for (const a of this.props.at(x, z)) check(x - a.x, z - a.z, r + a.r)
    if (moving) for (const a of this.moving) check(x - a.x, z - a.z, r + a.r, a)
    if (x < bounds.minX + r) return { nx: 1, nz: 0, depth: bounds.minX + r - x, traffic: false }
    if (x > bounds.maxX - r) return { nx: -1, nz: 0, depth: x - bounds.maxX + r, traffic: false }
    if (z < bounds.minZ + r) return { nx: 0, nz: 1, depth: bounds.minZ + r - z, traffic: false }
    const shore = this.streets.shore(x) - (r > 0.5 ? 4.5 : -1)
    if (z > shore - r) {
      const slope = (this.streets.shore(x + 1) - this.streets.shore(x - 1)) * 0.5
      const n = 1 / Math.sqrt(slope * slope + 1)
      return { nx: slope * n, nz: -n, depth: (z - shore + r) * n, traffic: false }
    }
    if (depth <= 0) return
    if (!obstacle) return { depth, nx, nz, traffic: false }
    const obstacleSpeed = (obstacle.vx ?? 0) * nx + (obstacle.vz ?? 0) * nz
    return { depth, nx, nz, traffic: true, obstacleSpeed }
  }

  touch(car: Pose, moving = true) {
    const sn = Math.sin(car.yaw),
      cs = Math.cos(car.yaw)
    let best: Touch | undefined
    for (const u of axles) {
      const c = this.test(car.x - u * sn, car.z - u * cs, 0.91, moving)
      if (c && (!best || c.depth > best.depth)) best = c
    }
    return best
  }

  clear(p: Pose) {
    return !this.touch(p, false) && !this.streets.inBuilding(p.x, p.z)
  }
  spawn(point: Pose): Pose {
    const snap = this.streets.nearest(point.x, point.z, false, true)!
    const s = snap.segment
    const reverse = !s.road.one && Math.cos(s.yaw - point.yaw) < 0
    const yaw = s.yaw + (reverse ? Math.PI : 0)
    const sn = Math.sin(yaw),
      cs = Math.cos(yaw)
    const offset = s.road.one ? 0 : Math.min(1.58, s.road.width * 0.215)
    for (const ahead of [0, -3, 3, -7, 7, -11, 11])
      for (const right of [offset, 0, -offset]) {
        const p = { x: snap.x + cs * right - sn * ahead, z: snap.z - sn * right - cs * ahead, yaw }
        if (this.clear(p) && !this.touch(p) && (this.streets.nearest(p.x, p.z)?.edge ?? 0) < -1.4) return p
      }
    return { x: snap.x, z: snap.z, yaw }
  }
}
