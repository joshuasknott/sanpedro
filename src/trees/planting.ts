import { TAU, edges, inside, random } from '../math.ts'
import type { Streets } from '../world/town.ts'
import { bridges, trees } from '../urban/sites.ts'
import { cover } from './canopy.ts'
import type { Species } from './crowns.ts'
import { bounds, keepOpen, plantingSites } from './siting.ts'
import { treeRows } from './survey.ts'
import { isRecent } from '../recent/sites.ts'
import { onRecentSite } from '../recent/planting.ts'
import { clearingTrees, inClearing } from './clearings.ts'
import { cornerTrees } from './corners.ts'
import { inAzoteaPaving } from '../azotea/paving.ts'
import { nearEnclosure } from '../azotea/enclosures.ts'
import { azoteaGardens, inAzoteaBed } from './azotea.ts'
import { adelfasGardens, inAdelfasBed } from './adelfas.ts'
import { canalPath, canalPoint, canalRim } from '../estates/canal-site.ts'
import { onApproach } from '../estates/paths.ts'
import { inBancalBed, bancalGardens } from './bancal.ts'
import { inLevanteBed, levanteGardens } from './levante.ts'
import { dates, patioPoint } from '../estates/galerias-site.ts'
import { casetaGardens, inCasetaBed } from './casetas.ts'
import { inPistaBed, pistaGardens } from './pista.ts'
import { inPoolside, poolsideGardens } from './poolside.ts'
import { inParterre, parterreGardens } from './parterre.ts'
import { courtyardGardens, inCourtyardBed } from './courtyards.ts'
import canopies from './canopies.json' with { type: 'json' }
import { openGround } from '../estates/fronts.ts'
import { solarCanopy } from '../estates/solar.ts'
import { companionWing } from '../villas/court-wings.ts'
import { gardenPlot, world } from '../azahar/site.ts'
import { laneClearance } from '../playa/lane.ts'
import { garden } from '../azahar/garden.ts'

export interface Planting {
  kind: Species
  x: number
  z: number
  width: number
  height: number
  yaw: number
  tone: number
}

const spacing: Record<Species, number> = {
  date: 2.95,
  fan: 2.16,
  pine: 3.42,
  gum: 2.87,
  carob: 2.24,
  orange: 1.57,
  oleander: 0.72,
  bougainvillea: 0.82,
  hedge: 0.53,
}

const trunks: Record<Species, number> = {
  date: 0.42,
  fan: 0.28,
  pine: 0.42,
  gum: 0.48,
  carob: 0.28,
  orange: 0.18,
  oleander: 0,
  bougainvillea: 0,
  hedge: 0,
}

// Obra derivada de PNOA Máxima Actualidad (consulta 26-12-2026) CC BY 4.0 scne.es.
const squareTrees = [
  [-150, -740],
  [-144.5, -742],
  [-137.5, -743],
  [-131, -744],
  [-117, -745],
  [-130, -779],
  [-125, -780],
  [-120, -781],
  [-115, -782],
  [-178, -784],
  [-170, -780],
  [-165, -782],
  [-158, -783],
  [-178, -773],
  [-171, -774],
  [-165, -775],
  [-158, -776],
]

