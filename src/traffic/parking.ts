import { clamp, edges, Grid, inside, random } from '../math.ts'
import { golfCars } from '../recent/parking.ts'
import { carPark } from '../recent/gravel.ts'
import { adelfasCars } from '../arcada/parking.ts'
import { azoteaCars } from '../azotea/parking.ts'
import { isLandmarkArea } from '../landmarks/sites.ts'
import { courtCars } from '../pasaje/parkingSite.ts'
import { playaCars, playaLot } from '../playa/parkingSite.ts'
import { residents } from '../patio/parking.ts'
import { clearingCars } from '../mouth/parking.ts'
import { parkingBays } from '../parque/parkingSite.ts'
import type { Streets } from '../world/town.ts'
import { bounds, vehicle } from './vehicles.ts'
import type { Car, Disc } from './vehicles.ts'

interface Path {
  x: number
  z: number
  u: number
  v: number
  radius: number
}

function obstructions(streets: Streets) {
  const areas = new Grid<number[]>(50),
    paths = new Grid<Path>(30)
  const { green, pools, pitches, fountains } = streets.data
  function area(p: number[]) {
    let minX = Infinity,
      minZ = Infinity,
      maxX = -Infinity,
      maxZ = -Infinity
    for (let i = 0; i < p.length; i += 2) {
      minX = Math.min(minX, p[i])
      minZ = Math.min(minZ, p[i + 1])
      maxX = Math.max(maxX, p[i])
      maxZ = Math.max(maxZ, p[i + 1])
    }
    areas.add(minX, minZ, p, 0, maxX, maxZ)
  }
  for (const p of [...green, ...pools, ...pitches]) area(p)
  for (const [kind, ...line] of streets.data.paths) {
    if (kind === 3) area(line)
    else
      edges(
        line,
        (x, z, xx, zz) => {
          const radius = (kind === 2 ? 3.2 : 1.25) + 2.6
          paths.add(x, z, { x, z, u: xx - x, v: zz - z, radius }, radius, xx, zz)
        },
        false,
      )
  }
  const blocked = (x: number, z: number) => {
    if (isLandmarkArea(x, z, 3) || z > streets.shore(x) - 45) return true
    if ((streets.nearest(x, z)?.edge ?? Infinity) < 5) return true
    if (fountains.some(([fx, fz, r]) => (fx - x) ** 2 + (fz - z) ** 2 < (r + 3) ** 2)) return true
    for (const p of paths.at(x, z)) {
      const t = clamp(((x - p.x) * p.u + (z - p.z) * p.v) / (p.u * p.u + p.v * p.v || 1))
      if ((x - p.x - t * p.u) ** 2 + (z - p.z - t * p.v) ** 2 < p.radius ** 2) return true
    }
    return false
  }
  return { blocked, areas }
}

export const parkedRange = 225

export function parking(streets: Streets) {
  const cars = new Grid<Car>(135),
    solids: Disc[] = []
  const occupied = new Grid<{ x: number; z: number; lot: number }>(8)
  const { blocked, areas } = obstructions(streets)
  // Follow the principal edge of each surveyed car park. Narrow strips are
  // parallel bays, large lots have opposing rows and a clear manoeuvring aisle.
  streets.data.parking.forEach((p, lot) => {
    // The old hotel car park (OSM 1070057716) is now the northern works.
    // Sample the interior so that a different vertex order makes no difference.
    if (p === carPark || playaLot(p) || inside(-1380, 1735, p)) return
    let longest = 0,
      u = 0,
      v = 0
    edges(p, (x, z, xx, zz) => {
      const len = Math.hypot(xx - x, zz - z)
      if (len <= longest) return
      longest = len
      u = (xx - x) / len
      v = (zz - z) / len
    })
    if (longest < 5.2) return
    let lo = Infinity,
      hi = -Infinity,
      left = Infinity,
      right = -Infinity
    for (let i = 0; i < p.length; i += 2) {
      const a = p[i] * u + p[i + 1] * v,
        b = p[i + 1] * u - p[i] * v
      lo = Math.min(lo, a)
      hi = Math.max(hi, a)
      left = Math.min(left, b)
      right = Math.max(right, b)
    }
    const parallel = right - left < 7
    const bay = parallel ? 5.95 : 2.7
    const count = Math.floor((hi - lo) / bay)
    const rows = parallel ? 1 : Math.max(1, Math.floor((right - left + 5) / 11.8))
    const rng = random(Math.round(p[0] * 100) * 577 + Math.round(p[1] * 100))
    const baja = p[0] < -1050 && p[1] > 1100
    const fill = Math.min(baja ? 0.38 : 0.54, (baja ? 17 : 24) / (rows * count))
    for (let row = 0; row < rows; row++) {
      const across = (left + right) / 2 + (row - (rows - 1) / 2) * 11.8
      for (let k = 0; k < count; k++) {
        if (rng() > fill) continue
        const along = (lo + hi) / 2 + (k - (count - 1) / 2) * bay + (rng() - 0.5) * 0.21
        const b = across + (rng() - 0.5) * 0.42
        const x = u * along - v * b,
          z = v * along + u * b
        if (!inside(x, z, p) || blocked(x, z)) continue
        if (occupied.at(x, z).some((c) => c.lot !== lot && (c.x - x) ** 2 + (c.z - z) ** 2 < 28)) continue
        const yaw = Math.atan2(v, u) + (parallel ? 0 : Math.PI / 2) + (rng() - 0.5) * 0.063
        const sign = (rng() < 0.23 ? -1 : 1) * (row % 2 ? -1 : 1)
        const dx = Math.cos(yaw) * sign,
          dz = Math.sin(yaw) * sign
        let clear = true
        for (let i = -1; i <= 1; i++)
          for (let j = -1; j <= 1; j++) {
            const px = x + 2.5 * i * dx - 1.1 * j * dz,
              pz = z + 2.5 * i * dz + 1.1 * j * dx
            if (!inside(px, pz, p) || streets.inBuilding(px, pz) || areas.at(px, pz).some((a) => inside(px, pz, a)))
              clear = false
          }
        if (!clear) continue
        const car = vehicle({ x, z, dx, dz }, rng, false)
        occupied.add(x, z, { x, z, lot }, 5.5)
        cars.add(x, z, car, parkedRange)
        bounds(solids, solids.length, car)
      }
    }
  })
  // The chapel bays are built into the street mesh, with permeable pavers
  // in the park. Keep the motorcycle area and the way to the gate open.
  const finish = random(172215)
  for (const i of [1, 3, 8, 12, 17, 20]) {
    const { x, z, dx, dz } = parkingBays[i]
    const car = vehicle({ x, z, dx: i % 3 ? dx : -dx, dz: i % 3 ? dz : -dz }, finish, false)
    cars.add(x, z, car, parkedRange)
    bounds(solids, solids.length, car)
  }
  for (const car of [
    ...residents,
    ...courtCars,
    ...playaCars,
    ...clearingCars,
    ...adelfasCars,
    ...azoteaCars,
    ...golfCars,
  ]) {
    cars.add(car.pose.x, car.pose.z, car, parkedRange)
    bounds(solids, solids.length, car)
  }
  return { cars, solids }
}
