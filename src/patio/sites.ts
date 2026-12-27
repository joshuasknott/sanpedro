import { clamp, inside } from '../math.ts'

// IGN PNOA MA (20 cm) and Catastro CP/BU, lot 458. Opposite edges
// of successive cross sections. The two turning heads stop either side
// of the planted walk, with no through road across the communal garden.
export type Section = [number, number, number, number]

export const calle7: Section[] = [
  [-1268.9, 870.24, -1263.16, 880.82],
  [-1272.8, 874.25, -1266.6, 880.85],
  [-1275.1, 876.7, -1268.1, 883],
  [-1281.4, 879.9, -1275.1, 887.1],
  [-1288.8, 882.5, -1280.9, 893.5],
  [-1294.8, 885.4, -1289.7, 903.1],
  [-1299, 888.2, -1292.4, 906.1],
  [-1300.25, 893.25, -1294.8, 909.1],
  [-1302.95, 896.8, -1296.7, 911.6],
  [-1305.8, 899.8, -1297.7, 911.9],
  [-1306.2, 902.4, -1298.6, 912],
  [-1305.3, 905.6, -1300, 911.5],
]

export const calle5: Section[] = [
  [-1365.95, 927.47, -1363.9, 931.3],
  [-1362.1, 925.8, -1359.1, 929.4],
  [-1356.4, 923.4, -1355, 927.5],
  [-1348, 919.7, -1346, 924.8],
  [-1340.7, 916.6, -1338, 924.6],
  [-1335.4, 915.3, -1333.8, 925.9],
  [-1330.5, 915.6, -1331.4, 928.3],
  [-1323.4, 918.3, -1321.24, 938.82],
  [-1321.7, 917.2, -1312.6, 929.5],
  [-1317.7, 912.6, -1306.8, 922.87],
  [-1314.4, 911, -1301.4, 916.7],
  [-1310.4, 911.6, -1303.3, 914.8],
]

// Each short drive ends at the existing villa or at an existing drive
// in estates/fronts. The tan one meets the side of the Calle 7C apron.
export const aprons: Section[][] = [
  [
    [-1294.8, 909.1, -1290, 903.4],
    [-1291.8, 910.3, -1288.2, 905.2],
    [-1285.1, 915.9, -1282, 911.6],
  ],
  [
    [-1287.9, 901.14, -1280.9, 893.5],
    [-1284.3, 899.32, -1278.6, 895.9],
    [-1276.9, 905.2, -1273.8, 900.8],
  ],
  [
    [-1275.1, 887.1, -1268.1, 883],
    [-1275.7, 889.41, -1267.5, 885.83],
  ],
  [
    [-1312.6, 929.5, -1301.4, 916.7],
    [-1305, 927.3, -1296.1, 923.4],
    [-1296.2, 934.8, -1294.9, 928.7],
  ],
  [
    [-1321.24, 938.82, -1312.6, 929.5],
    [-1312.7, 938.2, -1309.5, 932.6],
    [-1304.6, 945.3, -1302.1, 939.2],
  ],
  [
    [-1327.63, 951.45, -1325.33, 953.55],
    [-1319.1, 941.8, -1316.8, 943.9],
  ],
]

// Catastro BU 458, poolside service building (1991).
export const hut = [-1304.977, 894.774, -1303.115, 896.298, -1300.808, 893.246, -1302.559, 891.76]
export const padel = [-1350.06, 939.51, -1334.09, 952.67, -1327.97, 945.22, -1343.92, 932.05]

function outline(rows: Section[]) {
  return [
    ...rows.flatMap(([x, z]) => [x, z]),
    ...rows
      .slice()
      .reverse()
      .flatMap(([, , x, z]) => [x, z]),
  ]
}
const footprints = [hut, padel, ...[calle7, calle5, ...aprons].map(outline)]

export function patioClearance(x: number, z: number, pad: number) {
  if (x < -1366 - pad || x > -1263 + pad || z < 870 - pad || z > 954 + pad) return false
  for (const p of footprints) {
    if (inside(x, z, p)) return true
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const dx = p[i] - p[j],
        dz = p[i + 1] - p[j + 1]
      const t = clamp(((x - p[j]) * dx + (z - p[j + 1]) * dz) / (dx * dx + dz * dz))
      if ((x - p[j] - t * dx) ** 2 + (z - p[j + 1] - t * dz) ** 2 <= pad * pad) return true
    }
  }
  return false
}
