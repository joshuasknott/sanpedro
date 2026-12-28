import { Grid, edges, inside, random } from '../math.ts'
import { reserveEntrances } from '../estates/access.ts'
import { parkingClearance } from '../parque/parkingSite.ts'
import { neighbours } from '../people/routes.ts'
import { isLandmarkArea } from '../landmarks/sites.ts'
import { nodeKey, signals, zebra } from '../roads/survey.ts'
import type { Streets, Road } from '../world/town.ts'
import { banks, bridges, post, stops, trees } from './sites.ts'

// Ordered byte codes in the production placement file.
export const kinds = [
  'villa',
  'avenue',
  'trunk',
  'boulevard',
  'duero',
  'bench',
  'bin',
  'bollard',
  'hydrant',
  'mail',
  'utility',
  'island',
  'shelter',
  'stop',
  'taxiBench',
] as const
export type Kind = (typeof kinds)[number]

export interface Site {
  kind: Kind
  x: number
  z: number
  y: number
  // Local +Z faces the street. Local +X runs along the kerb.
  ux: number
  uz: number
  stop?: number
}
type Disc = { x: number; z: number; r: number }
type Axis = { x: number; z: number; dx: number; dz: number }
type Curb = Axis & { road: Road }

// Half-width and half-depth, including the roof overhangs of the shelters.
const bounds: Record<Kind, [number, number]> = {
  villa: [0.23, 0.23],
  avenue: [0.2, 0.2],
  trunk: [0.23, 0.23],
  boulevard: [0.2, 0.2],
  duero: [0.18, 0.18],
  bench: [1, 0.37],
  taxiBench: [1, 0.37],
  bin: [0.27, 0.28],
  bollard: [0.11, 0.11],
  hydrant: [0.25, 0.2],
  mail: [0.31, 0.31],
  utility: [0.46, 0.26],
  island: [1.97, 0.49],
  shelter: [2.18, 0.88],
  stop: [0.28, 0.16],
}
const setback: Record<Kind, number> = {
  villa: 0.84,
  avenue: 0.86,
  trunk: 1.35,
  boulevard: 0.95,
  duero: 1,
  bench: 1.28,
  taxiBench: 1.28,
  bin: 0.95,
  bollard: 0.71,
  hydrant: 0.92,
  mail: 1.07,
  utility: 1.32,
  island: 1.29,
  shelter: 2.05,
  stop: 1.1,
}

function sampleLine(p: number[], start: number, interval: number, visit: (point: Axis) => void) {
  let next = start
  edges(
    p,
    (x, z, xx, zz) => {
      const length = Math.hypot(xx - x, zz - z)
      if (length < 0.01) return
      const dx = (xx - x) / length,
        dz = (zz - z) / length
      for (; next < length; next += interval) visit({ x: x + dx * next, z: z + dz * next, dx, dz })
      next -= length
    },
    false,
  )
}

function obstacles(streets: Streets) {
  const grid = new Grid<number[]>(30)
  for (const feature of [streets.data.pools, streets.data.pitches, streets.data.parking]) {
    for (const p of feature) {
      let x0 = Infinity,
        z0 = Infinity,
        x1 = -Infinity,
        z1 = -Infinity
      for (let i = 0; i < p.length; i += 2) {
        x0 = Math.min(x0, p[i])
        z0 = Math.min(z0, p[i + 1])
        x1 = Math.max(x1, p[i])
        z1 = Math.max(z1, p[i + 1])
      }
      grid.add(x0, z0, p, 0, x1, z1)
    }
  }
  return grid
}

// Shift individual lamp stations out of driveway ramps, palms and the
// walking line while keeping the rest of the spacing on that road intact.
// Each row gives a station, movement along the kerb and optional inset.
const lampShifts = new Map<number, [number, number, number, number?][]>([
  [
    63225150,
    [
      [-1421.4, 961.7, -6.5, 0.34],
      [-1400.63, 989.87, 2.6],
    ],
  ],
  [187611979, [[-1462.13, 997.22, -6, 0.34]]],
  [1379128583, [[-1420.7, 783.45, -4.3]]],
  [63223304, [[-1602.64, 1057.62, 7]]],
  [63225159, [[-946.81, 1037.92, -2.5]]],
])

