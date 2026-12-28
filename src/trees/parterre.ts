import { random, TAU } from '../math.ts'
import { nearPolygon } from './siting.ts'

// Calle 14, IGN PNOA MA, July 2025 (CC BY 4.0, scne.es). Two stepped
// gravel courts flank the DGC waterline. The bowed street end and the
// offsets in the two side borders differ, even though the planting is paired.
export const parterreCourts = [
  [
    -1434.32, 1144.57, -1433.52, 1137.52, -1430.49, 1137.86, -1430.14, 1134.73, -1426.86, 1135.11, -1426.5, 1131.98,
    -1417.91, 1132.95, -1419.42, 1146.27,
  ],
  [
    -1411.87, 1147.12, -1410.36, 1133.81, -1401.76, 1134.79, -1402.12, 1137.92, -1398.84, 1138.29, -1399.19,
    1141.42, -1396.16, 1141.76, -1396.96, 1148.82,
  ],
]
export const parterreOutline = [
  -1437.75, 1148.16, -1436.77, 1139.57, -1434.74, 1139.8, -1434.33, 1136.22, -1432.2, 1136.46, -1431.9, 1133.83,
  -1429.76, 1134.07, -1429.52, 1131.99, -1427.54, 1132.21, -1427.26, 1129.83, -1422.6, 1130, -1419.37, 1129.01,
  -1416.61, 1128.62, -1413.6, 1128.71, -1410.65, 1129.3, -1408.05, 1130.3, -1404.94, 1132.21, -1399.53, 1133.28,
  -1399.79, 1135.61, -1397.21, 1135.91, -1397.47, 1138.19, -1394.93, 1138.48, -1395.27, 1141.46, -1392.94, 1141.73,
  -1394.23, 1153.1,
]

// Include the overhang of nearby automatic crowns before installing the rows.
export function inParterre(x: number, z: number) {
  return x > -1440 && x < -1391 && z > 1126 && z < 1155 && nearPolygon(x, z, parterreOutline, 1.85)
}

// Metres from the centre of the short north edge, v towards the villa.
// Work in this frame so opposite standards line up across the water.
const length = Math.hypot(18.84, 2.14)
const c = 18.84 / length,
  s = 2.14 / length
type Kind = 'orange' | 'hedge'
type Row = readonly [Kind, number, number, number, number, number, number]
export const parterreGardens: Row[] = []
const vary = random(1472)
function plant(kind: Kind, u: number, v: number, w: number, h: number) {
  const x = -1413.895 + c * u - s * v,
    z = 1131.295 + s * u + c * v
  parterreGardens.push([
    kind,
    x,
    z,
    w * (0.96 + 0.08 * vary()),
    h * (0.96 + 0.08 * vary()),
    TAU * vary(),
    0.19 + 0.43 * vary(),
  ])
}

// The dark lobes to the northwest are shadows. Fit the lighter crowns,
// with smaller heads in the outside pockets and at the water's edge.
// Species and heights are inferred. Use clipped domes at the back of
// each court where the smaller crowns merge into the planted border.
for (const side of [-1, 1]) {
  for (const u of [4.25, 8.75, 13.25, 17.75]) {
    const mid = u === 8.75 || u === 13.25
    if (u < 17) plant('orange', side * u, 7.32, mid ? 0.51 : 0.45, mid ? 0.62 : 0.56)
    plant('orange', side * u, 11.78, mid ? 0.53 : 0.45, mid ? 0.63 : 0.57)
    plant('hedge', side * u, 16.34, mid ? 0.87 : 0.79, mid ? 2.33 : 2.1)
    if (u < 10) plant('hedge', side * u, 2.86, 0.79, 2.13)
  }
}

// Keep these low enough to see over from the walk. Space the overlapping
// clipped crowns along the actual returns, with one instance per corner.
function border(points: number[], width: number, height: number) {
  for (let i = 2; i < points.length; i += 2) {
    const u = points[i - 2],
      v = points[i - 1]
    const du = points[i] - u,
      dv = points[i + 1] - v
    const count = Math.max(1, Math.round(Math.hypot(du, dv) / (1.61 * width)))
    for (let j = 0; j < count; j++) plant('hedge', u + (du * j) / count, v + (dv * j) / count, width, height)
  }
  plant('hedge', points[points.length - 2], points[points.length - 1], width, height)
}

// The two side flights turn at slightly different stations.
border(
  [
    -4.02, 17.88, -20.32, 17.88, -20.32, 11.7, -18.83, 11.7, -18.83, 8.16, -16.68, 8.16, -16.68, 5.5, -14.53, 5.5,
    -14.53, 3.37, -12.51, 3.37, -12.51, 1.08,
  ],
  0.68,
  1.02,
)
border(
  [
    4.02, 17.88, 20.52, 17.88, 20.52, 9.05, 18.67, 9.05, 18.67, 7.28, 16.87, 7.28, 16.87, 6.02, 15.77, 6.02, 15.77,
    4.24, 13.43, 4.24, 13.37, 1.41,
  ],
  0.74,
  1.08,
)
// Leave two openings in the curved hedge for the walks flanking the
// rill. Keep the central three shrubs clear of both approaches.
border([-11.32, 1.03, -8.7, 0.82, -5.4, -0.7, -4.18, -1.07], 0.6, 0.82)
border([-1, -1.64, 0, -1.73, 1, -1.64], 0.6, 0.82)
border([4.18, -1.07, 5.4, -0.7, 8.85, 1, 12.19, 1.34], 0.6, 0.82)

// Let the taller domes at v=2.86 and v=16.34 close the low edging.
// The narrow run passes just inside the trunks of the two standards.
for (const side of [-1, 1]) {
  const u = side * 3.65
  border([u, 0.92, u, 2.04], 0.35, 0.65)
  border([u, 3.68, u, 15.53], 0.35, 0.65)
}
