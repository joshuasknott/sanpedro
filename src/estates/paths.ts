import { galleryBed, onGallery, turning } from './galerias-site.ts'
import { canalPath, canalRim } from './canal-site.ts'
import { bancalRings, bancalBed } from './bancal.ts'
import { alamedaRings } from './alameda.ts'
import { azulejosRoad, azulejosPath } from './azulejos.ts'
import { patioLawns, patioRings } from './patios.ts'
import { porcelanaRings } from './porcelana.ts'
import { solariumRing } from './solarium.ts'
import { pavilionPaving } from './pavilion-site.ts'
import { nearPolygon } from '../trees/siting.ts'
import { inside } from '../math.ts'
import { parterreCourts } from '../trees/parterre.ts'

// IGN PNOA MA, July 2025, CC BY 4.0 scne.es. Follow the broad pale
// forecourt and stepped garden beds at Calle 14. The tightest turns
// below the crowns and the individual paving finishes are inferred.
export const roundel = { x: -1387.18, z: 1158.98, radius: 2.62 }

// Start and finish on the two jambs of the recessed vehicle gate.
// The narrow return connects the second opening to the forecourt.
export const forecourt = [
  -1386.149, 1142.633, -1386.25, 1146.71, -1385.76, 1149.54, -1383.91, 1152.73, -1381.98, 1155.18, -1380.95, 1157.2,
  -1380.72, 1159.24, -1381.19, 1161.43, -1382.52, 1163.51, -1384.86, 1165.03, -1387.43, 1165.53, -1389.7, 1165.06,
  -1391.6, 1163.95, -1392.84, 1162.45, -1393.68, 1160.46, -1399.07, 1161.42, -1400.46, 1161.29, -1399.5, 1154.96,
  -1395.87, 1155.366, -1393.1, 1155.68, -1391.84, 1153.98, -1391.33, 1150.25, -1391.75, 1146.78, -1393.14, 1142.91,
  -1396.07, 1138.4, -1399.41, 1135.37, -1403.13, 1133.37, -1407.29, 1132.75, -1410.564, 1130.768, -1411.73,
  1130.313, -1414.3, 1129.42, -1415.72, 1129.286, -1416.927, 1129.189, -1420.44, 1129.85, -1426.91, 1130.13,
  -1430.48, 1131.59, -1435.69, 1135.81, -1438.88, 1139.62, -1445.81, 1138.86, -1444.86, 1136.44, -1438.23, 1131.35,
  -1430.23, 1125.94, -1426.9, 1124.64, -1418.79, 1124.95, -1408.42, 1125.35, -1406.54, 1122.26, -1404.21, 1119.86,
  -1401.64, 1118.95, -1398.77, 1118.71, -1392.67, 1129.57, -1390.76, 1131.63, -1390.15603, 1131.28129, -1390,
  1131.55, -1387.79279, 1135.31787, -1388.42, 1135.68, -1389.066, 1137.599,
]

// The side walk along the water reaches the sill of the entrance.
// Its inner edge disappears just beneath the lip of the rill.
const sill = [
  -1445.96, 1146.38, -1437.87, 1147.24, -1435.3, 1148.53, -1419.317, 1150.234, -1416.927, 1129.189, -1415.72,
  1129.286, -1417.51, 1149.62, -1414.43, 1149.98, -1411.73, 1130.313, -1410.564, 1130.768, -1412.832, 1150.729,
  -1398.91, 1152.12, -1396.98, 1152.36, -1395.81, 1153.67, -1395.87, 1155.366, -1399.5, 1154.96, -1399.38, 1153.82,
  -1412.86, 1152.58, -1424.98, 1151.36, -1432.53, 1150.63, -1432.78, 1152.52, -1439.05, 1151.88, -1438.68, 1149.37,
  -1446.26, 1148.58,
]

// A continuous limestone walk loops around both basins at Calle 7C.
// Include the broader north landing and the crescent on the east side.
export const poolWalk = [
  -1297.23, 802.1, -1296.93, 799.8, -1295.5, 797.33, -1295.02, 795.01, -1293.55, 792.86, -1291.43, 791.97, -1289.01,
  792.09, -1287.08, 793.52, -1285.91, 795.4, -1283.82, 796.74, -1282.3, 799.01, -1281.74, 801.65, -1280.33, 803.36,
  -1280, 804.71, -1280.63, 806.7, -1281.94, 808.52, -1282.33, 809.57, -1282.205, 810.068, -1282.053, 810.929,
  -1282.053, 811.805, -1282.205, 812.666, -1282.504, 813.489, -1282.942, 814.246, -1283.504, 814.917, -1284.175,
  815.479, -1284.932, 815.917, -1285.755, 816.216, -1286.616, 816.368, -1287.492, 816.368, -1288.353, 816.216,
  -1289.176, 815.917, -1289.933, 815.479, -1290.604, 814.917, -1291.166, 814.246, -1291.604, 813.489, -1291.903,
  812.666, -1292.055, 811.805, -1292.055, 810.929, -1291.903, 810.068, -1292.22, 809.44, -1292.35, 809.26, -1294.41,
  808.17, -1296.04, 806.31, -1296.93, 804.39,
]
export const stoneTerraces = [forecourt, sill, poolWalk, ...pavilionPaving]
export const terraces = [...stoneTerraces, ...parterreCourts]

// Furniture courts and drives already have their own geometry. Mask
// rough cover without clipping and drawing a second set of paving.
export const tendedGround = [
  ...terraces,
  galleryBed,
  turning,
  canalPath,
  canalRim,
  ...bancalRings,
  bancalBed,
  ...alamedaRings,
  ...azulejosRoad,
  ...azulejosPath,
  ...patioRings,
  solariumRing,
  ...porcelanaRings,
  ...patioLawns,
]

export function onApproach(x: number, z: number, margin = 0) {
  if (x >= -1051 - margin && x <= -997 + margin && z >= 1489 - margin && z <= 1554 + margin)
    return alamedaRings.some((p) => nearPolygon(x, z, p, margin))
  if (x >= -1406 - margin && x <= -1376 + margin && z >= 1000 - margin && z <= 1039 + margin)
    return nearPolygon(x, z, azulejosRoad[0], margin)
  if (x <= -1447 - margin || x >= -1380 + margin || z <= 1118 - margin || z >= 1166 + margin) return false
  return nearPolygon(x, z, forecourt, margin) || nearPolygon(x, z, sill, margin)
}

export function pavedGarden(x: number, z: number) {
  if (x > -1074 && x < -1051 && z > 1235 && z < 1277) return onGallery(x, z)
  if (x > -1467 && x < -1437 && z > 947 && z < 971 && inside(x, z, canalPath)) return true
  if (x > -1390 && x < -1364 && z > 934 && z < 965)
    return bancalRings.some((p) => inside(x, z, p)) && !inside(x, z, bancalBed)
  if (x > -1634 && x < -1618 && z > 1186 && z < 1207) return porcelanaRings.some((p) => inside(x, z, p))
  if (x > -1012 && x < -989 && z > 1028 && z < 1054) return inside(x, z, solariumRing)
  if (x > -658 && x < -594 && z > 1080 && z < 1129) return patioRings.some((p) => inside(x, z, p))
  if (x > -1428 && x < -1414 && z > 1017 && z < 1044) return inside(x, z, azulejosPath[0])
  if (x >= -1298 && x <= -1279 && z > 791 && z < 817) return inside(x, z, poolWalk)
  if (x > -1437 && x < -1416 && z > 1212 && z < 1233) return inside(x, z, pavilionPaving[0])
  return onApproach(x, z)
}
