import { ShapeUtils, Vector2 } from 'three'
import { planter, shade } from './balcony.ts'
import { at, walls, type Side } from '../villas/plan.ts'
import { face, moulding } from '../villas/neighbours.ts'
import type { Batch } from '../world/batch.ts'
import { type Model, storey, windowBay, coping, lime } from './model.ts'

// Third-storey rings adapted from Dirección General del Catastro, INSPIRE
// BuildingPart, 27 Dec 2026 (CC BY 4.0). Cut back to the packed outline.
// First edge of each faces the chapel. Roof colours, panels and shade
// frames from IGN PNOA July 2025. Vent heights and joinery interpreted.
// prettier-ignore
const plates = [
  [-1515.95,883.40,-1510.30,878.43,-1520.25,867.68,-1525.57,872.42,-1523.40,874.85,-1521.16,877.41,-1525.92,881.55,-1523.15,884.69,-1518.53,880.52],
  [-1501.98,878.48,-1496.59,873.63,-1506.71,862.28,-1509.38,864.61,-1511.03,862.74,-1513.89,865.26],
  [-1488.53,873.14,-1483.02,868.19,-1493.29,856.97,-1495.92,859.34,-1497.56,857.49,-1500.42,860.00],
  [-1475.04,867.90,-1469.63,863.09,-1479.84,851.77,-1482.41,853.98,-1484.03,852.17,-1486.89,854.70],
  [-1464.09,859.66,-1458.41,854.41,-1470.38,841.41,-1470.65,841.60,-1470.84,841.41,-1474.01,843.79,-1471.82,846.02,-1474.41,848.39],
  [-1457.55,846.22,-1451.82,841.36,-1463.93,828.14,-1467.12,830.61,-1465.45,832.46,-1468.02,834.78],
  [-1450.79,833.17,-1445.16,828.05,-1457.20,814.83,-1460.43,817.28,-1458.64,819.22,-1461.30,821.51],
  [-1443.74,819.95,-1438.46,815.04,-1440.13,813.22,-1437.34,810.65,-1441.88,805.68,-1443.54,807.16,-1446.98,803.03,-1450.79,806.55,-1451.65,805.63,-1454.46,808.22],
]

export function deck(b: Batch, sides: Side[], y: number, color: number, courts: Side[][] = []) {
  const points = (ring: Side[]) => ring.map((s) => new Vector2(s.x, s.z))
  const indices = sides.concat(...courts).map((s) => b.vertex([s.x, y, s.z], color))
  for (const [a, c, d] of ShapeUtils.triangulateShape(points(sides), courts.map(points)))
    b.triangle(indices[d], indices[c], indices[a])
}

// Only the exposed garden-side spans need a guard. The remaining lengths
// meet the upper storey. Front and side parapets belong to the balconies.
function gardenEdge(m: Model, s: Side, y: number) {
  const i = s.id
  if (
    (i >= 4 && i <= 70) ||
    [82, 84, 86, 88, 98, 100, 110, 112, 122, 132, 134, 144, 146, 156, 158, 168, 170, 176, 178].includes(i)
  )
    return
  const l = [136, 148, 160].includes(i) ? 3.81 : 0
  const r = [96, 108, 120].includes(i) ? 3.13 : s.w
  moulding(m.shell, s, (l + r) / 2, y + 0.48, -0.066, r - l, 0.96, 0.163, lime)
}

function canopy(m: Model, s: Side, y: number, id: number) {
  const l = s.w + 0.41,
    r = s.w + 5.76,
    mid = (l + r) / 2
  const rear = -9,
    front = -3.3,
    center = (rear + front) / 2
  const top = y + 2.56,
    timber = 0x9c8770
  for (const x of [l, r]) {
    for (const d of [front, rear]) moulding(m.shell, s, x, y + 1.26, d, 0.095, 2.52, 0.095, timber)
    moulding(m.shell, s, x, top, center, 0.115, 0.16, front - rear + 0.15, timber)
  }
  for (let j = 0; j <= 5; j++) {
    const d = rear + (j * (front - rear)) / 5
    moulding(m.fine, s, mid, top + 0.1, d, r - l + 0.19, 0.105, 0.09, timber)
  }
  if (id === 0 || id === 3) return
  const shade = id === 1 || id === 2 ? 0xc8c7ba : 0xaebaa3
  const extent = id === 4 ? -0.57 : 1.74
  moulding(
    m.shell,
    s,
    mid,
    top + 0.066,
    (rear + front) / 2 + extent / 2,
    r - l,
    0.04,
    front - rear - Math.abs(extent),
    shade,
  )
}