// IGN PNOA MA, July 2025 (scne.es, CC BY 4.0), Catastro parcel edges.
// Overlapping broad crowns opposite 135B where the coarse cover grid
// placed two palms, plus the low pair set back from the next drive.
const roadsideGardens = [
  ...courtyardGardens,
  ...adelfasGardens,
  ...azoteaGardens,
  // The dark canopy crosses the north return of the covered drive.
  // Broad crowns extend above the railings, clear of the low flat roof.
  ['carob', -1431.73, 963.31, 1.49, 1.35, 1.52, 0.14],
  ['carob', -1433.02, 958.79, 1.39, 1.49, 3.12, 0.22],
  ['carob', -1435.87, 966.16, 1.16, 1.18, 5.1, 0.36],
  ['orange', -1436.19, 956.2, 1.24, 1.34, 2.29, 0.16],
  ['carob', -1418.5, 953.7, 1.13, 1.05, 0.43, 0.23],
  ['carob', -1414.8, 957.7, 1.06, 0.97, 3.36, 0.4],
  ['carob', -1409.8, 961.25, 1.24, 1.2, 2.1, 0.33],
  ['carob', -1408.6, 965.7, 1.01, 1.07, 5.25, 0.49],
  ['carob', -1399.7, 978.55, 1.15, 1.24, 0.21, 0.24],
  ['carob', -1395.6, 982.05, 1.2, 1.08, 3.57, 0.39],
  // A clipped orange crown beside the pool canopy. Its full wind sweep
  // clears the fascia independently of the scattered trees' random yaw.
  ['orange', -1381.25, 978.75, 0.88, 0.95, 4.53, 0.41],
  ['hedge', -1402.4, 999.9, 0.92, 2.35, 1.38, 0.37],
  ['hedge', -1401.1, 1001.7, 0.98, 2.87, 2.19, 0.62],

  // IGN PNOA MA (CC BY 4.0 scne.es), 20 cm tiles from scripts/map/ortho.py.
  // Calle 8, tile -1660_890. Split the east canopy around the recessed
  // drive at z=1193. The broader crown beyond the next drive sits higher.
  ['carob', -1582.1, 1186.38, 1.22, 1.24, 3.58, 0.36],
  ['carob', -1580.62, 1198.19, 1.12, 1.35, 5.06, 0.2],
  ['pine', -1576.31, 1213.78, 0.9, 0.96, 4.54, 0.3],
  ['hedge', -1584.2, 1186.62, 0.72, 2.11, 1.83, 0.3],
  ['oleander', -1583.86, 1187.75, 0.8, 1.38, 2.17, 0.45],
  // Calle 10, tile -1660_1390. The grass wedge between the service yard
  // and the diagonal wall is separate from the existing apartment garden.
  // Trunk locations, species and the low planting are interpretations.
  ['carob', -1364.72, 1757.2, 1.43, 1.29, 1.02, 0.23],
  ['hedge', -1366.9, 1756.22, 0.83, 0.95, 2.31, 0.37],
  ['hedge', -1367.15, 1757.55, 0.68, 0.72, 1.29, 0.41],
  ['oleander', -1366.13, 1758.48, 0.74, 0.86, 3.9, 0.45],
  ['hedge', -1364.9, 1758.85, 0.56, 0.8, 4.12, 0.56],

  // Calle 9A, IGN PNOA MA (July 2025). The fan palm stands just inside
  // 300, left of the drive. Break up the screen as the garden narrows.
  ['fan', -1451.66, 1945.27, 0.75, 0.59, 2.2, 0.37],
  ['hedge', -1457.33, 1937.65, 0.89, 2.96, 2.14, 0.32],
  ['hedge', -1457.83, 1939.21, 0.58, 2.39, 0.63, 0.52],
  ['hedge', -1452.88, 1944.9, 0.55, 3.08, 3.51, 0.24],
  ['oleander', -1451.47, 1946.96, 0.63, 1.47, 2.53, 0.36],
  ['hedge', -1450.78, 1947.58, 0.68, 2.21, 4.99, 0.4],
  ['hedge', -1448.87, 1952.2, 0.69, 2.44, 1.7, 0.26],
  ['hedge', -1448.3, 1953.59, 0.58, 2.83, 5.39, 0.42],
  // The old house at 299 has gone. Low growth flanks the mesh gate,
  // with taller foliage beyond the rear boundary in the next gardens.
  ['hedge', -1463.16, 1928.41, 0.61, 0.64, 0.2, 0.48],
  ['hedge', -1462.31, 1929.65, 0.71, 1.21, 4.31, 0.37],
  ['hedge', -1458.65, 1935.02, 0.67, 0.82, 1.43, 0.66],
  ['hedge', -1458.29, 1935.98, 0.76, 1.17, 3.12, 0.36],
  ['hedge', -1462.69, 1947.81, 0.91, 2.35, 2.17, 0.43],
  ['oleander', -1464.3, 1948.99, 1.05, 1.72, 0.2, 0.37],
  ['hedge', -1465.82, 1949.46, 0.75, 2.2, 1.28, 0.32],
  ['hedge', -1472.55, 1950.3, 0.93, 2.37, 2.52, 0.41],
  ['hedge', -1474.13, 1949.07, 1.08, 3.18, 4.23, 0.31],
  ['hedge', -1475.7, 1947.83, 0.86, 1.79, 5.6, 0.55],
  // Low verge at the golf turn. Taper away from the garden waste and
  // keep the front of the two bins clear.
  ['hedge', -1483.46, 1899.68, 0.74, 0.58, 2.51, 0.44],
  ['hedge', -1484.59, 1900.62, 0.82, 1.1, 0.41, 0.58],
  ['hedge', -1485.29, 1901.96, 0.76, 0.88, 3.31, 0.27],
  ['hedge', -1486.5, 1903.04, 1.02, 1.47, 5.02, 0.36],
  ['hedge', -1486.97, 1904.55, 0.72, 0.79, 1.44, 0.5],
] as const

type Visit = (x: number, z: number, nx: number, nz: number, i: number) => void

/** Resample whole ways so a curve or a short OSM segment doesn't reset the spacing. */
function row(p: number[], start: number, step: number, visit: Visit) {
  let next = start,
    i = 0
  edges(
    p,
    (x, z, xx, zz) => {
      const len = Math.hypot(xx - x, zz - z)
      if (len < 0.01) return
      const dx = (xx - x) / len,
        dz = (zz - z) / len
      for (; next <= len; next += step) visit(x + dx * next, z + dz * next, -dz, dx, i++)
      next -= len
    },
    false,
  )
}