export function urbanLayout(streets: Streets) {
  const sites: Site[] = []
  const blocked = obstacles(streets)
  const space = new Grid<Disc>(12)
  function reserve(x: number, z: number, r: number) {
    space.add(x, z, { x, z, r }, r + 3)
  }
  reserveEntrances(reserve)
  // On a narrow pavement moving a lamp off a drive can put it in the
  // pedestrian lane. Include enough space for both a turn and an umbrella.
  for (const { path, lane } of neighbours()) {
    for (const { x, z } of path.nodes) reserve(x, z, lane + 0.75)
  }
  for (const [x, z] of trees) reserve(x, z, 1.25)
  for (const [x, z, r] of streets.data.fountains) reserve(x, z, r + 2.5)
  reserve(-59, -148, 9)
  reserve(31, 286, 14)
  reserve(-322, -7, 9)
  // Narrow verges where the surveyed street layout has a tree or adjacent
  // sign, including the Calle 9A approach. Keep these clear without building
  // the road paint and signal network a second time at startup.
  for (const [x, z, r] of [
    [-635.5, -265.9, 0.75],
    [463.4, 28.8, 0.71],
    [-1599.5, 694.9, 0.64],
    [485.3, -285.1, 0.71],
    [-518.9, 496.6, 0.62],
    [-450.5, -198.2, 0.71],
    [-317.3, -87.9, 0.71],
    [-33.9, -212.9, 0.64],
    [42.6, -363.5, 0.64],
    [-1222.3, 1383.6, 0.88],
    [-1380, 1181, 0.88],
    [805.9, -117.7, 0.71],
    [-345.8, -1313.4, 0.64],
    [1137.9, -316, 0.71],
    [944.2, -577.5, 0.71],
    [157.8, -1315, 0.71],
    [140.2, -348.6, 0.71],
    [-602.9, -185.2, 0.62],
    [232.7, 77.2, 0.71],
    [559.8, -412, 1.4],
    [-1772.5, 793, 2.01],
    [-1487.5, 1911.9, 0.64],
    [-1641.5, -38.4, 0.64],
    [-1661.6, 1947.4, 0.64],
    [-2341.8, 474.6, 0.64],
    [252.4, -500.7, 0.64],
    [-191.2, -1472.9, 0.71],
    [-41.9, -476.5, 0.62],
    [-157.7, -112.9, 1.4],
    [-1899, -814, 0.75],
  ])
    reserve(x, z, r)
  for (const path of [
    [-1525, 2048, -1483, 2114],
    [-1463, 1868, -1338, 1946],
  ]) {
    sampleLine(path, 0, 2, (p) => reserve(p.x, p.z, 3.4))
  }
  for (const s of streets.segments) {
    const id = nodeKey(s.x, s.z)
    if (zebra.has(id) || signals.has(id)) {
      for (const side of [-1, 1]) {
        const off = side * (s.road.width / 2 + 1)
        reserve(s.x - s.dz * off, s.z + s.dx * off, 3.4)
      }
    }
    if (bridges.has(s.road.id))
      sampleLine([s.x, s.z, s.x + s.dx * s.length, s.z + s.dz * s.length], 0, 4, (p) =>
        reserve(p.x, p.z, 0.5 * s.road.width + 3.8),
      )
  }
  // Do not block the red cycle track or put lamps in pedestrian crossings.
  for (const p of streets.data.paths) {
    if (p[0] === 1) sampleLine(p.slice(1), 0, 1.55, (a) => reserve(a.x, a.z, 1.4))
  }

  function add(kind: Kind, x: number, z: number, ux: number, uz: number, stop?: number, gap = 0.46) {
    const [w, d] = bounds[kind]
    const r = Math.hypot(w, d)
    if (parkingClearance(x, z, r)) return false
    const lamp = isLamp(kind)
    if (streets.shore(x) - z < (lamp ? 76 : 155) || isLandmarkArea(x, z, r + 1.4)) return false
    if (space.at(x, z).some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + r) ** 2)) return false
    const y = streets.index ? streets.surface(x, z) : streets.height(x, z) + 0.135
    function clear(u: number, v: number) {
      const a = x + ux * u - uz * v,
        b = z + uz * u + ux * v
      if ((streets.nearest(a, b)?.edge ?? Infinity) < gap || streets.inBuilding(a, b)) return false
      if (blocked.at(a, b).some((p) => inside(a, b, p))) return false
      const ground = streets.index ? streets.surface(a, b) : streets.height(a, b) + 0.135
      return Math.abs(y - ground) < 0.115
    }
    if (!clear(0, 0)) return false
    // The road compiler joins nearby kerbs. Also check the actual rendered road
    // height so a narrow strip between carriageways cannot host a floating lamp.
    if (y - streets.height(x, z) < 0.055) return false
    for (const side of [-1, 1]) {
      if (!clear(side * (w + 0.08), d) || !clear(side * (w + 0.08), -d - 0.18)) return false
      if (w > 0.8 && (!clear(side * w * 0.48, d) || !clear(side * w * 0.48, -d))) return false
    }
    sites.push({ kind, x, z, y, ux, uz, stop })
    reserve(x, z, r + (lamp ? 0.85 : 0.32))
    return true
  }

  function byRoad(a: Curb, side: number, kind: Kind, shift = 0, stop?: number) {
    const width = a.road.width * 0.5 + setback[kind]
    return add(
      kind,
      a.x + a.dx * shift - a.dz * width * side,
      a.z + a.dz * shift + a.dx * width * side,
      -a.dx * side,
      -a.dz * side,
      stop,
    )
  }

  function mapped(x: number, z: number, kind: Kind, index?: number) {
    const s = streets.nearest(x, z)
    if (!s || s.edge > 10 || bridges.has(s.segment.road.id)) return false
    const a = { ...s.segment, x: s.x, z: s.z }
    const side = s.offset < 0 ? -1 : 1
    return [0, 2, -2, 4.5, -4.5, 7, -7].some((shift) => byRoad(a, side, kind, shift, index))
  }

  stops.forEach(([x, z, , , covered], i) => {
    if (!covered || !mapped(x, z, 'shelter', i)) mapped(x, z, 'stop', i)
  })
  for (const [x, z] of post) {
    if (!mapped(x, z, 'mail') && z < -360) add('mail', x, z, 0, 1)
  }
  for (const [x, z] of banks) mapped(x, z, 'island')

  // Mapped taxi rank by the hotel on Calle 9. Leave the pickup bay open.
  mapped(-1411, 1771, 'taxiBench')
  mapped(-1411, 1774, 'bin')
  mapped(-1404, 1657, 'utility')
  mapped(-1425, 1716, 'hydrant')
  mapped(-1341, 1402, 'utility')

  // The pedestrian avenue has no drivable centreline. Trace the mapped axis
  // and leave the central path open, including the approach to the church.
  const duero = [-86.62, -370.71, -105.09, -464.43, -119.99, -536.19, -153.24, -701.05, -159.79, -733.36]
  sampleLine(duero, 15, 32, ({ x, z, dx, dz }) => {
    for (const offset of [2.65, -2.65, 2, -2]) {
      if (add('duero', x - dz * offset, z + dx * offset, -dx * Math.sign(offset), -dz * Math.sign(offset))) break
    }
  })

  const lights = new Grid<Disc>(24)
  const roads = streets.data.roads.filter((r) => r.rank && !r.curve && !bridges.has(r.id))
  for (const road of roads) {
    const rand = random(Math.imul(road.id, 2654435761))
    const boulevard = /Goizueta|Braille|Juan Vargas|González Portilla/.test(road.name)
    const baja = road.p[0] > -1700 && road.p[0] < -535 && road.p[1] > 655
    const main = road.rank > 1 || /Avenida|Burgos/.test(road.name)
    const kind = road.rank === 3 ? 'trunk' : boulevard ? 'boulevard' : main ? 'avenue' : 'villa'
    const shifts = lampShifts.get(road.id)
    const pitch = boulevard ? 25 : baja ? 35 : road.rank === 3 ? 44 : main ? 31 : 29
    let side = road.one || rand() < 0.5 ? 1 : -1
    sampleLine(road.p, pitch * (0.28 + rand() * 0.43), pitch, (p) => {
      // Keep a regular rhythm through short OSM ways. Dual carriageways have
      // their own outboard row and quiet villa streets use one verge at a time.
      const adjustment = shifts?.find(([x, z]) => Math.hypot(p.x - x, p.z - z) < 1)
      const along = adjustment?.[2] ?? 0
      const inset = adjustment?.[3] ?? setback[kind]
      for (const dir of road.one ? [1] : [side, -side]) {
        const offset = dir * (road.width * 0.5 + inset)
        const x = p.x + p.dx * along - p.dz * offset,
          z = p.z + p.dz * along + p.dx * offset
        if (lights.at(x, z).some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < (0.48 * pitch) ** 2)) continue
        // Keep the lamp footprint clear of the carriageway on both narrow insets.
        if (
          add(kind, x, z, -p.dx * dir, -p.dz * dir, undefined, adjustment?.[3] !== undefined ? 0.08 : undefined)
        ) {
          lights.add(x, z, { x, z, r: 0 }, 23)
          break
        }
      }
      if (main && !road.one) side *= -1
    })
  }

  const services = new Grid<Site>(64)
  for (const s of sites) if (s.kind === 'island') services.add(s.x, s.z, s, 125)
  for (const road of roads) {
    if (road.rank === 3 || !road.name || road.p[0] < -2100) continue
    const rand = random(Math.imul(road.id, 7727))
    const paseo = /Mar Mediterráneo|Goizueta|Braille|Juan Vargas|González Portilla|Constitución/.test(road.name)
    const recycle = /Lagasca|Pablo Ruiz Picasso/.test(road.name)
    const baja = road.p[0] < -535 && road.p[1] > 655
    const interval = paseo ? 33 : baja ? 117 : road.rank === 2 ? 55 : 78
    sampleLine(road.p, interval * (0.26 + 0.7 * rand()), interval, (p) => {
      const a = { ...p, road },
        side = rand() < 0.5 ? 1 : -1
      const value = rand()
      const oldTown = p.x > -720 && p.x < 360 && p.z + 0.65 * p.x < -330
      const kind =
        value < 0.11 || recycle
          ? 'island'
          : value < 0.24
            ? 'utility'
            : value < 0.36
              ? 'hydrant'
              : value < 0.62 && oldTown && !paseo
                ? 'bollard'
                : value < 0.77 || paseo
                  ? 'bench'
                  : 'bin'
      if (baja && kind !== 'hydrant' && kind !== 'utility') return
      if (kind === 'island' && ((p.z + p.x * 0.65 > -215 && !recycle) || paseo)) return
      const gap = kind === 'island' ? 125 : kind === 'hydrant' || kind === 'utility' ? 83 : 26
      if (services.at(p.x, p.z).some((q) => q.kind === kind && (p.x - q.x) ** 2 + (p.z - q.z) ** 2 < gap ** 2))
        return
      const dir = byRoad(a, side, kind) ? side : byRoad(a, -side, kind) ? -side : 0
      if (!dir) return
      const s = sites[sites.length - 1]
      services.add(s.x, s.z, s, gap)
      if (kind === 'bollard') for (const shift of [-1.85, 1.85, 3.7]) byRoad(a, dir, kind, shift)
      if (kind === 'bench' && rand() < 0.42) byRoad(a, dir, 'bin', 2.65)
    })
  }
  return urbanFromSites(sites)
}

