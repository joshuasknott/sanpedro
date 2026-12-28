import { edges, inside, random } from '../math.ts'
import { nearPolygon } from './siting.ts'
import type { WallPlant } from './wall-plants.ts'

// Las Adelfas de Guadalmina, DGC lot 349. Crown centres and hedge lines
// adapted from IGN PNOA MA, July 2025 (scne.es, CC BY 4.0). Heights and
// species are estimates. Use the shared garden fit and trunk reservations.
export const adelfasGardens = [
  // South garden path and the narrow beds at the stepped balconies.
  ['carob', -1538.1, 897.55, 0.89, 0.91, 3.65, 0.24],
  ['fan', -1533.54, 893.42, 0.78, 0.53, 1.83, 0.43],
  ['fan', -1529.14, 887.63, 0.69, 0.68, 5.38, 0.29],
  ['orange', -1522.1, 891.9, 0.98, 1.09, 2.94, 0.28],
  ['orange', -1514.72, 888.21, 0.9, 0.84, 4.12, 0.29],
  // Above the apron. Keep the trunks on the lawn behind the screen.
  ['pine', -1485.63, 879.56, 0.79, 0.89, 0.94, 0.18],
  ['fan', -1478.77, 876.27, 0.79, 0.73, 1.68, 0.29],
  ['carob', -1472.82, 872.45, 0.76, 0.81, 4.33, 0.27],
  ['carob', -1461.57, 867.23, 0.82, 0.91, 1.89, 0.35],
  ['orange', -1462.88, 871.25, 0.89, 1.12, 2.78, 0.23],
  // Calle 17. The mapped curve cuts inside the photographed verge.
  ['fan', -1455.21, 857.62, 0.67, 0.68, 4.95, 0.33],
  ['carob', -1445.67, 842.67, 0.69, 0.86, 3.13, 0.17],
  ['carob', -1440.56, 831.85, 0.79, 0.74, 5.45, 0.23],
  ['carob', -1435.86, 822.36, 0.6, 0.79, 0.67, 0.21],
  ['carob', -1432.13, 809.89, 0.67, 0.94, 1.51, 0.29],
  // The palm at the east passage and the two islands between parking bays.
  ['fan', -1434.93, 779.46, 0.7, 0.61, 5.93, 0.34],
  ['orange', -1447.35, 752.68, 0.88, 0.94, 3.13, 0.34],
  ['fan', -1480.74, 766.28, 0.6, 0.46, 1.39, 0.43],
  // The paired crowns in the recesses of the west parking court.
  ['carob', -1560.47, 822.26, 0.97, 0.88, 2.4, 0.22],
  ['carob', -1554.73, 813.68, 0.83, 0.78, 1.3, 0.27],
] as const

// Clear just the surveyed perimeter and apron after procedural scattering.
// The inside edge cuts back across the wings to preserve the pool garden.
const perimeter = [
  -1570.97, 913.53, -1489.48, 883.72, -1487.87, 888.1, -1459.96, 877.58, -1436.56, 834.76, -1428.8, 820.19,
  -1426.72, 813.09, -1425.32, 740.61, -1463.81, 756.28, -1496.34, 768.01, -1492, 777, -1439, 758, -1440, 801, -1454,
  835, -1489, 867, -1527, 882, -1536, 886, -1569, 904,
]

export function inAdelfasBed(x: number, z: number) {
  return x >= -1571 && x <= -1425 && z >= 740 && z <= 914 && inside(x, z, perimeter)
}

