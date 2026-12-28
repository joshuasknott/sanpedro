import { aerialPools } from '../estates/aerial-pools.ts'
import { isRecent } from '../recent/sites.ts'
import { pistaRing } from '../recent/pista.ts'
import { carPark } from '../recent/gravel.ts'
import corner from '../recent/triangulo.json' with { type: 'json' }
import { reserveEntrances } from '../estates/access.ts'
import { fronts } from '../estates/fronts.ts'
import { practicePins } from '../golf/survey.ts'
import { isLandmarkArea } from '../landmarks/sites.ts'
import { Grid, clamp, edges, inside } from '../math.ts'
import { puebloClearance } from '../pueblo/sites.ts'
import { parkFootprint } from '../parque/sites.ts'
import { parkingClearance } from '../parque/parkingSite.ts'
import { patioClearance } from '../patio/sites.ts'
import { passageClear } from '../pasaje/sites.ts'
import { nodeKey, signals, zebra } from '../roads/survey.ts'
import { banks, bridges, stops } from '../urban/sites.ts'
import type { Streets } from '../world/town.ts'
import { clearings, fairways, rivers, streams } from './survey.ts'

export function bounds(p: number[]) {
  let west = Infinity,
    east = -Infinity,
    north = Infinity,
    south = -Infinity
  for (let i = 0; i < p.length; i += 2) {
    west = Math.min(west, p[i])
    east = Math.max(east, p[i])
    north = Math.min(north, p[i + 1])
    south = Math.max(south, p[i + 1])
  }
  return { west, east, north, south }
}

function segmentDistanceSq(x: number, z: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax,
    dz = bz - az
  const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))
  return (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2
}

export function nearPolygon(x: number, z: number, p: number[], pad: number) {
  if (inside(x, z, p)) return true
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if (segmentDistanceSq(x, z, p[j], p[j + 1], p[i], p[i + 1]) < pad * pad) return true
  }
  return false
}

interface Disc {
  x: number
  z: number
  r: number
  base: number
}
interface Line {
  x: number
  z: number
  xx: number
  zz: number
  r: number
}
interface Area {
  p: number[]
  building: boolean
  plaza: boolean
  margin: number
}

export function keepOpen(x: number, z: number, radius: number) {
  return (
    puebloClearance(x, z, radius) ||
    parkFootprint(x, z, radius) ||
    parkingClearance(x, z, radius) ||
    patioClearance(x, z, radius) ||
    passageClear(x, z, radius)
  )
}