function isLamp(kind: Kind) {
  return kind === 'villa' || kind === 'avenue' || kind === 'trunk' || kind === 'boulevard' || kind === 'duero'
}

// The same ordered footprints apply to both generated and baked sites.
export function urbanFromSites(sites: Site[]) {
  const solids: Disc[] = []
  for (const { kind, x, z, ux, uz } of sites) {
    function solid(u: number, v: number, radius: number) {
      solids.push({ x: x + ux * u - uz * v, z: z + uz * u + ux * v, r: radius })
    }
    if (isLamp(kind)) solid(0, 0, 0.15)
    if (kind === 'mail') solid(0, 0, 0.27)
    if (kind === 'utility') for (const u of [-0.2, 0.2]) solid(u, 0, 0.265)
    if (kind === 'island') for (const u of [-1.44, -0.48, 0.48, 1.44]) solid(u, 0, 0.44)
    if (kind === 'bench' || kind === 'taxiBench') for (const u of [-0.65, 0, 0.65]) solid(u, 0, 0.33)
    if (kind === 'shelter') {
      // The front is open. Only the rear glazing, seat and end panel impede travel.
      for (let i = -3; i <= 3; i++) solid(i * 0.59, -0.55, 0.3)
      for (const u of [-1.1, -0.5, 0.1]) solid(u, -0.18, 0.3)
      for (const v of [0.03, 0.48]) solid(1.8, v, 0.23)
    }
  }
  return { sites, solids }
}
