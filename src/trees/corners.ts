import type { Species } from './crowns.ts'

// DGC parcels 231 and 309. Crown centres and bed lengths adapted from
// IGN PNOA MA, July 2025 (scne.es, CC BY 4.0). Species, heights and the
// depth of the screening behind the coping are estimates.
export const cornerTrees: [Species, number, number, number, number][] = [
  // Calle 4. The tallest trees are on the west boundary, with two
  // smaller fruit trees in the pocket east of the pool.
  ['carob', -1636.83, 1074.96, 0.87, 1.09],
  ['orange', -1636.53, 1080.03, 0.98, 0.92],
  ['carob', -1636.2, 1085.45, 0.72, 0.89],
  ['orange', -1614.4, 1083.52, 0.82, 0.72],
  ['orange', -1611.05, 1079.3, 0.86, 0.75],

  // The pink and pale flowering screen turns behind the transformer.
  // Leave the drive and the smaller gate on Calle 8 completely clear.
  ['bougainvillea', -1616.49, 1056.72, 0.59, 1.39],
  ['oleander', -1617.67, 1057.75, 0.88, 1.97],
  ['bougainvillea', -1619.34, 1058.83, 1.01, 1.49],
  ['oleander', -1621.14, 1060.45, 1.03, 1.47],
  ['hedge', -1622.19, 1060.88, 0.87, 2.45],
  ['oleander', -1623.79, 1062.47, 1, 1.6],
  ['bougainvillea', -1625.12, 1062.95, 0.93, 1.05],
  ['hedge', -1626.43, 1064.27, 0.79, 1.86],
  ['oleander', -1627.82, 1064.97, 0.87, 1.36],
  ['hedge', -1630.43, 1066.81, 0.93, 2.18],
  ['oleander', -1631.99, 1068.43, 1.07, 1.51],
  ['bougainvillea', -1633.69, 1069.67, 1.09, 1.35],
  ['oleander', -1635.39, 1070.47, 0.93, 1.77],
  ['hedge', -1636.78, 1071.79, 1.01, 2.57],
  ['oleander', -1638.45, 1073.43, 0.96, 1.5],

  // Under the west crowns, ending before the pool terrace.
  ['hedge', -1638.23, 1075.75, 0.89, 2.33],
  ['oleander', -1637.49, 1077.63, 1.05, 1.64],
  ['hedge', -1637.58, 1081.71, 0.79, 2.21],
  ['hedge', -1637.46, 1083.62, 0.82, 2.45],
  ['oleander', -1636.83, 1087.62, 0.96, 1.19],
  ['hedge', -1635.26, 1089.04, 1.15, 1.76],

  // Restart beyond the pedestrian gate and turn along the south wall.
  ['oleander', -1610.18, 1070.46, 0.87, 1.55],
  ['bougainvillea', -1610.49, 1072.62, 0.95, 1.09],
  ['hedge', -1609.84, 1074.37, 0.79, 1.72],
  ['oleander', -1610.48, 1076.08, 1.08, 1.81],
  ['hedge', -1609.82, 1078.13, 0.75, 1.38],
  ['oleander', -1609.94, 1080.9, 0.96, 1.49],
  ['hedge', -1610.34, 1082.67, 0.73, 1.24],
  ['oleander', -1611.88, 1083.28, 0.83, 1.05],
  ['hedge', -1616.4, 1084.54, 0.92, 1.26],
  ['oleander', -1618.05, 1084.76, 0.82, 1.07],

  // Calle 9. The entrance curves around a pair of high branching
  // carobs. Keep the lower growth off the gravel and the pavement.
  ['carob', -1423.89, 1692.55, 0.85, 1.46],
  ['carob', -1424.72, 1697.6, 0.77, 1.49],
  ['carob', -1426.85, 1704.55, 0.84, 1.43],

  // Set the two palm stems inside the dividers, clear of parked cars.
  ['date', -1429.84, 1708.03, 0.63, 0.88],
  ['date', -1445.53, 1693.58, 0.74, 0.92],

  // Low screen along the roundabout, deepening on the bend.
  ['hedge', -1421.88, 1687.38, 0.54, 1.19],
  ['hedge', -1422.18, 1688.59, 0.71, 1.59],
  ['oleander', -1422.1, 1690.41, 0.78, 0.91],
  ['hedge', -1422.38, 1692.25, 0.85, 2.13],
  ['hedge', -1422.53, 1694.64, 0.94, 1.71],
  ['oleander', -1422.97, 1696.77, 0.99, 1.11],
  ['hedge', -1423.68, 1698.9, 0.91, 1.91],
  ['hedge', -1424.82, 1700.61, 1.04, 1.44],
  ['oleander', -1424.6, 1702.47, 0.94, 1.21],
  ['hedge', -1425.24, 1704.18, 0.78, 1.82],
  ['hedge', -1427.88, 1706.34, 0.84, 1.73],
  ['oleander', -1428.87, 1707.36, 0.61, 1.02],

  // The shelter return backs onto taller trees and a deep hedge.
  ['carob', -1477.05, 1715.54, 1.02, 1.53],
  ['pine', -1470.85, 1724.52, 0.84, 1.03],
  ['orange', -1465.72, 1731.26, 0.72, 0.94],
  ['hedge', -1463.98, 1733.84, 1.06, 2.14],
  ['oleander', -1465.02, 1732.63, 0.92, 1.04],
  ['hedge', -1467.11, 1729.7, 1.18, 2.65],
  ['hedge', -1468.61, 1728.02, 1.26, 2.04],
  ['hedge', -1469.86, 1726.12, 1.07, 2.58],
  ['oleander', -1472.08, 1722.88, 1.14, 1.39],
  ['hedge', -1473.41, 1720.98, 1.43, 2.95],
  ['hedge', -1475.25, 1719.15, 1.29, 2.65],
  ['hedge', -1476.78, 1717.53, 1.24, 3.05],

  // Fairway edge. The gravel approaches the wall as the parking
  // bays end. The last short groups fit the narrower strip.
  ['hedge', -1475.04, 1713.34, 1.21, 2.37],
  ['hedge', -1472.63, 1711.47, 1.15, 2.71],
  ['oleander', -1470.34, 1709.87, 0.9, 1.39],
  ['hedge', -1468.54, 1708.65, 0.98, 2.72],
  ['hedge', -1466.7, 1707.39, 0.94, 2.14],
  ['hedge', -1465.09, 1706.23, 0.9, 2.62],
  ['hedge', -1463.42, 1705.17, 0.82, 2.83],
  ['hedge', -1461.77, 1704.05, 0.78, 2.63],
  ['oleander', -1460.14, 1703, 0.77, 1.3],
  ['hedge', -1458.7, 1702.06, 0.69, 2.53],
  ['hedge', -1457.33, 1701.15, 0.65, 2.37],
  ['hedge', -1455.86, 1700.15, 0.59, 1.85],
  ['hedge', -1454.77, 1699.52, 0.59, 1.73],
  ['hedge', -1453.71, 1698.84, 0.55, 1.84],
  ['oleander', -1452.55, 1698.1, 0.52, 0.86],
  ['hedge', -1451.5, 1697.4, 0.56, 1.56],
  ['hedge', -1449.17, 1695.92, 0.49, 1.5],
  ['oleander', -1448.25, 1695.33, 0.51, 1.11],
  ['hedge', -1447.19, 1694.66, 0.53, 1.61],
  ['hedge', -1444.02, 1692.61, 0.5, 1.36],
  ['oleander', -1443.17, 1692.11, 0.48, 0.96],
  ['hedge', -1442.22, 1691.52, 0.49, 1.31],
  ['hedge', -1441.3, 1690.91, 0.44, 1.42],
  ['hedge', -1437.72, 1688.63, 0.42, 1.57],
  ['oleander', -1436.96, 1688.15, 0.38, 0.9],
  ['hedge', -1436.09, 1687.56, 0.39, 1.36],
  ['hedge', -1435.31, 1687.06, 0.37, 1.15],
]