function baja(x: number, z: number) {
  return x > -2050 && x < -525 && z > 625
}

function grove(f: number): Species {
  return f < 0.37 ? 'pine' : f < 0.57 ? 'gum' : f < 0.72 ? 'carob' : f < 0.84 ? 'date' : f < 0.93 ? 'fan' : 'orange'
}

// Crown diameters are approximate. Give the individual PNOA observations
// first choice of garden space, after fixed civic and landmark trees.
// The separate stream keeps the rest of town stable when a crown changes.
function measuredGardens(
  sites: ReturnType<typeof plantingSites>,
  plants: Planting[],
  solids: { x: number; z: number; r: number }[],
) {
  for (const [x, z, d, hint] of canopies) {
    const r = random(Math.imul(Math.round(x * 10), 29347) ^ Math.round(z * 10))
    const q = r()
    const kind =
      hint === 1
        ? 'orange'
        : hint === 2
          ? d < 6.4
            ? 'fan'
            : 'date'
          : d > 7.2
            ? q < 0.55
              ? 'pine'
              : q < 0.73
                ? 'gum'
                : 'carob'
            : d < 4.3
              ? q < 0.53
                ? 'orange'
                : 'carob'
              : q < 0.15
                ? 'pine'
                : q < 0.33
                  ? 'gum'
                  : 'carob'
    const diameter =
      kind === 'pine'
        ? 9.72
        : kind === 'carob'
          ? 6.22
          : kind === 'orange'
            ? 3.88
            : kind === 'gum'
              ? 8.02
              : kind === 'date'
                ? 9.9
                : 7.0
    const width = Math.min(1.49, Math.max(hint === 1 ? 0.32 : 0.59, d / diameter))
    const radius = spacing[kind] * width
    if (!sites.free(x, z, radius, false, false)) continue
    const trunk = trunks[kind] * width
    const height =
      (hint === 1 ? 0.3 + 0.51 * width : hint === 2 ? 0.64 + 0.34 * width : 0.32 + 0.66 * width) *
      (0.87 + r() * 0.26)
    plants.push({ x, z, kind, width, height, yaw: r() * TAU, tone: r() })
    solids.push({ x, z, r: trunk })
    sites.reserve(x, z, radius, trunk * 1.45)
  }
}

function inOpenGround(x: number, z: number) {
  return x > -1450 && x < -1010 && z > 980 && z < 1210 && openGround.some((p) => inside(x, z, p))
}

// Keep spacing reservations and growth draws for sites lost to new walls
// and gates. Otherwise the rest of the street and later beds move too.
const cleared = [
  // Calle 5 arch and the short frontage on 7C.
  [-852.13, 1371.85],
  [-853.73, 1371.45],
  [-856.93, 1374.87],
  [-855.57, 1372.99],
  [-854.96, 1375.37],
  [-853.05, 1376.51],
  [-850.51, 1377.22],
  [-1224.02, 961.28],
  // Calle 4A divider. The second palm was already replaced by the
  // fitted carob, but its original reservation still affects the grove.
  [-1261.95, 854.91],
  [-1246.25, 838.75],
  [-1257.99, 850.21],
  [-1256.74, 852.88],
]
function clearedSite(x: number, z: number) {
  if (x < -1263 || x > -850 || ((z < 838 || z > 855) && Math.abs(z - 1374) > 4 && Math.abs(z - 961) > 1))
    return false
  return cleared.some(([a, b]) => Math.abs(x - a) < 0.01 && Math.abs(z - b) < 0.01)
}

