import { clamp, inside, type Point } from '../math.ts'

// IGN PNOA. The public entrance is down the side of the private drive at
// the elbow of Calle 3. The last point is the existing Linda Vista junction.
export const entrance = { x: -448.4, z: 1257.6 }
export const turn = { x: -470.2, z: 1274.5 }
export const sand = { x: -441.4, z: 1313.2 }
export const publicLane: Point[] = [
  { x: -446.8, z: 1251 },
  { x: -446.22, z: 1255.91 },
  entrance,
  turn,
  sand,
  { x: -433.67, z: 1323.62 },
]

export function span(a: Point, b: Point) {
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  const ux = (b.x - a.x) / length,
    uz = (b.z - a.z) / length
  const at = (s: number, right = 0) => ({ x: a.x + ux * s - uz * right, z: a.z + uz * s + ux * right })
  return { length, ux, uz, at }
}

export const drive = span(entrance, turn)
export const descent = span(turn, sand)
export const privateGate = [drive.at(0, 1.3), drive.at(0, 5.55)]

// Intersect the offset lines so the pavement and both boundaries meet at
// the same mitre, including on the inside of the turn.
export function corner(offset: number) {
  const k = offset / (1 + drive.ux * descent.ux + drive.uz * descent.uz)
  return { x: turn.x - (drive.uz + descent.uz) * k, z: turn.z + (drive.ux + descent.ux) * k }
}

// The first and last posts meet the existing baths fence. Recess the sea
// front beside the tower so the shore walk to (-464, 1319) stays outside.
export const lawn = [
  { x: -503.8, z: 1297.2 },
  corner(1.18),
  descent.at(descent.length - 3.8, 1.18),
  { x: -454.7, z: 1317.6 },
  { x: -466, z: 1316.7 },
  { x: -480.2, z: 1329.14 },
]
export const westWall = [
  { x: -471.5, z: 1343.4 },
  { x: -503, z: 1367 },
]
const outline = lawn.flatMap(({ x, z }) => [x, z])

function near(line: Point[], x: number, z: number, width: number) {
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      dx = line[i].x - a.x,
      dz = line[i].z - a.z
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz))
    if ((x - a.x - dx * t) ** 2 + (z - a.z - dz * t) ** 2 <= width * width) return true
  }
  return false
}

export function passageClear(x: number, z: number, pad = 0): boolean {
  if (x < -506 - pad || x > -431 + pad || z < 1248 - pad || z > 1369 + pad) return false
  return (
    near(publicLane, x, z, 2.4 + pad) ||
    near(privateGate, x, z, 0.8 + pad) ||
    near(westWall, x, z, 1 + pad) ||
    inside(x, z, outline) ||
    near(lawn, x, z, 0.8 + pad)
  )
}