// Cultivated ground inside the enclosing screens, cut back at the west
// parking court and the service block. As with the villa lawns, paths,
// buildings and pool decks take precedence inside this ground-cover mask.
const lawn = [
  -1569.7, 912.7, -1520.9, 894.9, -1489.5, 883.45, -1461.2, 873.2, -1458.1, 870.9, -1444.6, 846.3, -1432.5, 820.5,
  -1429.87, 813.6, -1428.32, 801.6, -1426.14, 798.4, -1426.14, 775.4, -1426.65, 746.1, -1431.7, 743.9, -1463.8,
  756.88, -1495.35, 768.32, -1491.96, 779.06, -1565.02, 812.86, -1560.38, 830.86, -1561.32, 847.15, -1557.51,
  850.96, -1559.3, 855.92, -1563.42, 862.54, -1564.65, 895.4, -1558.61, 899.9, -1552.14, 900.59, -1544, 893.09,
  -1540.19, 893.67, -1542.71, 897.81, -1554.45, 902.36, -1556.96, 905.23, -1569.7, 910.26,
]

export function inAdelfasLawn(x: number, z: number, margin = 0) {
  if (x < -1570 - margin || x > -1426 + margin || z < 743 - margin || z > 913 + margin) return false
  return margin > 0 ? nearPolygon(x, z, lawn, margin) : inside(x, z, lawn)
}

// [clipped height, full depth, centre line ...] in metres. Keep the
// south hedge straight behind the parked cars instead of following the
// cadastral step into the apron. Leave the east walk and drive open.
const screens = [
  [1.95, 1.8, -1568.92, 911.38, -1536.61, 899.58, -1521.03, 893.86, -1489.79, 882.53],
  [1.81, 1.64, -1489.79, 882.53, -1464.82, 873.45, -1461.62, 872.32, -1458.83, 870.25],
  [
    1.89, 1.58, -1458.83, 870.25, -1445.37, 845.92, -1433.48, 820.05, -1431.14, 814, -1429.92, 807.62, -1429.43,
    802.53,
  ],
  [1.42, 0.77, -1428.23, 798.71, -1427.91, 787.43],
  [1.47, 0.82, -1427.81, 775.53, -1427.23, 761.01],
  // North parking bays along the service road.
  [1.68, 1.38, -1431.89, 744.66, -1463.58, 757.68, -1494.56, 768.88],
]

// Keep the hedge cores solid when the foliage changes detail. Sample each
// open line separately so the entrances never get bridged at a tile boundary.
export function adelfasSolids() {
  const out: { x: number; z: number; r: number }[] = []
  for (const [, thickness, ...path] of screens) {
    const r = thickness * 0.39
    edges(
      path,
      (x, z, xx, zz) => {
        const count = Math.ceil(Math.hypot(xx - x, zz - z) / Math.min(0.86, r * 1.85))
        for (let i = 0; i < count; i++) {
          const t = (i + 0.5) / count
          out.push({ x: x + t * (xx - x), z: z + t * (zz - z), r })
        }
      },
      false,
    )
  }
  return out
}

export function adelfasHedges() {
  const plants: WallPlant[] = []
  for (const [top, thickness, ...path] of screens) {
    const rand = random(Math.round(path[0] * 9973))
    edges(
      path,
      (x, z, xx, zz) => {
        const dx = xx - x,
          dz = zz - z
        const length = Math.hypot(dx, dz)
        const count = Math.ceil(length / 1.8)
        const yaw = Math.atan2(-dz, dx)
        // Overlap the sprigs along the line. Vary the two faces a little
        // but keep the cut level, including where the hedge turns a corner.
        for (let i = 0; i < count; i++) {
          const t = (i + 0.5) / count
          plants.push({
            kind: 'hedge',
            x: x + t * dx,
            z: z + t * dz,
            width: (length / count) * (0.66 + rand() * 0.07),
            depth: thickness * (0.43 + rand() * 0.04),
            height: (top + 0.08 * (rand() - 0.5)) / 0.8844,
            yaw: yaw + (rand() < 0.5 ? Math.PI : 0),
            tone: 0.12 + 0.21 * rand(),
            bloom: 0,
            lift: 0,
          })
        }
      },
      false,
    )
  }
  return plants
}

