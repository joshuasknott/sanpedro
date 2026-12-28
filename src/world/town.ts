import { withPista } from '../recent/pista.ts'
import { formerPool, withAerialPools } from '../estates/aerial-pools.ts'
import { carPark } from '../recent/gravel.ts'
import { replacesBuilding } from '../heritage/shells.ts'
import { centroid, clamp, edges, Grid, heading, inside, mix } from '../math.ts'
import { lawn, occupiedOutline } from '../azahar/site.ts'
import { bank } from '../mouth/banks.ts'
import { tableHeight } from '../roads/tables.ts'
import { rivers } from '../trees/survey.ts'
import { SurfaceIndex } from './surface.ts'
import type { Point, Pose } from '../math.ts'

export interface Road {
  id: number
  name: string
  one: boolean
  curve: boolean
  rank: number
  width: number
  p: number[]
}

export interface Town {
  roads: Road[]
  buildings: number[][]
  coast: number[]
  pools: number[][]
  paths: number[][]
  parking: number[][]
  pitches: number[][]
  green: number[][]
  fountains: number[][]
}

export interface Segment extends Pose {
  dx: number
  dz: number
  length: number
  road: Road
}

export interface Snap extends Pose {
  segment: Segment
  along: number
  offset: number
  edge: number
}

export function project(s: Segment, x: number, z: number): Snap {
  const along = clamp((x - s.x) * s.dx + (z - s.z) * s.dz, 0, s.length)
  const px = s.x + along * s.dx,
    pz = s.z + along * s.dz
  const offset = -(x - px) * s.dz + (z - pz) * s.dx
  return {
    x: px,
    z: pz,
    yaw: s.yaw,
    along,
    offset,
    segment: s,
    edge: Math.hypot(x - px, z - pz) - s.road.width * 0.5,
  }
}

// The western river runs north to south. Between the surveyed banks the
// narrow outlet bends more sharply than the simplified walking-route line.
function guadalminaX(z: number) {
  if (z >= 2020 && z <= 2198) return (bank(z, -1) + bank(z, 1)) / 2
  const line = rivers[1]
  for (let i = 2; i < line.length; i += 2) {
    if (z > line[i + 1]) continue
    const t = clamp((z - line[i - 1]) / (line[i + 1] - line[i - 1]))
    return mix(line[i - 2], line[i], t)
  }
  return line[line.length - 2]
}

export class Streets {
  readonly terrain: Int16Array
  readonly data: Town
  // Keep the order of the vintage survey for seed-dependent decoration.
  // The corrected map below is authoritative for buildings and collisions.
  readonly buildingSlots: number[][]
  readonly segments: Segment[] = []
  readonly roads = new Grid<Segment>(24)
  readonly lots = new Grid<{ p: number[]; roof: number }>(32)
  readonly index?: SurfaceIndex
  constructor(data: Town, terrain: Int16Array, ground?: Int16Array) {
    // All consumers need the same ordered lots, including the placement
    // baker and gameplay checks. Keep the source polygons intact for tools.
    this.buildingSlots = data.buildings.filter((b) => {
      const { x, z } = centroid(b.slice(2))
      return !replacesBuilding(x, z)
    })
    const buildings = this.buildingSlots.filter((b) => !formerPool(b))
    // The aerial-fitted gravel apron shares its exact boundary with the
    // street map, placement baker, pedestrian avoidance and driving surface.
    this.data = {
      ...data,
      buildings,
      pitches: withPista(data.pitches, buildings),
      pools: withAerialPools(data.pools, buildings),
      parking: data.parking.includes(carPark) ? data.parking : [...data.parking, carPark],
    }
    this.terrain = terrain
    if (ground) this.index = new SurfaceIndex(ground, this.height)
    for (const road of data.roads) {
      edges(
        road.p,
        (x, z, xx, zz) => {
          const length = Math.hypot(xx - x, zz - z)
          if (length < 0.01) return
          const dx = (xx - x) / length,
            dz = (zz - z) / length
          const s = { x, z, dx, dz, length, road, yaw: heading(dx, dz) }
          this.segments.push(s)
          this.roads.add(x, z, s, 24, xx, zz)
        },
        false,
      )
    }
    for (const b of buildings) {
      const p = occupiedOutline(b)
      let high = -Infinity
      let x0 = Infinity,
        z0 = Infinity,
        x1 = -Infinity,
        z1 = -Infinity
      for (let i = 0; i < p.length; i += 2) {
        high = Math.max(high, this.height(p[i], p[i + 1]))
        x0 = Math.min(x0, p[i])
        z0 = Math.min(z0, p[i + 1])
        x1 = Math.max(x1, p[i])
        z1 = Math.max(z1, p[i + 1])
      }
      // Conservative envelope of the floor heights, roof tiles and parapets
      // in buildings.ts. The orbit camera can clear a roof at long range.
      const peak = b[1] === 0 || (b[1] === 2 && b[0] < 4) ? 2.3 : 0.8
      const roof = high + 0.12 + b[0] * (b[1] === 3 ? 3.84 : 3.35) + peak
      this.lots.add(x0, z0, { p, roof }, 2, x1, z1)
    }
  }

