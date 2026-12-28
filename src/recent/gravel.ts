import { inside } from '../math.ts'

// Obra derivada de IGN PNOA MA, July 2025, CC BY 4.0 scne.es.
// Cross sections from the covered end to the Calle 9 roundabout. The
// drive bends around the trees on the right, then meets the outer paving.
export const sections = [
  [-1474.25, 1715.2, -1461.55, 1734.5],
  [-1468.8, 1710.65, -1455.45, 1729.45],
  [-1460.8, 1704.9, -1448.35, 1723.7],
  [-1451.7, 1698.55, -1440.6, 1717.1],
  [-1441.8, 1692.2, -1432.8, 1710.6],
  [-1433.45, 1686.65, -1427, 1702.7],
  [-1428, 1682.9, -1426.12, 1696.8],
  [-1424.25, 1680, -1424.9, 1690.45],
  [-1420.25, 1677.6, -1423.4, 1686.8],
  [-1416.2, 1677.45, -1419.65, 1683.95],
]
export const mouth = [
  [0, -1416.2, 1677.45],
  [6, -1416.45, 1680],
  [7, -1416.45, 1680.2],
  [9, -1417.25, 1680.75],
  [13, -1418.75, 1682.4],
  [16, -1419.65, 1683.95],
]
export const carPark = [
  ...sections.flatMap(([x, z]) => [x, z]),
  ...mouth.slice(1, -1).flatMap(([, x, z]) => [x, z]),
  ...sections
    .slice()
    .reverse()
    .flatMap(([, , x, z]) => [x, z]),
]

// The gravel ends at the pavement. Hold the same low-speed controls
// across the dipped paving to the six asphalt edges on Calle 9.
const apron = [
  ...mouth.flatMap(([, x, z]) => [x, z]),
  -1417.94,
  1684.33,
  -1417.55,
  1683.6,
  -1415.4,
  1681.5,
  -1414.75,
  1680.35,
  -1414.7,
  1680,
  -1414.47,
  1677.45,
]

export function golfParking(x: number, z: number) {
  return (
    x > -1475 &&
    x < -1414 &&
    z >= 1677 &&
    z < 1735 &&
    (inside(x, z, carPark) || (x > -1420 && z < 1685 && inside(x, z, apron)))
  )
}