// Low beds stop short of the stair treads. Endpoints are the outer tips,
// not the centres of the end plants. The shadowed returns are fitted to
// the ground-floor walls, since the aerial shows the projecting roofs.
// [x, z, end x, end z, height in metres]
const borders = [
  // East recess beside the palm, then the garden-side stair returns.
  [-1438.48, 780.17, -1434.62, 774.53, 0.63],
  [-1442.81, 786.52, -1441.56, 784.67, 0.5],
  [-1445.58, 786.68, -1450.46, 788.9, 0.46],
  [-1453.81, 790.31, -1458.62, 792.65, 0.56],
  [-1461.69, 793.98, -1466.67, 796.31, 0.53],
  [-1439.12, 803.69, -1441.52, 800.87, 0.71],
  [-1447.47, 802.65, -1450.93, 805.84, 0.48],
  [-1452.14, 805.25, -1454.69, 807.61, 0.61],
  [-1458.36, 810, -1455.65, 812.91, 0.57],
  [-1455.56, 812.81, -1460.62, 816.66, 0.66],
  [-1459.27, 818.96, -1461.45, 820.83, 0.52],
  [-1465.05, 823.23, -1462.29, 826.26, 0.59],
  [-1462.29, 826.09, -1467.27, 829.96, 0.54],
  [-1466.11, 832.24, -1468.23, 834.15, 0.68],
  [-1471.92, 836.71, -1469.29, 839.62, 0.53],
  [-1469.28, 839.46, -1474.07, 843.07, 0.64],
  [-1473.33, 845.1, -1474.9, 846.46, 0.52],
  [-1477.28, 848.52, -1477.92, 849.07, 0.48],
  [-1479.15, 848.32, -1481.12, 849.98, 0.56],
  [-1480.46, 851.5, -1482.49, 853.25, 0.68],
  [-1484.57, 851.83, -1487.28, 854.23, 0.56],
  [-1492.64, 853.55, -1494.65, 855.28, 0.72],
  [-1494.02, 856.79, -1496.09, 858.67, 0.61],
  [-1498.08, 857.13, -1500.9, 859.6, 0.64],
  [-1506.14, 858.93, -1508.09, 860.59, 0.57],
  [-1507.53, 862.18, -1509.45, 863.86, 0.64],
  [-1511.55, 862.38, -1514.47, 864.95, 0.49],
  [-1520.17, 864.64, -1521.54, 865.83, 0.59],
  [-1520.79, 867.34, -1523.71, 869.95, 0.65],
  [-1525.87, 873, -1524.16, 874.92, 0.5],
  [-1524.07, 874.64, -1526.48, 876.82, 0.59],

  // Low strips below the rails of the pool wing. Keep the main lawn
  // open between the existing dates, pine, two pools and the east walk.
  [-1543.81, 888.32, -1540.98, 884.22, 0.48],
  [-1542.78, 878.9, -1540.41, 875.29, 0.61],
  [-1542.18, 870.05, -1539.76, 866.36, 0.51],
  [-1541.57, 860.98, -1539.4, 857.83, 0.64],
  [-1541.09, 852.42, -1538.64, 848.88, 0.53],
  [-1538.83, 847.57, -1540.58, 846.34, 0.61],
  [-1540.65, 846.28, -1540.55, 843.7, 0.61],
  [-1540.47, 843.35, -1538.21, 840.09, 0.55],
  [-1539.83, 837.89, -1535.46, 831.34, 0.5],
  [-1529.76, 827.67, -1527.51, 824.31, 0.52],
  [-1519.31, 820.46, -1517.12, 819.47, 0.68],
  [-1513.76, 820.4, -1511.47, 817.01, 0.54],
  [-1503.32, 813.16, -1501.29, 812.22, 0.62],
  [-1498.14, 813.38, -1495.54, 809.66, 0.47],
  [-1487.39, 805.84, -1485.58, 804.93, 0.68],
  [-1474.63, 800.04, -1469.55, 797.63, 0.56],

  // The clipped green line on the pool side of the tiled garden path.
  [-1532.62, 847.86, -1532.84, 857.48, 0.65],
  [-1520.07, 855.24, -1509.7, 851.26, 0.56],
  [-1509.7, 851.26, -1498.35, 846.5, 0.58],

  // Shallow pockets between the parking-court entrances.
  [-1433.95, 765.57, -1439.69, 761.63, 0.52],
  [-1446.69, 763.5, -1449.92, 764.99, 0.56],
  [-1454.61, 771.76, -1456.03, 773.69, 0.67],
  [-1464.12, 777.82, -1467.99, 775.14, 0.59],
  [-1469.18, 775, -1476.93, 778.2, 0.54],
  [-1486.47, 785.99, -1487.93, 788.16, 0.49],
  [-1494.92, 793.31, -1500.63, 789.42, 0.63],
  [-1502.71, 790.58, -1508.71, 793.34, 0.5],
  [-1526.51, 807.77, -1532.48, 803.69, 0.61],
  [-1534.45, 805.16, -1540.63, 807.92, 0.59],
  [-1544.35, 809.59, -1547.27, 810.89, 0.54],
  [-1548.03, 811.56, -1552.65, 818.36, 0.51],
  [-1555.02, 821.86, -1559.58, 828.59, 0.63],
  [-1559.11, 847.86, -1555.42, 850.35, 0.49],
  [-1554.55, 856.8, -1555.93, 858.86, 0.67],
]

