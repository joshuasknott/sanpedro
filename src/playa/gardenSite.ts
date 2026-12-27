import { clamp, Grid, inside, random, TAU } from '../math.ts'
import type { Planting } from '../trees/planting.ts'
import { parkingClearance } from './parkingSite.ts'

// Traced from IGN PNOA MA (20 cm, EPSG:25830, CC BY 4.0 scne.es).
// The dense belt is on the Pueblo side of the bays. The deeper shadow
// on the opposite side belongs mostly to the building. Species, heights
// and the smaller plants under continuous canopy are interpretations.
// prettier-ignore
const crowns = [
  // x, z, spread and height relative to the carob model.
  [-1325.6,1738.4,1.24,1.31], [-1318.6,1732.8,1.38,1.51],
  [-1313.8,1733.7,1.05,1.18], [-1311.6,1729.4,1.55,1.52],
  [-1306.5,1731.2,1.13,1.35], [-1305.1,1725.1,1.39,1.51],
  [-1297.0,1716.9,1.51,1.48], [-1293.7,1720.1,1.14,1.35],
  [-1287.1,1713.4,1.25,1.53], [-1283.7,1707.1,1.62,1.61],
  [-1278.3,1696.2,1.21,1.41], [-1273.8,1693.4,1.44,1.55],
  [-1270.3,1686.7,1.4,1.4], [-1263.8,1681.2,1.21,1.39],
  [-1258.5,1674.4,1.22,1.36], [-1251.7,1663.6,1.49,1.61],
  [-1246.1,1656.7,1.18,1.31], [-1240.0,1651.1,1.21,1.29],
  // Islands in the shade between the entrances and the drive.
  [-1290.5,1736.8,1.11,1.14],
  [-1285.4,1732.2,1.01,1.19],
  [-1257.9,1696.4,1.16,1.18],
  // West garden, central lawn and the two eastern courts.
  [-1315.6,1778.9,0.55,0.69], [-1316.9,1782.2,0.67,0.64],
  [-1328.8,1795.7,0.64,0.67], [-1319.7,1804.7,0.62,0.71],
  [-1318.2,1797.2,0.5,0.58], [-1287.5,1771.6,0.55,0.54],
  [-1263.5,1763.8,0.62,0.55], [-1252.9,1753.0,0.57,0.64],
  [-1245.3,1744.4,0.41,0.51], [-1239.3,1732.9,0.47,0.52],
  [-1208.6,1684.4,0.62,0.56], [-1199.1,1685.8,0.58,0.63],
  [-1192.1,1677.0,0.59,0.69], [-1192.2,1751.1,0.73,0.64],
  [-1188.5,1746.6,0.53,0.59], [-1179.1,1736.8,0.54,0.62],
  [-1222.7,1738.8,0.69,0.8], [-1228.3,1767.9,0.94,0.88],
  [-1244.1,1784.3,0.94,0.86], [-1212.3,1766.5,0.68,0.86],
]

// Short clipped sections keep the gates, side paths and stair bays open.
// prettier-ignore
const hedges = [
  [-1321,1734.4,-1314,1732.5,1.42], [-1309,1735.3,-1304,1730.6,1.58],
  [-1301.9,1728.5,-1295.6,1722.5,1.2], [-1292,1718.8,-1284.6,1711.7,1.37],
  [-1281.3,1707.5,-1273.2,1694.6,1.48], [-1269.5,1689.4,-1261.8,1679.5,1.42],
  [-1254.4,1667.9,-1252.6,1664.7,1.2], [-1249.1,1661,-1238.6,1650.2,1.29],
  [-1291.5,1737.3,-1284.8,1731.6,1.13],
  // Pool return and low borders along the sun-facing flats.
  [-1264.2,1773.4,-1260.1,1769.7,1.61], [-1246.1,1757,-1241.5,1752.6,1.69],
  [-1290.6,1772.7,-1280.8,1766.6,0.95], [-1264.4,1755.6,-1253.6,1742.8,0.93],
  [-1249.5,1737.9,-1241.1,1727.9,1.05], [-1226.1,1735.2,-1219.5,1741.4,1.28],
  [-1197.7,1750.9,-1190.5,1744,1.23], [-1180.9,1735.2,-1174.6,1729.3,1.13],
  [-1217.6,1701.6,-1213.9,1697.2,1.19], [-1227.4,1706.8,-1222.3,1701.8,1.07],
  [-1321.7,1815.4,-1339.1,1796.2,1.74], [-1309.6,1821.6,-1302,1814.8,1.39],
]