// The aerial gives canopy density, not individual garden boundaries. Follow the
// wooded side of each street, leaving breaks at open lawns and golf frontages.
function gardens(
  streets: Streets,
  sites: ReturnType<typeof plantingSites>,
  plants: Planting[],
  plant: (x: number, z: number, kind: Species, scale: number) => boolean,
) {
  function coverAt(x: number, z: number) {
    const i = Math.floor((x - cover.west) / cover.step)
    const j = Math.floor((z - cover.north) / cover.step)
    const c = cover.rows[j]?.charCodeAt(i)
    return !c || c === 46 ? 0 : c < 97 ? 2 : 1
  }

  for (const road of streets.data.roads) {
    if (road.rank !== 1 || road.curve || bridges.has(road.id) || !/^Calle \d/.test(road.name)) continue
    if (!baja(road.p[0], road.p[1])) continue
    const rand = random(Math.imul(road.id, 5419))
    for (const side of [-1, 1]) {
      row(road.p, 5 + rand() * 11, 19.5, (x, z, nx, nz) => {
        const setback = road.width / 2 + 6.6 + rand() * 2.8
        const a = x + nx * side * setback,
          b = z + nz * side * setback
        if (streets.shore(a) - b < 90) return
        const coverHere = coverAt(a, b),
          behind = coverAt(a + nx * side * 8, b + nz * side * 8)
        if (!coverHere || (coverHere === 1 && !behind) || rand() < 0.12) return

        // Broken second storey among the tall, clear-stemmed street trees.
        // Keep the taller specimens deeper in the parcel, away from the kerb.
        if (behind) {
          const k = rand()
          const kind = behind === 1 || k < 0.56 ? 'carob' : k < 0.84 ? 'pine' : 'gum'
          const d = side * (4.5 + rand() * 4.2),
            along = rand() * 9 - 4.5
          plant(
            a + nx * d - nz * along,
            b + nz * d + nx * along,
            kind,
            kind === 'carob' ? 0.72 + rand() * 0.37 : 1.02 + rand() * 0.29,
          )
        }

        // Stagger a taller, loose screen and a lower skirt. One palette and
        // a shared height profile per drift, with the ends trailing off.
        const count = 4 + Math.floor(rand() * (coverHere === 2 ? 6 : 3))
        const bloom = rand(),
          tall = 1.85 + rand() * 1.58,
          tone = rand()
        const bow = rand() * 2 - 1
        for (let i = 0; i < count; i++) {
          const t = (2 * i) / (count - 1) - 1
          const fullness = 1 - t * t
          const shift = t * count * 0.93 + rand() * 0.55
          const depth = bow * fullness + rand() * 0.86
          for (const skirt of [false, true]) {
            if (skirt && rand() > 0.32 + 0.5 * fullness) continue
            const along = shift + (skirt ? 0.87 : 0)
            const d = side * (depth - (skirt ? 2.15 : 0))
            const px = a + nx * d - nz * along,
              pz = b + nz * d + nx * along
            const width = (skirt ? 0.67 : 1.04) + rand() * 0.36
            const radius = width * 0.59
            const removed = clearedSite(px, pz)
            if (!removed && (inOpenGround(px, pz) || !sites.free(px, pz, radius, true, false, 1.4 * width)))
              continue
            const kind =
              !skirt && bloom < 0.16 && i < 3 ? 'bougainvillea' : !skirt && bloom < 0.58 ? 'oleander' : 'hedge'
            const h = skirt ? 0.59 + rand() * 0.67 : tall * (0.58 + fullness * 0.48) + rand() * 0.44
            const height = h / (kind === 'bougainvillea' ? 2.51 : kind === 'oleander' ? 1.71 : 0.88)
            const yaw = rand() * TAU,
              tint = 0.68 * tone + 0.32 * rand()
            if (!removed) plants.push({ x: px, z: pz, kind, width, height, yaw, tone: tint })
            sites.reserve(px, pz, radius, 0)
          }
        }
      })
    }
  }
}

