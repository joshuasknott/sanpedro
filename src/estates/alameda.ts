import { ShapeUtils, Vector2 } from 'three'
import type { V } from '../world/batch.ts'
import { clip } from '../world/clip.ts'
import type { Streets } from '../world/town.ts'
import { finish, type Work } from './finishes.ts'
import type { Solid } from './layout.ts'

// Calle 13, DGC lot 535. IGN PNOA MA, July 2025, CC BY 4.0 scne.es.
// Start at the recessed gate. Follow the lawn, the precise DGC returns
// and the eastern spur. Infer the turns in shadow and the edging finish.
const west = [
  -1043.42464, 1498.591525, -1041.4, 1499.88, -1039.24, 1501, -1035.8, 1502.36, -1033.08, 1503.88, -1030.84,
  1505.64, -1029.32, 1507.48, -1028.28, 1509.48, -1027.24, 1511.88, -1026.84, 1513.48, -1027.24, 1515.16, -1028.04,
  1517.16, -1029.24, 1518.68, -1031.08, 1520.12, -1033.48, 1521.24, -1038.76, 1522.92, -1039.08, 1523.64, -1035.72,
  1535.65, -1035.2, 1535.25, -1028.2, 1532.7, -1024.75, 1542.1,
]
const east = [
  -1016.65, 1539.1, -1018.35, 1534.4, -1019.3, 1534.75, -1021.25, 1529.45, -1013.45, 1526.6, -1012.9, 1528.25,
  -1011.15, 1527.6, -1007.55, 1537.35, -1005.8, 1536.7, -1004.405, 1540.5025, -1002.04, 1538.12, -999.64, 1536.84,
  -997.96, 1536.28, -998.76, 1533.96, -1000.2, 1531.56, -1002.04, 1530.28, -1004.52, 1528.76, -1006.36, 1526.76,
  -1008.12, 1524.04, -1009.72, 1520.12, -1010.92, 1518.04, -1012.76, 1516.52, -1014.12, 1516.6, -1014.6, 1518.68,
  -1015.88, 1519.56, -1017.64, 1520.04, -1019.56, 1519.32, -1020.84, 1518.12, -1022.28, 1516.04, -1023.4, 1515.08,
  -1023.56, 1512.28, -1024.12, 1510.28, -1025.24, 1507.8, -1026.84, 1505.16, -1029.16, 1502.84, -1032.12, 1500.76,
  -1035.08, 1499.08, -1038.6, 1497.56, -1039.88, 1496.48, -1041.41536, 1495.508475,
]
const bed = [-1025.678, 1533.162, -1022.269, 1531.916, -1019.999, 1538.124, -1023.409, 1539.371]

// Split at the two deep corners of the entrance so the ground-cover
// and footstep masks leave the central tree bed open.
export const alamedaRings: number[][] = [
  [...west, ...bed.slice(-2), ...bed.slice(0, -2), ...east],
  [...west.slice(-2), ...east.slice(0, 2), ...bed.slice(4)],
]

export const alamedaSolids: Solid[] = []

// Project the same half-bond across the fan and the narrow returns.
// Use the axis of the west wing so cuts run parallel to the thresholds.
const angle = Math.atan2(-2.55, 7),
  c = Math.cos(angle),
  s = Math.sin(angle)
function local(ring: number[]) {
  const points: Vector2[] = []
  for (let i = 0; i < ring.length; i += 2) {
    const x = ring[i] + 1028,
      z = ring[i + 1] - 1532
    points.push(new Vector2(c * x + s * z, c * z - s * x))
  }
  return points
}
const world = (u: number, v: number) => ({ x: -1028 + c * u - s * v, z: 1532 + s * u + c * v })
function inset(ring: Vector2[], width: number) {
  const normals = ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length]
    return new Vector2(b.y - a.y, a.x - b.x).normalize()
  })
  return ring.map((a, i) => {
    const n = normals[i],
      back = normals[(i + ring.length - 1) % ring.length]
    return a.clone().addScaledVector(n.clone().add(back), width / (1 + n.dot(back)))
  })
}

const rim = local([...west, ...east]),
  soil = local(bed)
const edging = inset(rim, 0.16)
const inner = inset(soil, -0.22)
// Mitre the border before cutting it into panels. Earcut takes the bed as a hole.
const vertices = [...edging, ...soil]
const panels = ShapeUtils.triangulateShape(edging, [soil])