export function plantingSites(streets: Streets) {
  const { data } = streets
  const space = new Grid<Disc>(12)
  const areas = new Grid<Area>(32)
  const corridors = new Grid<Line>(20)
  const reserve = (x: number, z: number, r: number, base = r) => space.add(x, z, { x, z, r, base }, r + 5)
  const area = (p: number[], building = false, plaza = false, margin = 0.35) => {
    const { west, east, north, south } = bounds(p)
    areas.add(west, north, { p, building, plaza, margin }, 6, east, south)
  }
  const corridor = (p: number[], r: number) =>
    edges(
      p,
      (x, z, xx, zz) => {
        corridors.add(x, z, { x, z, xx, zz, r }, r + 2, xx, zz)
      },
      false,
    )
  // Keep the same provisional scatter as before the new enclosures.
  // The finished plots replace both trees and collision discs in one pass.
  for (const b of streets.buildingSlots) if (!isRecent(b)) area(b.slice(2), true)
  // Preserve the stone pool terraces and the mapped street walls as well
  // as the open forecourts and recessed drives between them.
  // The recovered waterlines lie inside old planting areas. Clear
  // those terraces after scatter instead of changing all later seeds.
  const terraces: { p: number[]; margin: number; bounds: ReturnType<typeof bounds> }[] = []
  if (data.pitches.includes(pistaRing)) terraces.push({ p: pistaRing, margin: 1.25, bounds: bounds(pistaRing) })
  for (const p of data.pools) {
    const [x, z] = p
    if (x === corner.pool[0] && z === corner.pool[1]) continue
    const aerial = aerialPools.find((r) => r.p[0] === x && r.p[1] === z)
    if (x === -1443.06 && z === 963.86 && p.length === 58) {
      // Reserve the cadastral outline while scattering. The narrow
      // channel was traced later, so check it after the seeded draws.
      area([...p.slice(0, 8), ...p.slice(28)], false, false, 2.7)
      terraces.push({ p, margin: 0.98, bounds: bounds(p) })
    } else if (aerial) terraces.push({ p, margin: aerial.width + 0.7, bounds: bounds(p) })
    else if (
      (x === -1415.72 && z === 1131.09) ||
      (x === -1417.26 && z === 1234) ||
      (x === -1289.79 && z === 809.27)
    ) {
      const margin = z === 1234 ? 2.45 : 1.38
      terraces.push({ p, margin, bounds: bounds(p) })
    } else area(p, false, false, 2.7)
  }
  function onTerrace(x: number, z: number) {
    for (const { p, margin, bounds: b } of terraces) {
      if (x < b.west - margin || x > b.east + margin || z < b.north - margin || z > b.south + margin) continue
      if (nearPolygon(x, z, p, margin)) return true
    }
    return false
  }
  for (const p of fronts) {
    corridor(p.slice(2), 0.68)
    if (p[0] < 0) continue
    // A splayed stone return also projects behind the line of each gate.
    const i = 2 + p[0] * 2
    const dx = p[i + 2] - p[i],
      dz = p[i + 3] - p[i + 1],
      f = 1.5 / Math.hypot(dx, dz)
    const x = p[i] + dz * f,
      z = p[i + 1] - dx * f
    corridor([x, z, x + dx, z + dz], 0.85)
  }
  // Keep this site's old canopy exclusion during provisional scatter.
  // The fitted corner trees take over after all seeded choices have run.
  area([-1619.87, 1052.91, -1612.75, 1061.54, -1626.39, 1072.74, -1633.52, 1064.1])
  for (const list of [data.parking, data.pitches, clearings, fairways]) {
    for (const p of list) if (p !== carPark && p !== pistaRing) area(p)
  }
  for (const p of data.paths) {
    if (p[0] === 3) area(p.slice(1), false, true)
    else {
      const paseo = p[0] === 2 && p[1] > -150 && streets.shore(p[1]) - p[2] < 110
      corridor(p.slice(1), paseo ? 5.41 : [1.1, 1.3, 3.25][p[0]])
    }
  }
  // Walk-throughs from the hotel and the end of Calle 9B to the sand.
  corridor([-1525, 2048, -1483, 2114], 4.2)
  corridor([-1463, 1868, -1338, 1946], 4.2)
  // Archaeological enclosures and the chapel forecourt. Preserve the
  // surrounding eucalyptus grove outside the basilica fence.
  area([-222, 863, -267, 901, -251, 923, -201, 928, -159, 890, -162, 872, -184, 867, -202, 846])
  area([-548, 1304, -503, 1295, -474, 1335, -479, 1348, -507, 1362])
  reserve(-1433.56, 869.95, 10)
  reserve(-456.9, 1309.7, 7)
  reserve(-2203, 2090, 7)
  // Screen the hotel works from the street without growing through
  // hoardings, the rebuilt wings or the private arrival court.
  area([-1452, 1854, -1427, 1779, -1352, 1767, -1283, 1910, -1351, 1955, -1382, 1955, -1424, 1899])
  // Practice greens and short course added by the turf survey. The main
  // fairways, bunkers, tees and water hazards are in the exclusion layer.
  area([-1909, -292, -1771, -306, -1679, -139, -1715, -120, -1895, -246])
  for (const [x, z] of practicePins) reserve(x, z, 10.5)
  for (const [x, z, r] of [
    [-2019, -331, 14],
    [-1928, -316, 15],
    [-1884, -312, 14],
    [-1601, -75, 22],
    [-1660, -97, 16],
    [-1668, -118, 10],
    [-1859, -315, 11],
    [-1943, -285, 6],
  ])
    reserve(x, z, r)
  for (const line of streams) corridor(line, 3.2)
  for (const line of rivers) corridor(line, 18.4)
  // The gravel bar fans out at the estuary.
  corridor([-1544, 2070, -1538, 2101, -1529, 2128], 22)
  for (const [x, z, r] of data.fountains) reserve(x, z, r + 2.5)
  for (const [x, z] of stops) reserve(x, z, 5)
  for (const [x, z] of banks) reserve(x, z, 3)
  reserveEntrances(reserve)
  // Masonry inlays on Calle 9, the two western junctions and the old town.
  for (const [x, z, r] of [
    [-1410.51, 1688.42, 1.55],
    [-954.9, 347.5, 19.5],
    [-929.8, 497.2, 18.5],
    [-227.23, -736.16, 10.9],
  ])
    reserve(x, z, r)
  reserve(-59, -148, 9)
  reserve(31, 286, 20)
  reserve(126.58, 743.59, 15)
  reserve(-322, -7, 9)
  reserve(-1411, 1771, 4) // Calle 9 taxi rank

  const limits = bounds(data.roads.flatMap((r) => r.p))
  for (const road of data.roads) {
    if (bridges.has(road.id)) corridor(road.p, road.width / 2 + 4)
  }
  for (const s of streets.segments) {
    const key = nodeKey(s.x, s.z)
    if (signals.has(key) || zebra.has(key)) reserve(s.x, s.z, s.road.width * 0.5 + 3.6)
  }

  function fits(x: number, z: number, crown: number, shrub: boolean, plaza: boolean, bed = 0) {
    if (x < limits.west || x > limits.east || z < limits.north || z > limits.south) return false
    if (z > streets.shore(x) - (x < -150 ? 65 : 30)) return false
    const extent = Math.max(crown, bed)
    if (isLandmarkArea(x, z, extent + 0.8)) return false
    const pad = Math.max(shrub ? 1 : 0.65, bed)
    for (const o of space.at(x, z)) {
      // A low bed fits under high branches. Respect the entire root flare
      // and foliage footprint at solid objects, but let neighbouring leaves knit.
      const spacing = bed && o.base ? o.base + bed : o.r + crown
      if ((x - o.x) ** 2 + (z - o.z) ** 2 < spacing ** 2) return false
    }
    // Lamps and signs occupy the first metre of pavement. Measure from all
    // carriageways, including opposing lanes and service roads at junctions.
    for (const s of streets.roads.at(x, z)) {
      const u = x - s.x,
        v = z - s.z
      const t = clamp(u * s.dx + v * s.dz, 0, s.length)
      const gap = Math.max(s.road.curve ? 5.8 : shrub ? 2.85 : 2.26, bed ? 2.45 + bed : 0)
      if ((u - s.dx * t) ** 2 + (v - s.dz * t) ** 2 < (s.road.width * 0.5 + gap) ** 2) return false
    }
    for (const w of corridors.at(x, z)) {
      if (segmentDistanceSq(x, z, w.x, w.z, w.xx, w.zz) < (w.r + pad) ** 2) return false
    }
    for (const a of areas.at(x, z)) {
      if (plaza && a.plaza) continue
      if (nearPolygon(x, z, a.p, a.building ? extent + 0.96 : pad + a.margin)) return false
    }
    return true
  }
  function free(x: number, z: number, crown: number, shrub: boolean, plaza: boolean, bed = 0) {
    const extent = Math.max(crown, bed)
    if (keepOpen(x, z, extent + 0.55)) return false
    return fits(x, z, crown, shrub, plaza, bed)
  }
  return { free, fits, reserve, limits, onTerrace, reserveCanopy: (p: number[]) => area(p, true) }
}