  // IGN MDT05 samples in centimetres, 8 m apart from local (-3520, -1760).
  height = (x: number, z: number): number => {
    const u = clamp(440 + x * 0.125, 0, 639.999),
      v = clamp(220 + z * 0.125, 0, 619.999)
    const i = Math.floor(u),
      j = Math.floor(v),
      k = j * 641 + i,
      h = this.terrain
    const base = mix(mix(h[k], h[k + 1], u - i), mix(h[k + 641], h[k + 642], u - i), v - j) * 0.01
    return lawn(x, z, base) + tableHeight(x, z)
  }

  surface = (x: number, z: number) => this.index?.sample(x, z) ?? this.height(x, z)

  shore(x: number) {
    const a = this.data.coast
    let lo = 0,
      hi = a.length / 2 - 1
    while (lo < hi - 1) {
      const m = (lo + hi) >>> 1
      if (x < a[m * 2]) hi = m
      else lo = m
    }
    const i = lo * 2
    return mix(a[i + 1], a[i + 3], clamp((x - a[i]) / (a[i + 2] - a[i])))
  }

  nearest(x: number, z: number, includeService = true, global = false): Snap | undefined {
    const list = global ? this.segments : this.roads.at(x, z)
    let best: Segment | undefined
    let edge = Infinity,
      along = 0,
      px = 0,
      pz = 0
    for (const s of list) {
      if (!includeService && s.road.rank === 0) continue
      const radius = s.road.width * 0.5
      // Only a closer *edge* can win. A wide avenue can beat a nearer
      // service road. Preserve projection order and exact ties at junctions.
      const reach = edge + radius + 1e-9
      if (reach <= 0) continue
      const t = clamp((x - s.x) * s.dx + (z - s.z) * s.dz, 0, s.length)
      const cx = s.x + t * s.dx,
        cz = s.z + t * s.dz
      const dx = x - cx,
        dz = z - cz
      if (dx * dx + dz * dz > reach * reach) continue
      const e = Math.hypot(dx, dz) - radius
      if (e >= edge) continue
      best = s
      edge = e
      along = t
      px = cx
      pz = cz
    }
    if (!best) return
    const offset = -(x - px) * best.dz + (z - pz) * best.dx
    return { x: px, z: pz, yaw: best.yaw, along, offset, segment: best, edge }
  }

  inBuilding(x: number, z: number) {
    return this.lots.at(x, z).some(({ p }) => inside(x, z, p))
  }

  district({ x, z }: Point) {
    if (x < -1200 && x < guadalminaX(z)) {
      // The Casasola frontage runs from the Atalaya Park grounds to the river.
      if (x > -2300 && z > 1800) return 'Casasola · Estepona'
      return z > 940 ? 'Atalaya · Estepona' : 'Nueva Atalaya'
    }
    if ((x < -940 && z > 540) || (x < -465 && z > 1100))
      return this.shore(x) - z < 138 ? 'Playa de Guadalmina' : 'Guadalmina Baja'
    if (x < -1200) return 'Guadalmina Alta'
    if (this.shore(x) - z < 190) return x < 50 ? 'Linda Vista' : 'Paseo Marítimo'
    if (x > 605) return 'Cortijo Blanco'
    if (x < -820) return 'Guadalmina'
    if (z + x * 0.65 < -330) return x < -395 ? 'El Ingenio' : 'Casco Antiguo'
    if (z + x * 0.65 < -170) return 'Bulevar de San Pedro'
    return z > 320 && x < -60 ? 'Linda Vista' : 'Nueva Alcántara'
  }
}