function services(m: Model, s: Side, y: number, id: number) {
  for (let j = 0; j < 4; j++) {
    const x = s.w * 0.47 + (j % 2) * 0.42,
      d = -3 - j * 3.1
    const [px, , pz] = at(s, x, y, d)
    m.shell.box(px, y + 0.359, pz, 0.42, 0.718, 0.45, 0xdfdcd0, s.ux, s.uz)
    face(m.fine, s, x, y + 0.61, d + 0.231, 0.35, 0.109, 0x484844)
    moulding(m.fine, s, x, y + 0.749, d, 0.52, 0.061, 0.56, coping)
  }
  if (id !== 1) return
  // Split collector bank along the second roof, beside the vent row.
  moulding(m.shell, s, s.w - 1.33, y + 0.105, -8.62, 1.91, 0.21, 10.03, 0x55595b)
  for (let j = 0; j < 10; j++) moulding(m.fine, s, s.w - 1.33, y + 0.233, -4.12 - j, 1.8, 0.051, 0.94, 0x323e4a)
}

export function penthouses(m: Model, sides: Side[], y: number) {
  deck(m.shell, sides, y, 0xc9967b)
  for (const s of sides) gardenEdge(m, s, y)
  for (const [id, p] of plates.entries()) {
    const ring = walls(p, 7),
      front = ring[0],
      top = y + storey
    deck(m.shell, ring, top, id % 2 ? 0x827e78 : 0x827f7c)
    for (const s of ring) {
      const u = s.w / 2
      face(m.shell, s, u, y, 0, s.w, storey + 0.385, lime, 0.79, 0.99)
      // A low white rim around the grey roof and a recessed drip line.
      m.shell.quad(
        at(s, s.w, top, -0.137),
        at(s, 0, top, -0.137),
        at(s, 0, top + 0.385, -0.137),
        at(s, s.w, top + 0.385, -0.137),
        0xd7d5cd,
        1,
        1,
        0,
        0,
        0.59,
        0.91,
      )
      const cap = top + 0.385
      m.shell.quad(
        at(s, 0, cap, 0.025),
        at(s, s.w, cap, 0.025),
        at(s, s.w, cap, -0.155),
        at(s, 0, cap, -0.155),
        coping,
      )
      face(m.fine, s, u, cap - 0.046, 0.025, s.w, 0.046, coping)
      if (s === front) {
        windowBay(m, s, u, y + 0.08, 0.019, 3.82, 2.27, id)
        const reach = [0, 1.22, 1.04, 0, 1.42, 0, 1.29, 0.97][id]
        if (reach) shade(m, s, u - 2.57, u + 2.57, y, reach, id, 0.125)
        else moulding(m.shell, s, u, y + 2.52, 0.154, 4.21, 0.138, 0.36, lime)
      } else if (s.w > 9) {
        const door = s.id === 2 ? 0.27 : 0.72
        windowBay(m, s, s.w * door, y + 0.09, 0.018, 2.83, 2.25, id + 2)
        windowBay(m, s, s.w * (1 - door), y + 1.02, 0.018, 1.66, 1.26, id + 1)
      } else if (s.w > 3.2 && s.uz > 0.35) windowBay(m, s, u, y + 0.93, 0.02, 1.45, 1.41, id + 3)
    }
    if ([0, 2, 4, 6].includes(id)) planter(m, front, 0.72, y, id, 0.66)
    if (id < 7) canopy(m, front, y, id)
    services(m, front, top, id)
  }
}