export function plantings(streets: Streets) {
  const { data } = streets
  const sites = plantingSites(streets)
  const { fits, reserve, limits } = sites
  // Leave room for the crowns measured on the old shopping centre and
  // coastal sites. Low scrub still uses the bare ground between them.
  sites.reserveCanopy([-1482.86, 923.42, -1478.2, 925.12, -1433.63, 891.86, -1442.8, 885.49, -1482.7, 908.05])
  sites.reserveCanopy([-946, 1560, -939, 1545, -934, 1574, -945, 1576])
  // Reserve the former Calle 9 footprint during scattering. The fitted
  // parking, trees and posts replace the result within this lot below.
  sites.reserveCanopy([
    -1465.55, 1704.6, -1450.55, 1716.7, -1444.85, 1718.9, -1427.85, 1703.75, -1431.85, 1700.5, -1440.75, 1704.2,
    -1456.4, 1698.9,
  ])
  // Check the fitted groups against the real buildings, walls and drives
  // before automatic planting reserves space in the same beds.
  const fitted = roadsideGardens.filter(([kind, x, z, width]) => {
    const shrub = !trunks[kind]
    return (
      !nearEnclosure(x, z, 0.6) &&
      !inAzoteaPaving(x, z, 0.61) &&
      sites.free(x, z, spacing[kind] * width, shrub, false, shrub ? 1.4 * width : 0)
    )
  })
  function replaced(x: number, z: number) {
    // The 563 forecourt has two palms by the covered parking and another along the wall.
    if (Math.abs(x + 1070.289) < 0.01 && Math.abs(z - 1264.763) < 0.01) return true
    // Keep the western carob's original canopy reservation until all
    // scattering is complete, then fit it with the other canal trees.
    if (x === -1458.4 && z === 964.2) return true
    if (x > -1467 && x < -1432 && z > 947 && z < 979 && (inside(x, z, canalRim) || inside(x, z, canalPath)))
      return true
    if (
      onApproach(x, z, 0.57) ||
      inPistaBed(x, z) ||
      inBancalBed(x, z) ||
      inLevanteBed(x, z) ||
      inCasetaBed(x, z) ||
      inPoolside(x, z) ||
      inParterre(x, z) ||
      inCourtyardBed(x, z) ||
      inAdelfasBed(x, z) ||
      inAzoteaBed(x, z) ||
      nearEnclosure(x, z, 0.6) ||
      inAzoteaPaving(x, z, 0.61)
    )
      return true
    const on16 = x >= -1441 && x <= -1375 && z >= 950 && z <= 1004
    const on8 = x >= -1587 && x <= -1572 && z >= 1183 && z <= 1218
    const on10 = x >= -1369 && x <= -1361 && z >= 1753 && z <= 1761
    const on9A = x >= -1490 && x <= -1445 && z >= 1898 && z <= 1956
    if (!on16 && !on8 && !on10 && !on9A) return false
    // Clear the automatic row between the bins and the fairway hedge.
    if (on9A && x < -1483 && z > 1901 && z < 1908) return true
    // The two wall plants at the fork already have a fitted border. Keep
    // the two generated shrubs from overlapping the fitted flower bed.
    if (on9A && (x + 1474.764) ** 2 + (z - 1920.83) ** 2 < 1.7 ** 2) return true
    // Allow 1.6 m for foliage around the tilted 11.2 × 5 m solar shelter.
    const dx = x - solarCanopy.x,
      dz = z - solarCanopy.z
    if (Math.abs(dx * 0.67 - dz * 0.74236) < 7.2 && Math.abs(dx * 0.74236 + dz * 0.67) < 4.1) return true
    return fitted.some(
      ([kind, cx, cz, width]) =>
        (x - cx) ** 2 + (z - cz) ** 2 < ((trunks[kind] ? spacing[kind] : 1.4) * width) ** 2,
    )
  }
  const plants: Planting[] = []
  const solids: { x: number; z: number; r: number }[] = []
  let vary = random(16871)
  function plant(x: number, z: number, kind: Species, scale = 1, plaza = false) {
    const width = scale * (0.91 + vary() * 0.2)
    const radius = spacing[kind] * width
    const shrub = !trunks[kind]
    const removed = clearedSite(x, z)
    if (!removed && (inOpenGround(x, z) || !fits(x, z, radius, shrub, plaza))) return false
    const height = scale * (0.87 + vary() * (kind === 'fan' ? 0.42 : 0.29))
    const yaw = vary() * TAU,
      tone = vary()
    // The north ramp now passes at head height under an orange tree.
    // Move its crown and trunk two metres onto the verge, leaving the
    // original spacing reservation intact for subsequent street trees.
    const byRamp = kind === 'orange' && Math.hypot(x + 1436.477, z - 708.165) < 0.1
    const px = byRamp ? -1437.201 : x,
      pz = byRamp ? 706.301 : z
    // Keep the same spacing and random sequence on the rest of the route.
    if (!removed && !keepOpen(x, z, (shrub ? 1.4 * width : radius) + 0.55)) {
      plants.push({ x: px, z: pz, kind, width, height, yaw, tone })
      if (!shrub) solids.push({ x: px, z: pz, r: trunks[kind] * width })
    }
    reserve(x, z, radius, trunks[kind] * width * 1.45)
    return true
  }

  for (const [x, z] of trees) {
    plant(x, z, x > 430 && z > 480 ? 'fan' : z > 0 ? 'date' : 'orange', 0.94, true)
  }
  for (const p of treeRows) {
    row(p, 0.5, 8.1, (x, z) => {
      const church = Math.abs(x + 160) < 55 && Math.abs(z + 750) < 50
      plant(x, z, church ? 'fan' : z < -320 ? 'orange' : 'carob', 0.95, true)
    })
  }

  // The long pedestrian axis from Marqués del Duero towards the church.
  const axis = [-86.62, -370.71, -105.09, -464.43, -119.99, -536.19, -153.24, -701.05, -159.79, -733.36]
  row(axis, 7, 12.6, (x, z, nx, nz, i) => {
    for (const side of [-1, 1]) {
      const d = 4.48 * side
      plant(x + d * nx, z + d * nz, z > -470 || i % 4 === 0 ? 'fan' : 'orange', 0.89, true)
    }
  })

  // Independently planted inner verges on the two carriageways. Preserve
  // pedestrian and bike paths through the wide landscaped median.
  for (const road of data.roads) {
    if (road.curve || !/Mar Mediterráneo|Carlos Cano/.test(road.name)) continue
    const med = road.name.includes('Mar Mediterráneo')
    const rand = random(Math.imul(road.id, 1627))
    const w = road.width * 0.5
    row(road.p, 5, med ? 10.9 : 9.3, (x, z, nx, nz, i) => {
      const phase = i + road.id
      if (med) {
        const kind = phase % 6 === 0 ? 'carob' : phase % 5 === 2 ? 'fan' : 'date'
        const d = w + 4.25 + rand() * 0.4
        if (!plant(x - d * nx, z - d * nz, kind)) plant(x - (d + 3) * nx, z - (d + 3) * nz, kind)
      }
      const kind = med ? (phase % 3 ? 'carob' : 'fan') : phase % 7 < 4 ? 'date' : 'fan'
      for (const offset of [3.44, 5.92, 8.46]) {
        const d = w + offset + rand() * 0.48
        if (plant(x + nx * d, z + nz * d, kind, med ? 0.96 : 1.05)) break
      }
    })
    if (med)
      row(road.p, 6, 1.8, (x, z, nx, nz, i) => {
        const d = w + 2.96
        if (i % 24 < 14) plant(x - d * nx, z - d * nz, i % 10 === 0 ? 'oleander' : 'hedge', 0.89)
      })
  }

  // The garden strip is landward of the mapped Paseo Marítimo, never a
  // continuous line following the beach or the golf frontage to the west.
  for (const path of data.paths) {
    if (path[0] !== 2 || path[1] < -150 || streets.shore(path[1]) - path[2] > 110) continue
    const rand = random(13689)
    row(path.slice(1), 3.9, 8.05, (x, z, nx, nz, i) => {
      if (x < -135 || streets.shore(x) - z > 112 || Math.abs(nz) < 0.36) return
      const sign = nz < 0 ? 1 : -1
      function strip(offset: number, kind: Species, scale: number, shift = 0) {
        plant(x + sign * nx * offset - nz * shift, z + sign * nz * offset + nx * shift, kind, scale)
      }
      strip(6.25 + rand() * 0.75, i % 9 < 6 ? 'date' : 'fan', 0.93 + rand() * 0.14)
      if (i % 6 !== 3)
        strip(14.4 + rand() * 3.7, i % 8 === 1 ? 'gum' : i % 4 ? 'fan' : 'date', 0.94 + rand() * 0.24, 3.4)
      if (i % 4 < 3) strip(9.6 + rand() * 1.65, i % 6 ? 'oleander' : 'bougainvillea', 1, 2.9)
    })
  }

  measuredGardens(sites, plants, solids)

  // Mature villa streets, avenues and short runs of clipped planting.
  // Leave deliberate openings for driveways rather than walling in a block.
  for (const road of data.roads) {
    if (road.curve || road.rank === 0 || bridges.has(road.id) || /Mar Mediterráneo|Carlos Cano/.test(road.name))
      continue
    const rand = random(Math.imul(road.id, 7927))
    const villa = baja(road.p[0], road.p[1])
    const main = road.rank >= 2 || /Avenida|Lyon|Braille|Mimosas/.test(road.name)
    const express = road.rank === 3
    const first = villa || main ? 4.75 : 7.26
    const step = villa ? 9.76 : express ? 23 : main ? 12.5 : 18.8
    const w = road.width * 0.5
    const local = rand()
    row(road.p, first, step, (x, z, nx, nz, i) => {
      const historic = x > -730 && x < 420 && z + x * 0.59 < -320
      if (historic && !main && rand() < 0.72) return
      if (streets.shore(x) - z < 78 && x < -150) return
      for (const side of [1, -1]) {
        if (side === -1 && road.one && (express || !main)) continue
        if (rand() < (villa ? 0.14 : main ? 0.1 : 0.38)) continue
        const k = villa
          ? grove(rand())
          : express
            ? 'pine'
            : historic || road.name.includes('Naranjos')
              ? 'orange'
              : main
                ? i % 5 === 0
                  ? 'carob'
                  : local < 0.42
                    ? 'fan'
                    : 'date'
                : local < 0.6
                  ? 'orange'
                  : 'carob'
        const d = side * (w + (villa ? 4.36 + rand() * 1.38 : express ? 6.75 : 3.14 + rand() * 0.56))
        const shift = side === -1 ? step * 0.36 : 0
        plant(x + nx * d - nz * shift, z + nz * d + nx * shift, k, villa ? 1.05 + rand() * 0.12 : 0.96)
      }
    })
    if (!express && (villa || main || /Adelfas/.test(road.name))) {
      const phase = Math.floor(rand() * 24)
      row(road.p, 3.45, 1.65, (x, z, nx, nz, i) => {
        if (x > -730 && z + x * 0.6 < -340) return
        for (const side of [1, -1]) {
          if (side < 0 && road.one) continue
          const n = (i + phase + side * 7 + 26) % 22
          if (n > (villa ? 13 : 7)) continue
          const d = side * (w + (villa ? 4.56 : 3.45))
          const kind = n === 0 ? 'bougainvillea' : n >= 10 || n === 7 ? 'oleander' : 'hedge'
          plant(x + nx * d, z + nz * d, kind, 0.95)
        }
      })
    }
  }

  // Golf-side pine groups, eucalyptus stands and shaded villa gardens.
  // Test the stronger canopy detections first so smaller neighbours only
  // occupy the gaps. Recheck the current town geometry for every candidate.
  const coverRandom = random(1974)
  for (const dense of [true, false]) {
    for (const [j, line] of cover.rows.entries()) {
      for (let i = 0; i < line.length; i++) {
        const code = line.charCodeAt(i)
        if (code === 46 || code < 97 !== dense) continue
        const cell = (code - 1) & 15
        const x = cover.west + (i + ((cell & 3) + 0.5) / 4) * cover.step
        const z = cover.north + (j + ((cell >> 2) + 0.5) / 4) * cover.step
        if (!dense && coverRandom() < 0.24) continue
        const f = coverRandom()
        const kind = dense
          ? grove(f * 0.86)
          : f < 0.23
            ? 'oleander'
            : f < 0.37
              ? 'orange'
              : f < 0.51
                ? 'date'
                : grove(f)
        plant(x, z, kind, dense ? 0.99 + coverRandom() * 0.32 : 0.77 + coverRandom() * 0.21)
      }
    }
  }

  // Parks and the planted islands between carriageways. A fixed seed keeps
  // the sparse openings and groups stable across graphics settings.
  const rand = random(9144)
  for (const p of data.green) {
    const { west, east, north, south } = bounds(p)
    const step = 7.7
    for (let x = west; x < east; x += step) {
      for (let z = north; z < south; z += step) {
        const px = x + rand() * step,
          pz = z + rand() * step
        if (!inside(px, pz, p) || rand() < 0.22) continue
        const t = rand()
        const kind =
          t < 0.18
            ? 'oleander'
            : t < 0.28
              ? 'bougainvillea'
              : t < 0.42
                ? 'fan'
                : t < 0.58
                  ? 'date'
                  : t < 0.8
                    ? 'carob'
                    : 'pine'
        plant(px, pz, kind, 0.83 + rand() * 0.3)
      }
    }
  }
  // Pair low planting with selected garden walls, set back from entrances.
  function wallBed(b: number[]) {
    if (b[1] === 3 || b[1] === 2 || rand() > (baja(b[2], b[3]) ? 0.89 : 0.54)) return
    const side = Math.floor(rand() * (b.length / 2 - 1)) * 2 + 2
    const next = side + 2 < b.length ? side + 2 : 2
    const dx = b[next] - b[side],
      dz = b[next + 1] - b[side + 1]
    const len = Math.hypot(dx, dz)
    if (len < 4.5) return
    const x = (b[next] + b[side]) / 2,
      z = (b[next + 1] + b[side + 1]) / 2
    const sign = streets.inBuilding(x - dz / len, z + dx / len) ? -1 : 1
    const nx = (-dz * sign) / len,
      nz = (dx * sign) / len
    const kind = rand() < 0.49 ? 'bougainvillea' : 'oleander'
    for (const shift of [-1.64, 0, 1.64]) {
      plant(x + 2.27 * nx + shift * nz, z + 2.27 * nz - shift * nx, kind, 0.86 + rand() * 0.28)
    }
    plant(x + nx * 6.78, z + nz * 6.78, rand() < 0.38 ? 'orange' : grove(rand()), 0.94)
  }
  // scripts/map/baja.py fills 299's slot with the last villa. Keep that
  // villa last here too, and leave the cleared lot and 248's new rear
  // wall to their fitted planting. Preserve both streams for later sites.
  function retiredBed(accepted: number, tree: 'orange' | 'grove') {
    // Wall eligibility, side, species, three scales and a tree choice
    // (one more draw for grove). Every attempt sampled a width, only
    // accepted plants also sampled height, yaw and tone.
    for (let i = 0; i < (tree === 'orange' ? 7 : 8); i++) rand()
    for (let i = 0; i < 4 + 3 * accepted; i++) vary()
  }
  let tail: number[] | undefined
  for (const b of streets.buildingSlots) {
    if (b[2] === -1447.45 && b[3] === 952.85) {
      tail = b
      retiredBed(4, 'orange')
    } else if (tail && b[2] === -1504.8 && b[3] === 1922.35) retiredBed(2, 'grove')
    else if (companionWing(b[2], b[3])) {
      // The return wings share their main villa's garden. The old Calle 4
      // wall had two flowers. On the coast all three previous sides were
      // shorter than a bed, so only eligibility and side were sampled.
      if (b[2] === -1254.6 && b[3] === 831.9) retiredBed(2, 'grove')
      else {
        rand()
        rand()
      }
    } else if (isRecent(b)) {
      // The corner villa replaces an old wall shorter than a planting bed.
      // Only that slot used a random pair. The other sites are appended.
      if (b[2] === -1625.08 && b[3] === 1065.96) {
        rand()
        rand()
      }
    } else wallBed(b)
  }
  if (tail) wallBed(tail)
  // Wooded outskirts and vacant parcels. Keep the old town, beach, and
  // surveyed villa district open wherever the source had no tree cover.
  // Start both woodland streams at their original states. A new bed or
  // a blocked tree in town must not move every pine along the horizon.
  const woodland = random(1188042672)
  vary = random(3156221328)
  const pitch = 16.5
  for (let x = limits.west; x < limits.east; x += pitch) {
    const end = Math.min(limits.south, streets.shore(x) - 82)
    for (let z = limits.north; z < end; z += pitch) {
      if ((x > -765 && z + x * 0.6 < -256) || baja(x, z)) continue
      const patch = Math.sin(x * 0.043) * Math.cos(z * 0.036) + Math.sin((x - z) * 0.019)
      if (woodland() > 0.38 + patch * 0.24) continue
      const px = x + woodland() * pitch,
        pz = z + woodland() * pitch
      const kind = grove(woodland()),
        scale = 0.8 + woodland() * 0.48
      if (pz <= streets.shore(px) - 85) plant(px, pz, kind, scale)
    }
  }
  // Plaza de la Iglesia. The small trees frame the bandstand and the shade
  // structures, leaving the central water jets and church approach open.
  for (const [x, z] of squareTrees) plant(x, z, 'orange', 0.94, true)
  gardens(streets, sites, plants, plant)
  // Replace plants and their trunk collisions together after scattering.
  // This keeps the same spacing and seeds on adjoining lots.
  for (const entries of [plants, solids]) {
    for (let i = entries.length - 1; i >= 0; --i) {
      const { x, z } = entries[i]
      // The second pine sits in the narrow island on the street side
      // of the bending driveway. Keep the same crown and collision disc.
      if (Math.abs(x + 1387.565) < 0.01 && Math.abs(z - 1020.928) < 0.01) {
        entries[i].x = -1386.095
        entries[i].z = 1020.548
        continue
      }
      if (
        sites.onTerrace(x, z) ||
        onRecentSite(x, z, 0.4) ||
        gardenPlot(x, z) ||
        laneClearance(x, z) ||
        inClearing(x, z) ||
        replaced(x, z)
      )
        entries.splice(i, 1)
    }
  }
  // Lot 389, west to east. The July PNOA shows a lighter, broader western
  // crown and two smaller trees flanking the channel. Vary the height of
  // the citrus and turn the carobs' low forks away from the stone walks.
  const channel = [
    ['carob', -1458.4, 964.2, 0.56, 0.75, 2.61, 0.86],
    ['orange', ...canalPoint(-2.94, -4.63), 0.66, 0.55, 5.71, 0.08],
    ['orange', ...canalPoint(2.62, -4.59), 0.68, 0.71, 3.2, 0.58],
    ['carob', ...canalPoint(6.22, -6.23), 0.48, 0.63, 0.95, 0.23],
  ] as const
  const drivePalms = [
    ['date', ...patioPoint(...dates[0]), 0.624, 0.82, 1.04, 0.64],
    ['date', ...patioPoint(...dates[1]), 0.682, 0.91, 5.7, 0.38],
    ['fan', ...patioPoint(-1.87, 29.94), 0.892, 0.79, 3.24, 0.45],
  ] as const
  // The raised planter in the eastern Calle 16 forecourt.
  const bancal = [
    ['oleander', -1378.28, 955.94, 0.94, 0.85, 1.9, 0.27],
    ['hedge', -1377.47, 954.86, 1, 1.14, 0.36, 0.19],
    ['oleander', -1376.55, 954, 0.88, 0.77, 3.5, 0.46],
  ] as const
  for (const [kind, x, z, width, height, yaw, tone] of [
    ...fitted,
    ...parterreGardens,
    ...poolsideGardens,
    ...pistaGardens,
    ...bancalGardens,
    ...levanteGardens,
    ...casetaGardens,
    ...drivePalms,
    ...channel,
    ...bancal,
  ]) {
    plants.push({ kind, x, z, width, height, yaw, tone })
    if (trunks[kind]) solids.push({ x, z, r: trunks[kind] * width })
  }
  const direction = random(431296)
  for (const [kind, x, z, width, height] of [...clearingTrees, ...cornerTrees]) {
    plants.push({ kind, x, z, width, height, yaw: direction() * TAU, tone: 0.14 + 0.69 * direction() })
    if (trunks[kind]) solids.push({ x, z, r: trunks[kind] * width })
  }
  garden(streets, plants, solids)
  for (const [v, height, yaw] of [
    [2.5, 0.87, 1.2],
    [14.6, 0.78, 4.95],
    [25.35, 0.73, 3.1],
  ]) {
    const { x, z } = world(5.1, v)
    plants.push({ kind: 'fan', x, z, height, width: 0.76, yaw, tone: 0.39 })
    solids.push({ x, z, r: 0.22 })
  }
  return { plants, solids }
}