// Rounded groups visible against the open turf and at the elbows of
// the clipped beds. Colour and species beneath the eaves are inferred.
// [x, z, radius, top, bloom] (0 green, 1 oleander, 3–5 bougainvillea)
const pockets = [
  [-1435.58, 777.09, 0.83, 0.74, 1],
  [-1435.27, 778.26, 0.71, 0.48, 3],
  [-1441.08, 785.7, 0.47, 0.42, 1],
  [-1445.68, 801.54, 0.74, 0.7, 0],
  [-1453.91, 805.79, 0.77, 0.53, 0],
  [-1452.61, 804.53, 0.71, 0.69, 1],
  [-1453.54, 805.08, 0.64, 0.43, 1],
  [-1458.58, 811.34, 0.77, 0.61, 3],
  [-1459.23, 812.26, 0.61, 0.41, 3],
  [-1460.8, 818.49, 0.76, 0.77, 5],
  [-1461.58, 819.15, 0.67, 0.51, 5],
  [-1465.83, 824.09, 0.67, 0.67, 1],
  [-1465.23, 824.98, 0.58, 0.43, 1],
  [-1468.27, 830.26, 0.72, 0.66, 0],
  [-1468.34, 832.51, 0.77, 0.75, 3],
  [-1471.62, 838.74, 0.84, 0.54, 1],
  [-1472.83, 839.31, 0.71, 0.43, 1],
  [-1475.08, 844.33, 0.71, 0.62, 4],
  [-1479.46, 847.09, 0.86, 0.73, 1],
  [-1480.73, 848.07, 0.68, 0.47, 1],
  [-1484.32, 850.7, 0.68, 0.58, 3],
  [-1485.1, 850.76, 0.47, 0.39, 3],
  [-1493.23, 853.09, 0.54, 0.52, 1],
  [-1495.82, 854.51, 0.79, 0.69, 0],
  [-1497.91, 856.03, 0.84, 0.71, 1],
  [-1498.88, 856.61, 0.57, 0.48, 1],
  [-1507.28, 858.52, 0.81, 0.68, 3],
  [-1511.8, 861.26, 0.77, 0.55, 5],
  [-1512.78, 861.88, 0.59, 0.42, 5],
  [-1522.17, 866.21, 0.73, 0.63, 1],
  [-1526.36, 873.92, 0.84, 0.52, 1],

  [-1541.08, 873.18, 0.7, 0.7, 3],
  [-1540.81, 872.06, 0.86, 0.56, 0],
  [-1540.4, 862.78, 0.83, 0.61, 1],
  [-1540.07, 854.09, 0.88, 0.64, 1],
  [-1538.77, 851.13, 0.8, 0.47, 5],
  [-1537.79, 849.39, 0.7, 0.69, 0],
  [-1539.46, 842.98, 0.62, 0.66, 3],
  [-1538.52, 842.29, 0.62, 0.51, 3],
  [-1535.71, 833.25, 0.97, 0.78, 0],
  [-1534.31, 832.33, 0.91, 0.54, 1],
  [-1526.86, 825.45, 0.98, 0.75, 1],
  [-1521.01, 825.82, 1.07, 0.74, 0],
  [-1518.17, 821.23, 0.85, 0.57, 1],
  [-1509.68, 817.42, 1.11, 0.76, 0],
  [-1508.64, 818.43, 0.8, 0.55, 4],
  [-1501.7, 814.39, 0.97, 0.68, 1],
  [-1499.69, 829.54, 1.43, 0.64, 0],
  [-1497.83, 829.37, 1.09, 0.77, 1],
  [-1498.43, 830.67, 0.83, 0.42, 1],
  [-1486.54, 806.86, 1.04, 0.64, 0],
  [-1478.08, 802.59, 0.91, 0.67, 1],
  [-1468.42, 799.01, 1.06, 0.7, 3],

  [-1436.18, 763.06, 0.84, 0.74, 1],
  [-1456.38, 771.05, 0.79, 0.71, 0],
  [-1473.99, 775.82, 0.72, 0.54, 3],
  [-1487.85, 785.67, 0.8, 0.67, 1],
  [-1496.74, 790.13, 0.86, 0.58, 1],
  [-1529.72, 804.13, 0.79, 0.76, 0],
  [-1553.07, 816.79, 0.75, 0.7, 1],
  [-1558.62, 825.25, 0.75, 0.65, 5],
  [-1555.93, 856.38, 0.57, 0.58, 1],
]