export function gardenPlants() {
  const plants: Planting[] = []
  const rand = random(127012)
  function add(kind: 'carob' | 'hedge', x: number, z: number, width: number, height: number) {
    if (parkingClearance(x, z, kind === 'carob' ? 0.65 : width)) return
    plants.push({ kind, x, z, width, height, yaw: rand() * TAU, tone: rand() })
  }
  for (const [x, z, w, h] of crowns) add('carob', x, z, w, h)
  for (const [x, z, a, b, h] of hedges) {
    const n = Math.ceil(Math.hypot(a - x, b - z) / 1.07)
    for (let i = 0; i <= n; i++) {
      const t = i / n
      add(
        'hedge',
        x + (a - x) * t + (rand() - 0.5) * 0.21,
        z + (b - z) * t + (rand() - 0.5) * 0.21,
        0.76 + rand() * 0.14,
        h * (0.94 + rand() * 0.14),
      )
    }
  }
  // Keep the planting either side of Calle 10 independent of the existing
  // court layout. The outer row sits inside the diagonal white wall.
  for (const [x, z, w, h] of [
    [-1341.9, 1752.4, 1.38, 1.38],
    [-1347.8, 1755.3, 1.52, 1.41],
    [-1353.4, 1759.8, 1.65, 1.52],
    [-1358.3, 1763.7, 1.32, 1.35],
    [-1343.6, 1759.3, 1.14, 1.28],
    [-1324.3, 1744.5, 1.11, 1.13],
    // The clipped crown spans much of the lawn opposite the Calle 12 bays.
    [-1215.05, 1695.15, 1.69, 1.42],
  ])
    add('carob', x, z, w, h)
  for (const [x, z, h] of [
    [-1359.4, 1764.9, 1.04],
    [-1358.2, 1765.2, 1.39],
    [-1357, 1765.4, 1.25],
    [-1351.8, 1763.4, 1.55],
    [-1350.9, 1762.6, 1.23],
    [-1350.1, 1761.9, 0.87],
    [-1346.9, 1758.3, 1.12],
    [-1345.8, 1757.8, 1.32],
    [-1344.7, 1757.6, 1.34],
    [-1340, 1754.2, 0.88],
    [-1339, 1754.5, 1.26],
    [-1338, 1754.8, 1.14],
    [-1336.9, 1754.6, 0.92],
    [-1324.9, 1745.7, 1.32],
    [-1324, 1746.5, 1.15],
    [-1323, 1747.1, 0.85],
    // Leave the grass open between the low specimen beds.
    [-1224.4, 1706.7, 0.82],
    [-1223.7, 1705.9, 1.19],
    [-1223, 1705.1, 0.86],
    [-1211.4, 1695.9, 1.26],
    [-1210.5, 1695.1, 1.48],
    [-1209.6, 1694.6, 1.15],
    [-1207.4, 1684.7, 0.84],
    [-1208.3, 1685.2, 0.69],
    [-1209.4, 1684.8, 0.76],
    [-1197.7, 1686.2, 0.83],
    [-1196.6, 1686.9, 0.91],
    [-1195.7, 1686.1, 1.21],
  ])
    add('hedge', x, z, 0.78 + rand() * 0.15, h)
  return plants
}

// The two oblong planting beds on the Calle 12 lawn.
// prettier-ignore
export const lawnBeds = [
  [-1208.4,1684.58,1.19,1.48],
  [-1196.5,1686.43,1.49,1.4],
]

// Two edges of the flared entrance. Curl the inner edge around the
// existing small tree at (-1319.2,1750.4), leaving its grass island.
// prettier-ignore
export const apron = [
  [-1334.05,1747.07,-1329.43,1744.19],
  [-1332.24,1750.46,-1326.1,1746.5],
  [-1328.4,1754.55,-1322.6,1750.5],
  [-1324.42,1758.62,-1320.9,1751.86],
  [-1321.1,1758.82,-1319.5,1752.25],
  [-1319.05,1756.30,-1318.12,1751.48],
  [-1316.0,1753.95,-1317.48,1749.12],
]

// Geometry follows the edges of the planted areas. Distances are measured
// normal to each line. A zero walk width is just a kerb with a gutter.
// prettier-ignore
export const frontage = [1.44,-1314,1750.2,-1308.5,1745.1,-1297.6,1739.4,-1284.4,1727.4,-1275.9,1719.1,-1262.4,1699.5,-1260,1696.2]

// prettier-ignore
export const gardenEdges = [
  // Brick approach beside the Calle 10 gate, and the edge of the shaded parking strip.
  [1.35,-1322.8,1735.7,-1320.7,1735.9,-1311.1,1735.8,-1308.6,1738.4],
  [0,-1231.5,1645.3,-1251.17,1665.91,-1282.29,1711.56,-1310.95,1739.3],
  // Walk on the house side, with breaks into the side courts.
  frontage,
  [1.33,-1252.8,1687.5,-1249.3,1683.2,-1243.1,1674.4],
  // Sweeping garden returns along the two open sides of the central lawn.
  [1.43,-1269.5,1780.3,-1275.6,1777.4,-1278.9,1776.9,-1283.6,1776.8,-1294.3,1777,-1297.2,1776.7,-1300.1,1775.7],
  [1.42,-1238.3,1713.7,-1236.2,1717.2,-1235.2,1721,-1236.3,1736,-1236.1,1740,-1235.2,1743.4,-1233.4,1746.5],
  [1.22,-1191.5,1761.5,-1199,1754.1,-1203.3,1752.5,-1214.7,1749.9,-1217.7,1749.4,-1226.9,1740.2,-1228.7,1736.3,-1228.5,1732.7,-1227.4,1730.6],
  [1.23,-1227.4,1713,-1229,1712.1,-1231,1707.8,-1233.6,1704.7,-1236.8,1701.6],
  // Return behind the white gatepost, then follow the apron kerb around the flats.
  [1.18,-1341.4,1749.14,-1338.1,1750.0,-1336.7,1750.64,-1335.42,1751.63,-1334.44,1752.21,-1333.48,1752.5,-1332.76,1751.82],
  [0,-1318.14,1745.74,...apron.slice().reverse().flatMap(([, , x, z]) => [x,z])],
  [1.28,...apron.slice(0,4).flatMap(([x,z])=>[x,z]),-1317.38,1765.78,-1313.35,1769.92,-1312.72,1771.16,-1312.93,1772.45,-1314,1774.1,-1306.7,1781.4,-1302.3,1783.4,-1296.9,1784.7],
  // Pool walk and its branching approaches.
  [1.4,-1251.1,1792.6,-1245.3,1787.3,-1223.2,1766.4,-1218.7,1759.4],
  [1.35,-1218.7,1759.4,-1215.4,1762.2,-1213.3,1762,-1202.7,1773.7],
  [1.2,-1251.1,1792.6,-1249.1,1795.4,-1250.7,1798,-1243.9,1805.1],
]