for (const [i, a] of soil.entries()) {
  const b = soil[(i + 1) % soil.length]
  const n = Math.ceil(a.distanceTo(b) / 0.36)
  for (let k = 0; k < n; k++) {
    const outer = a.clone().lerp(b, k / n)
    const inset = inner[i].clone().lerp(inner[(i + 1) % inner.length], k / n)
    const q = outer.lerp(inset, 0.5)
    alamedaSolids.push({ ...world(q.x, q.y), r: 0.21 })
  }
}

// Cut the paving and its vertical skirts on the same 4 × 2.4 m grid. Each
// panel spans six complete courses inside the padded strip of the atlas.
const width = 4,
  depth = 2.4
const point = (p: Vector2, h = 0): V => [p.x, h, p.y]
function grid(face: V[], emit: (cut: V[], z: number) => void) {
  const xs = face.map((a) => Math.floor(a[0] / width)),
    zs = face.map((a) => Math.floor(a[2] / depth))
  for (let i = Math.min(...xs); i <= Math.max(...xs); i++) {
    for (let j = Math.min(...zs); j <= Math.max(...zs); j++) {
      const x = i * width,
        z = j * depth
      const cut = clip(face, [x, z, x + width, z, x + width, z + depth, x, z + depth])
      if (cut.length >= 3) emit(cut, z)
    }
  }
}

function top(streets: Streets, [u, h, v]: V): V {
  const { x, z } = world(u, v)
  const y = streets.index ? streets.surface(x, z) : streets.height(x, z) + 0.135
  return [x, y + 0.044 + h, z]
}

// Keep the clipping grid and the triangle fans identical for tyre contact.
export function alamedaPaving(
  streets: Streets,
  emit: (points: V[], cut: V[], z: number, color: number, pavers: boolean) => void,
  skirts = false,
) {
  function pave(face: V[], color: number, pavers = false) {
    grid(face, (cut, z) =>
      emit(
        cut.map((p) => top(streets, p)),
        cut,
        z,
        color,
        pavers,
      ),
    )
  }
  for (const [a, b, last] of panels)
    pave([point(vertices[last]), point(vertices[b]), point(vertices[a])], 0xeee4d4, true)
  for (const [i, a] of rim.entries()) {
    const j = (i + 1) % rim.length,
      b = rim[j]
    pave([point(a), point(b), point(edging[j]), point(edging[i])], 0xf2e9d8)
    if (skirts) pave([point(a, -0.14), point(b, -0.14), point(b), point(a)], 0xb0a38f)
  }
}

export function alameda(streets: Streets, m: Work, fine: boolean) {
  if (!fine) {
    alamedaPaving(
      streets,
      (points, cut, z, color, pavers) => {
        const indices = cut.map((p, i) =>
          m.vertex(
            points[i],
            color,
            pavers ? p[0] / width : 0,
            pavers ? (finish.pavers + (16 + 40 * (p[2] - z)) / 128) / 11 : 20 / 1408,
          ),
        )
        for (let i = 2; i < indices.length; i++) m.triangle(indices[0], indices[i - 1], indices[i])
      },
      true,
    )
  }

  // A low stone surround set just inside the tree pocket, leaving a
  // continuous paved walk along the sills of both wings.
  for (const [i, a] of soil.entries()) {
    const j = (i + 1) % soil.length,
      b = soil[j]
    const p = inner[i],
      q = inner[j]
    const n = Math.round(a.distanceTo(b) / 1.15)
    for (let k = 0; k < n; k++) {
      const v = (left: Vector2, right: Vector2, t: number, h: number) =>
        top(streets, point(left.clone().lerp(right, t), h))
      const at = (t: number, h: number) => v(a, b, t, h),
        back = (t: number, h: number) => v(p, q, t, h)
      const l = k / n,
        r = (k + 1) / n
      if (!fine) {
        m.course(
          at(r, -0.08),
          at(l, -0.08),
          at(l, 0.34),
          at(r, 0.34),
          0xdacbbc,
          finish.stone,
          0.38,
          k * 0.38,
          30,
          41,
          0.64,
        )
        m.quad(back(l, -0.08), back(r, -0.08), back(r, 0.34), back(l, 0.34), 0xa7997f)
        m.quad(at(r, 0.34), at(l, 0.34), back(l, 0.34), back(r, 0.34), 0xefe2cb)
      } else {
        m.quad(at(r, 0.345), at(r - 0.015 / n, 0.345), back(r - 0.015 / n, 0.345), back(r, 0.345), 0xb4a58e)
      }
    }
  }
}