// These low plants use the same instanced sprays as the street gardens.
// Only the six perimeter screens have continuous collision cores.
export function adelfasBeds() {
  const plants: WallPlant[] = []
  for (const [x, z, xx, zz, top] of borders) {
    const dx = xx - x,
      dz = zz - z
    const length = Math.hypot(dx, dz)
    const count = Math.max(1, Math.round(length / 1.66 - 0.31))
    const step = length / (count + 0.64)
    const yaw = Math.atan2(-dz, dx)
    const rand = random(Math.round(x * 9973 + z * 3119))
    for (let i = 0; i < count; i++) {
      const t = ((i + 0.82) * step) / length
      plants.push({
        kind: 'hedge',
        x: x + t * dx,
        z: z + t * dz,
        width: (0.66 + rand() * 0.025) * step,
        depth: Math.min(0.6 * step, 0.31 + 0.055 * rand()),
        height: (top + 0.06 * (rand() - 0.5)) / 0.8844,
        yaw: yaw + (rand() < 0.5 ? Math.PI : 0),
        tone: 0.18 + 0.45 * rand(),
        bloom: 0,
        lift: 0,
      })
    }
  }
  const rand = random(349)
  for (const [x, z, radius, top, bloom] of pockets) {
    plants.push({
      kind: bloom === 0 ? 'hedge' : bloom === 1 ? 'oleander' : 'bougainvillea',
      x,
      z,
      width: radius / 1.2,
      depth: radius * (0.61 + rand() * 0.19),
      height: top / (bloom === 0 ? 0.8844 : bloom === 1 ? 1.71 : 2.51),
      yaw: rand() * Math.PI * 2,
      tone: 0.26 + 0.59 * rand(),
      bloom,
      lift: 0,
    })
  }
  return plants
}
