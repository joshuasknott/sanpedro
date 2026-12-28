// Crown centres and garden edges from IGN PNOA MA, July 2025 (CC BY 4.0,
// scne.es). Species and stature are estimates. The shared fit pass checks
// the actual building, pool, wall and drive clearances before planting.
export const courtyardGardens = [
  // Calle 4A. Narrow clipped evergreens in the triangular recess, with
  // the palm on the pool side and a rounded crown behind the south wing.
  ['hedge', -1241.62, 801.55, 0.41, 5.36, 1.98, 0.22],
  ['hedge', -1240.92, 802.58, 0.32, 4.36, 4.76, 0.35],
  ['date', -1260.28, 830.36, 0.7, 0.76, 4.63, 0.32],
  // Turn the narrow side of the crown towards the shared garden wall.
  ['carob', -1244.29, 842.54, 1.01, 1.09, 0.88, 0.29],

  // The former Calle 7C scatter pair fell on Seto's cleared basin apron.
  // Keep their sizes on the surviving strip just inside the diagonal wall.
  ['oleander', -1253.88, 851.18, 1.330847, 1.81, 0.388, 0.775],
  ['hedge', -1252.18, 848.96, 0.918726, 0.75, 4.47, 0.765],

  // Calle 5. A fan palm and pale eucalyptus flank the northern arch.
  // The other palm stands on the lawn outside the carriage loop.
  ['fan', -855.62, 1379.58, 0.76, 0.7, 0.27, 0.31],
  ['gum', -843.55, 1375.58, 0.93, 1.04, 2.2, 0.24],
  ['hedge', -858.72, 1374.21, 0.79, 3.18, 4.1, 0.22],
  ['oleander', -859.31, 1372.52, 0.82, 1.59, 1.7, 0.42],
  ['hedge', -857.76, 1375.98, 0.8, 2.65, 0.95, 0.38],
  ['carob', -858.76, 1385.02, 0.89, 0.97, 4.35, 0.33],
  ['date', -863.12, 1424.7, 0.82, 0.88, 1.59, 0.24],
  ['hedge', -864.1, 1448.54, 1.05, 1.2, 1.54, 0.33],
  ['gum', -831.25, 1414.95, 1.02, 1.12, 2.61, 0.28],
  ['carob', -832.65, 1423.42, 1.04, 1.08, 0.83, 0.38],
  ['carob', -826.03, 1422.81, 0.83, 1.14, 1.34, 0.34],
  ['hedge', -823.42, 1428.0, 0.88, 2.69, 3.68, 0.35],
  ['hedge', -815.7, 1452.99, 0.8, 1.82, 1.13, 0.31],
  ['oleander', -815.49, 1454.49, 0.92, 1.53, 3.95, 0.41],
  ['hedge', -815.09, 1456.19, 0.88, 2.56, 5.24, 0.26],
  ['carob', -810.65, 1478.95, 0.76, 1.11, 3.4, 0.31],

  // Calle 7. Three dates follow the street wall, with a break at the
  // pedestrian door. Leave the four low parterre beds inside the house open.
  ['date', -875.5, 1151.5, 0.78, 0.81, 5.04, 0.35],
  ['date', -870.99, 1158.33, 0.84, 0.92, 2.47, 0.43],
  ['date', -864.47, 1167.29, 0.7, 0.78, 1.58, 0.32],
  ['hedge', -872.98, 1153.05, 0.9, 2.68, 2.13, 0.26],
  ['oleander', -871.88, 1154.36, 0.8, 1.63, 1.6, 0.41],
  ['hedge', -868.6, 1159.3, 0.9, 3.45, 4.52, 0.31],
  ['hedge', -867.72, 1160.37, 0.76, 2.9, 2.18, 0.38],
  ['oleander', -863.27, 1166.45, 0.62, 1.64, 3.41, 0.4],
  ['hedge', -862.45, 1168.46, 0.75, 2.38, 3.72, 0.23],

  // Calle 8. Short fan at the garden door, taller palms towards the bend.
  // The paved court on the east side is open to the house.
  ['fan', -1131.41, 1384.76, 0.72, 0.35, 1.77, 0.49],
  ['carob', -1135.41, 1389.42, 0.83, 1.09, 1.12, 0.25],
  ['carob', -1123.94, 1379.13, 0.79, 0.93, 1.63, 0.36],
  ['hedge', -1133.1, 1385.49, 0.82, 3.17, 3.19, 0.32],
  ['oleander', -1125.66, 1378.12, 0.71, 1.73, 2.08, 0.41],
  ['fan', -1148.87, 1401.74, 0.77, 0.53, 2.63, 0.34],
  ['carob', -1152.61, 1405.84, 0.67, 1.05, 1.23, 0.28],
  ['hedge', -1155.53, 1407.76, 0.76, 2.36, 2.73, 0.32],
  ['oleander', -1154.31, 1407.02, 0.72, 1.91, 5.21, 0.49],
  ['hedge', -1151.54, 1404.13, 0.86, 3.29, 1.15, 0.46],
  ['hedge', -1150.34, 1402.29, 0.81, 2.67, 4.39, 0.3],
  ['hedge', -1120.53, 1434.73, 1.04, 2.37, 1.17, 0.29],
  ['orange', -1120.26, 1436.81, 0.94, 0.88, 0.71, 0.26],
] as const

// Replace the coarse canopy and wall scatter in the surveyed beds only.
// This runs on plants and their trunk discs together, after seeded placement.
export function inCourtyardBed(x: number, z: number) {
  if (x < -1265 || x > -808 || z < 795 || z > 1481) return false
  if (z < 845)
    return (
      (x > -1254 && x < -1240 && z < 804) ||
      (x < -1257 && z > 827 && z < 832) ||
      (x > -1247 && x < -1242 && z > 840 && z < 845)
    )
  if (z < 1200)
    return (x > -877 && x < -861 && z > 1149 && z < 1170) || (x > -890 && x < -877 && z > 1169 && z < 1182)
  if (z < 1364) return false
  if (x < -1100)
    return (
      (x > -1138 && x < -1122 && z > 1378 && z < 1386) ||
      (x > -1138 && x < -1135 && z > 1387 && z < 1391) ||
      (x > -1157 && x < -1147 && z > 1399 && z < 1412) ||
      (x > -1126 && x < -1114 && z > 1420 && z < 1437)
    )
  // Keep both the north approach and the turn into the side drive clear.
  return (
    (x > -862 && x < -840 && z < 1382) ||
    (x > -861 && x < -846 && z < 1394) ||
    (x > -866 && x < -859 && z > 1422 && z < 1451) ||
    (x > -833 && x < -824 && z > 1413 && z < 1424) ||
    (x > -837 && x < -821 && z > 1427 && z < 1432) ||
    (x > -818 && x < -813 && z > 1450 && z < 1458) ||
    (x > -813 && x < -809 && z > 1476)
  )
}
