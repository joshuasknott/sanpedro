// Calle 4C, lot 221. IGN PNOA MA, July 2025 (CC BY 4.0 scne.es).
// Fitted to the 20 cm aerial and DGC villa outline. Heights, species and
// individual centres within touching crowns are interpretations.
export const levanteGardens = [
  // The north screen follows the wall, with a lighter flowering clump
  // projecting towards the lawn under the existing pine.
  ['carob', -1643.8, 1184.67, 1.16, 1.18, 1.16, 0.23],
  ['orange', -1637.2, 1181.95, 0.99, 1.04, 4.36, 0.34],
  ['hedge', -1655.21, 1187.04, 0.96, 2.4, 0.88, 0.16],
  ['hedge', -1653.5, 1186.5, 1.01, 2.56, 2.52, 0.25],
  ['hedge', -1651.73, 1185.98, 1.09, 2.64, 4.52, 0.36],
  ['oleander', -1649.54, 1186.65, 1.05, 1.36, 1.14, 0.24],
  ['oleander', -1647.71, 1186.17, 0.97, 1.25, 3.13, 0.38],
  ['hedge', -1647.89, 1184.72, 0.84, 2.37, 1.84, 0.2],
  ['hedge', -1646.59, 1183.83, 1.01, 2.48, 5.08, 0.41],
  ['hedge', -1645.21, 1183.3, 0.83, 1.89, 3.15, 0.37],
  ['hedge', -1643.91, 1182.73, 0.95, 2.33, 4.6, 0.21],
  ['hedge', -1642, 1181.98, 1.04, 2.42, 3.03, 0.26],
  ['hedge', -1640.19, 1181.55, 1.02, 2.54, 0.99, 0.23],
  ['hedge', -1638.53, 1180.87, 0.98, 2.32, 5.11, 0.32],
  ['hedge', -1635.78, 1179.62, 0.91, 2.47, 2.3, 0.23],
  ['hedge', -1634.02, 1179.32, 1.04, 2.56, 3.63, 0.21],
  ['hedge', -1630.97, 1178.88, 0.89, 2.18, 1.61, 0.32],

  // The west hedge already exists. Just two bulges in its narrow strip,
  // leaving the grass opposite the pool uninterrupted.
  ['orange', -1653.45, 1196.68, 0.85, 1.04, 1.95, 0.21],
  ['oleander', -1652.54, 1200.53, 0.87, 1.16, 1.08, 0.26],
  ['hedge', -1650.03, 1211.3, 0.88, 1.47, 3.23, 0.36],
  ['oleander', -1649.64, 1213.07, 0.92, 1.04, 2.41, 0.26],
  ['orange', -1647.89, 1217.42, 1.12, 1.04, 4.13, 0.19],

  // Radial crowns behind the existing poolside date. Low foliage follows
  // the diagonal southern boundary, clear of the walk off the steps.
  ['date', -1639.43, 1220.41, 1.07, 1.12, 1.3, 0.27],
  ['date', -1630.8, 1216.65, 0.89, 0.91, 4.52, 0.22],
  ['fan', -1622.08, 1215.08, 0.89, 0.92, 2.07, 0.4],
  ['carob', -1626.67, 1215.31, 0.86, 0.89, 5.31, 0.24],
  ['hedge', -1641.5, 1220.48, 0.96, 1.75, 4.26, 0.17],
  ['oleander', -1637.88, 1219.88, 1.07, 1.23, 3.58, 0.32],
  ['hedge', -1636.39, 1218.73, 1.07, 1.86, 2.23, 0.25],
  ['hedge', -1634.54, 1218.04, 0.92, 2.08, 3.71, 0.17],
  ['hedge', -1632.87, 1217.31, 0.99, 1.83, 2.38, 0.31],
  ['hedge', -1631.12, 1214.14, 0.91, 1.52, 4.04, 0.27],
  ['hedge', -1628.52, 1216.16, 0.98, 1.69, 2.13, 0.18],

  // At the front, the small palm is against the north wing, west of the
  // pale parking area. Keep the gap between the two aprons clear.
  ['fan', -1608.25, 1179.1, 0.71, 0.79, 1.14, 0.28],
  ['hedge', -1607.14, 1176.65, 0.73, 1.53, 0.75, 0.26],
  ['oleander', -1601.48, 1196.86, 0.65, 0.82, 2.13, 0.27],
] as const

// Remove only the generated specimens being moved or reclassified, after
// their spacing reservations. Keep the southwest flowers nearest the wall.
const displaced = [
  [-1652.598, 1198.498],
  [-1649.717, 1207.846],
  [-1648.408, 1217.565],
  [-1602.006, 1179.728],
  [-1602.835, 1175.518],
  [-1599.754, 1190.045],
  [-1638.8, 1221],
  [-1630, 1217],
  [-1642.932, 1219.479],
  [-1644.027, 1216.928],
  [-1644.305, 1214.814],
] as const

export function inLevanteBed(x: number, z: number) {
  if (x < -1654 || x > -1599 || z < 1175 || z > 1222) return false
  return displaced.some(([u, v]) => (x - u) ** 2 + (z - v) ** 2 < 0.1 ** 2)
}
