import { mix } from '../math.ts'
import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { finish, type Work } from './finishes.ts'

// Calle 16, south of Azahar. IGN PNOA MA, July 2025 (scne.es, CC BY 4.0).
// Sections from the street side towards the villa. Follow the two planting
// islands, easing the edge under the first pine. Ends share the side edges
// of the first two paving courses inside each gate, including their bends.
type Section = [number, number, number, number] | [number, number, number, number, number, number]
const drive: Section[] = [
  [-1395.617321, 1008.517221, -1397.934301, 1009.473007, -1396.955764, 1008.751167],
  [-1394.792, 1009.64, -1396.972, 1011.249],
  [-1394.035, 1011.306, -1396.264, 1012.95],
  [-1393.507, 1012.544, -1395.663, 1014.135],
  [-1392.759, 1013.558, -1394.899, 1015.137],
  [-1391.475, 1014.388, -1393.712, 1016.039],
  [-1390.307, 1015.08, -1392.544, 1016.73],
  [-1389.377, 1015.935, -1391.542, 1017.532],
  [-1388.324, 1017.346, -1390.529, 1018.972],
  [-1387.672, 1018.567, -1389.909, 1020.217],
  [-1387.343, 1020.175, -1389.548, 1021.802],
  [-1386.855, 1021.393, -1389.011, 1022.984],
  [-1386.065, 1022.228, -1388.27, 1023.854],
  [-1384.955, 1023.16, -1387.208, 1024.823],
  [-1383.68, 1023.811, -1385.997, 1025.52],
  [-1382.735, 1024.754, -1385.109, 1026.505],
  [-1382.139, 1025.917, -1384.545, 1027.692],
  [-1381.727, 1027.03, -1384.126, 1028.799],
  [-1381.48585, 1027.905268, -1383.825695, 1030.353934, -1382.655772, 1029.129601],
]

// The diagonal terminates against the raised terrace's outer stone riser.
// Cut both sides to that mitre, keeping the path at walking height.
const walk: Section[] = Array.from({ length: 12 }, (_, i) => [
  mix(-1417.134533, -1423.698656, i / 11),
  mix(1024.508423, 1039.167973, i / 11),
  mix(-1418.065467, -1424.959032, i / 11),
  mix(1024.091577, 1039.486863, i / 11),
])

function outline(rows: Section[]) {
  const left = rows.flatMap(([x, z]) => [x, z])
  const right = rows.flatMap(([, , x, z]) => [z, x]).reverse()
  return [...left, ...rows.at(-1)!.slice(4), ...right, ...rows[0].slice(4)]
}

export const azulejosRoad: number[][] = [outline(drive)]
export const azulejosPath: number[][] = [outline(walk)]

export function azulejosCourses(streets: Streets, path = false) {
  const rows = path ? walk : drive
  const width = path ? 0.075 : 0.12
  function point(x: number, z: number): V {
    const y = streets.index ? streets.surface(x, z) : streets.height(x, z) + 0.135
    return [x, y + 0.044, z]
  }
  return rows.map(([x, z, u, v, cx = (x + u) / 2, cz = (z + v) / 2]) => {
    const mid = point(cx, cz)
    // Interpolate the border on each half so even the oblique joins
    // meet the apron at exactly its existing height.
    const border = (p: V): V => {
      const t = width / Math.hypot(p[0] - cx, p[2] - cz)
      return [mix(p[0], cx, t), mix(p[1], mid[1], t), mix(p[2], cz, t)]
    }
    const a = point(x, z),
      b = point(u, v)
    return [a, border(a), mid, border(b), b]
  })
}

export function azulejos(streets: Streets, work: Work, fine: boolean) {
  if (fine) return
  function skirt(a: V, b: V) {
    const foot = ([x, y, z]: V): V => [x, y - 0.126, z]
    work.quad(foot(a), foot(b), b, a, 0xb5a693)
  }
  function lay(path: boolean, tint: number, repeat: number) {
    const courses = azulejosCourses(streets, path)
    for (let i = 1; i < courses.length; i++) {
      const a = courses[i - 1],
        b = courses[i]
      skirt(b[0], a[0])
      skirt(a[4], b[4])
      for (const j of [0, 3]) work.quad(a[j], a[j + 1], b[j + 1], b[j], 0xe6dbca)
      for (let j = 1; j <= 2; j++)
        work.face(a[j], a[j + 1], b[j + 1], b[j], tint, finish.pavers, repeat, (j - 1) * repeat, 0.94, 1)
    }
    if (path) {
      const start = courses[0]
      skirt(start[0], start[2])
      skirt(start[2], start[4])
    }
  }
  lay(false, 0xcba88e, 0.5)
  lay(true, 0xf1e2c6, 0.16)
}