// Grass is scattered on the terrain below the separate paving mesh. Index
// the footprints once, with room for the widest rotating clump (0.63 m).
const plots = new Grid<(x: number, z: number, pad: number) => boolean>(6)

function bed(x: number, z: number, r: number, stretch = 1) {
  plots.add(x, z, (a, b, pad) => ((a - x) / stretch) ** 2 + (b - z) ** 2 <= (r + pad) ** 2, (r + 1) * stretch)
}

function paved(p: number[]) {
  const xs = p.filter((_, i) => i % 2 === 0)
  const zs = p.filter((_, i) => i % 2 === 1)
  plots.add(
    Math.min(...xs),
    Math.min(...zs),
    (x, z, pad) => {
      if (inside(x, z, p)) return true
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        const a = x - p[j],
          b = z - p[j + 1],
          dx = p[i] - p[j],
          dz = p[i + 1] - p[j + 1]
        const t = clamp((a * dx + b * dz) / (dx * dx + dz * dz))
        if ((a - t * dx) ** 2 + (b - t * dz) ** 2 <= pad * pad) return true
      }
      return false
    },
    1,
    Math.max(...xs),
    Math.max(...zs),
  )
}

// Mirror the mitres in grounds.walk, including the narrow gutter and
// the access drive on the opposite side of the house walk.
for (const line of gardenEdges) {
  const [width, ...p] = line
  const normal = (i: number) => {
    const dx = p[i + 2] - p[i],
      dz = p[i + 3] - p[i + 1],
      length = Math.hypot(dx, dz)
    return [-dz / length, dx / length]
  }
  let previous: number[] = []
  for (let i = 0; i < p.length; i += 2) {
    const [a, b] = normal(Math.max(0, i - 2))
    const [c, d] = normal(Math.min(p.length - 4, i))
    const offset = (w: number) => {
      const k = w / (1 + a * c + b * d)
      return [p[i] + (a + c) * k, p[i + 1] + (b + d) * k]
    }
    const left = offset(line === frontage ? -6.08 : -0.14),
      right = offset(width || 0.18)
    if (i) paved([...previous, ...right, ...left])
    previous = [...left, ...right]
  }
}

paved([
  ...apron.flatMap(([x, z]) => [x, z]),
  -1314.095,
  1750.097,
  -1318.14,
  1745.74,
  ...apron
    .slice()
    .reverse()
    .flatMap(([, , x, z]) => [x, z]),
])
for (const [x, z, r, stretch] of lawnBeds) bed(x, z, r + 0.11, stretch)
for (const { kind, x, z, width } of gardenPlants()) {
  if (kind === 'hedge') bed(x, z, width)
  else if (width < 0.75 && !lawnBeds.some(([a, b, r]) => Math.hypot(x - a, z - b) < r))
    bed(x, z, 0.57 + 0.74 * width)
  else bed(x, z, 0.28 * width)
}

// Centres of the 2.97 m wide stone landings in villas/lobbies, including
// the extra step at the northern end of the long frontage.
// prettier-ignore
for (const [x, z] of [
  [-1238.19,1818.30],[-1261.74,1838.54],[-1274.99,1791.14],[-1295.02,1814.24],
  [-1160.81,1757.50],[-1182.81,1773.43],[-1257.93,1700.05],[-1268.77,1716.62],
  [-1281.80,1733.05],[-1295.37,1742.19],[-1312.64,1752.87],[-1197.29,1712.01],
  [-1215.63,1726.09],[-1231.72,1664.00],[-1243.78,1682.94],
]) bed(x, z, 1.7)

export function gardenClearance(x: number, z: number, r: number) {
  if (x < -1364 || x > -1157 || z < 1642 || z > 1846) return false
  const pad = r + 0.05
  for (const hit of plots.at(x, z)) if (hit(x, z, pad)) return true
  return parkingClearance(x, z, pad)
}
