import { inside } from '../math.ts'
import type { Species } from './crowns.ts'

// Parcel edges simplified from DGC INSPIRE. The shopping centre has gone,
// leaving the small group of trees by the Calle 14 crossing. The coastal
// strip has a wooded north end and a clearing between the old house sites.
export const bend = [
  -1426.4, 894, -1426.9, 891.9, -1428.5, 889.7, -1435.1, 883.4, -1438.7, 881.4, -1442.5, 880.9, -1456.7, 885.2,
  -1480.2, 893.8, -1484.3, 898, -1486.2, 904, -1485.9, 922.5, -1484.7, 927, -1482.5, 929.8, -1480.5, 931, -1478.1,
  931.4, -1475.2, 931, -1443.7, 908.4, -1427.6, 895.9,
]
export const coastalStrip = [
  -911.6, 1545, -913.2, 1534.6, -911.1, 1507, -911.3, 1497.4, -910.7, 1490.6, -912.5, 1475.1, -912.3, 1467.9,
  -911.1, 1463.9, -909.9, 1451.8, -909.6, 1441.7, -910.6, 1417.8, -910.2, 1410.6, -915.6, 1413.8, -950, 1404.5,
  -952.3, 1452, -951.6, 1486.1, -955.5, 1554.5, -927.1, 1640.5, -886.3, 1623.2,
]

export function inClearing(x: number, z: number) {
  return (
    (x >= -1487 && x < -1426 && z > 880 && z < 932 && inside(x, z, bend)) ||
    (x >= -956 && x < -886 && z > 1404 && z < 1641 && inside(x, z, coastalStrip))
  )
}

// Crown centres and spreads estimated from PNOA MA, July 2025, CC BY 4.0
// scne.es. Species stand in for the silhouette, height is inferred. Move
// the trunk closest to the zebra 1.5 m inland to leave the pavement clear.
export const clearingTrees: [Species, number, number, number, number][] = [
  // Calle 4, west to east
  ['carob', -1480.4, 926.8, 1.005, 1.026],
  ['pine', -1474, 922.2, 0.719, 0.809],
  ['orange', -1456.4, 906, 0.863, 0.593],
  ['orange', -1451.6, 908.5, 0.887, 0.611],
  // Coastal strip, north to south
  ['carob', -944.3, 1409.7, 1.002, 0.889],
  ['pine', -941, 1422.7, 1.154, 1.115],
  ['pine', -934.9, 1429.9, 0.879, 0.846],
  ['pine', -948.4, 1435.7, 0.909, 0.929],
  ['pine', -941.7, 1438, 1.07, 0.976],
  ['gum', -930.8, 1442.2, 1.302, 0.852],
  ['carob', -918.9, 1435, 1.264, 1.231],
  ['pine', -948.2, 1455, 0.86, 1.004],
  ['pine', -939.9, 1456.5, 1.169, 1.18],
  ['carob', -939.1, 1465.6, 1.189, 1.04],
  ['pine', -921, 1465.1, 1.059, 0.976],
  ['carob', -950, 1485.7, 0.82, 0.711],
  ['pine', -946.1, 1490.6, 0.909, 0.901],
  ['orange', -919.7, 1492.6, 1.011, 0.722],
  ['carob', -928.7, 1502.6, 1.028, 0.889],
  ['pine', -918.2, 1504.4, 1.182, 1.115],
  ['carob', -939.9, 1510.5, 1.067, 0.848],
  ['orange', -932.3, 1523.6, 1.07, 0.796],
  ['carob', -948.8, 1528.9, 0.819, 0.67],
  ['orange', -928.1, 1536.6, 0.863, 0.704],
  ['pine', -949.5, 1546.6, 1.09, 1.022],
  ['pine', -940.3, 1549.6, 1.075, 0.929],
  ['carob', -919.5, 1552.3, 1.265, 1.094],
  ['pine', -946.7, 1559.8, 1.239, 1.115],
  ['carob', -911.1, 1574.7, 0.964, 0.985],
  ['pine', -937, 1580.3, 1.285, 1.171],
  ['pine', -935.8, 1589.2, 0.923, 0.864],
]
