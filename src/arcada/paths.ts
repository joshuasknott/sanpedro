import { Group, ShapeUtils, Vector2 } from 'three'
import { bounds, nearPolygon } from '../trees/siting.ts'
import type { Assets } from '../world/assets.ts'
import { Batch, colorMaterial, type V } from '../world/batch.ts'
import { trimLocalBatch } from '../world/localBatch.ts'
import { CELLS, FaceIndex, kerb, TILE } from '../world/surface.ts'

// Las Adelfas de Guadalmina, DGC lot 349. Obra derivada de PNOA MA,
// July 2025, CC BY 4.0 scne.es. The pale slabs, clay bands and grey lane
// tones are estimates. Fit the portions hidden by trees to the game walls.
// The lane and apron run just into the pavement so the actual back edge
// of the walk can trim them. The pools already have stone surrounds.
const clay = 0xf1d2b3,
  brick = 0xc48e69,
  cream = 0xfffcf4,
  lane = 0xb0b9c1,
  apron = 0xeae6de

type Panel = [color: number, angle: number, ring: number[]]

// The parking stripes occupy the same surface as the bays. Split the row at
// the painted lines instead of drawing coplanar decals over a second mesh.
const bays: Panel[] = []
function row(x: number, z: number, xx: number, zz: number, dx: number, dz: number, count: number) {
  const at = (t: number) => [x + ((xx - x) * t) / count, z + ((zz - z) * t) / count]
  const end = (t: number) => {
    const [a, b] = at(t)
    return [a + dx, b + dz]
  }
  const strip = (a: number, b: number, color: number) =>
    bays.push([color, -0.39, [...at(a), ...at(b), ...end(b), ...end(a)]])
  let start = 0
  for (let i = 1; i < count; i++) {
    strip(start, i - 0.019, lane)
    strip(i - 0.019, i + 0.019, 0xf8f5e8)
    start = i + 0.019
  }
  return [x, z, ...end(0), ...end(start), ...at(start), xx, zz]
}

// The pool-side spur faces a guarded loggia. Its end is obscured in
// the aerial. Fit an open turning space between the beds and lay a
// flush 175 mm brick course around it. The contours wind in opposite
// directions so the course opens at the neck, closed by one cross strip.
const rim = [
  -1536.329, 845.003, -1536.633, 844.151, -1537.718, 843.638, -1538.57, 843.942, -1539.238, 845.352, -1538.995,
  846.031, -1537.675, 846.656, -1536.996, 846.413,
]
const turningStone = [
  -1537.123, 846.273, -1537.666, 846.467, -1538.854, 845.904, -1539.048, 845.361, -1538.443, 844.083, -1537.727,
  843.827, -1536.774, 844.278, -1536.518, 844.994,
]

// Finish, bearing of the courses, boundary in world metres. Adjacent
// panels share their cut edges, including both sides of the crossing.
const panels: Panel[] = [
  // Terracotta crossing and branch through the Calle 17 court.
  [
    clay,
    -0.45,
    [
      -1462.8, 799.63, -1462.16, 800.97, -1446.49, 793.39, -1443.56, 796.75, -1442.4, 795.73, -1445.04, 792.69,
      -1424.79, 782.9, -1425.43, 781.56,
    ],
  ],
  // Pale surround, widened where it meets the modelled timber door.
  [
    cream,
    -0.45,
    [
      -1462.37, 801, -1461.52, 803.32, -1458.92, 805.04, -1451.43, 801.59, -1439.18, 795.6, -1432.5, 792.11,
      -1432.34, 787.05, -1428.47, 785.18, -1424.6, 783.31, -1424.79, 782.9, -1445.04, 792.69, -1442.4, 795.73,
      -1443.56, 796.75, -1446.49, 793.39, -1462.16, 800.97, -1462.8, 799.63, -1425.43, 781.56, -1425.64, 781.17,
      -1428.47, 782.54, -1432.25, 784.36, -1432.15, 781.34, -1435.03, 783.45, -1435.4, 783.67, -1437.07, 782.53,
      -1437.3, 781.94, -1439.41, 780.49, -1441.59, 783.68, -1439.48, 785.12, -1438.84, 785.12, -1438.39, 785.43,
      -1441.26, 787.12, -1444.3, 787.94, -1463.83, 797,
    ],
  ],
  // North and south legs of the recessed lane.
  [lane, 1.59, [-1427.71, 757, -1431.7, 757, -1432.15, 781.34, -1432.25, 784.36, -1428.47, 782.54]],
  [
    lane,
    1.59,
    [
      -1432.5, 796.28, -1436.36, 802.65, -1433.29, 805.94, -1428.92, 800.24, -1428.74, 795, -1428.47, 785.18,
      -1432.34, 787.05, -1432.5, 792.11,
    ],
  ],
  // A pale sill across the end of the service lane. Fit it to the solid
  // return of the south block, leaving the same 2 mm gap as the steps.
  [apron, 0.82, [-1436.36, 802.65, -1433.29, 805.94, -1434.373, 806.952, -1437.446, 803.665]],
  // Northern parking court. Leave the planted islands and the adjacent service block clear.
  [
    lane,
    -0.39,
    [
      ...row(-1493.06, 771.33, -1483.11, 765.74, 3.41, 2.72, 4),
      -1480.49,
      768.7,
      -1478.81,
      766.78,
      ...row(-1479.25, 764.48, -1453.16, 754.77, 3.33, 2.44, 10),
      -1451.62,
      757.3,
      ...row(-1441.45, 752.24, -1430.4, 745.33, 1.64, 2.73, 5),
      -1426.43,
      745.04,
      -1427.71,
      757,
      -1431.7,
      757,
      -1438.21,
      756.86,
      -1441.4,
      760.12,
      -1451.21,
      763.87,
      -1450.31,
      765.81,
      -1452.53,
      766.83,
      -1453.32,
      765.12,
      -1458.49,
      769.7,
      -1461.4,
      770.83,
      -1456.07,
      774.72,
      -1457.52,
      776.69,
      -1464.09,
      771.88,
      -1470.36,
      774.32,
      -1476.12,
      774.12,
      -1491.84,
      778.43,
    ],
  ],
  ...bays,
  // Access along the north parcel seam, then the west parking court.
  // Fit the short landings under the new concrete entrance canopies.
  [
    lane,
    -0.43,
    [
      -1556.53, 813.87, -1551.64, 810.81, -1544.34, 807.61, -1543.38, 809.77, -1541.15, 808.78, -1542.11, 806.63,
      -1533.8, 802.98, -1518.56, 797.1, -1512.1, 793.81, -1511.45, 795.22, -1509.23, 794.2, -1509.92, 792.7,
      -1501.4, 788.36, -1495.47, 786.14, -1495.88, 786.74, -1489.27, 791.18, -1487.91, 789.15, -1493.5, 785.4,
      -1481.89, 780.72, -1480.28, 778.87, -1479.81, 780.01, -1477.55, 779.08, -1478.48, 776.82, -1476.12, 774.12,
      -1491.84, 778.43, -1491.96, 779.06, -1565.02, 812.86,
    ],
  ],
  [
    lane,
    1.63,
    [
      -1565.02, 812.86, -1570.51, 910.58, -1556.96, 905.23, -1554.45, 902.36, -1542.71, 897.81, -1540.19, 893.67,
      -1544, 893.09, -1552.14, 900.59, -1558.61, 899.9, -1564.65, 895.4, -1563.42, 862.54, -1561.38, 859.26,
      -1557.32, 861.97, -1555.96, 859.94, -1560.09, 857.19, -1559.3, 855.92, -1557.51, 850.96, -1561.32, 847.15,
      -1560.38, 830.86, -1562.05, 822.55, -1559.69, 817.7, -1554.08, 821.5, -1552.71, 819.48, -1558.31, 815.68,
      -1556.53, 813.87,
    ],
  ],
  // South apron behind the pavement opposite Calle 16.
  [apron, -0.36, [-1482.82, 881.5, -1465.33, 874.89, -1463.71, 879.49, -1481.47, 886.26]],
  // PNOA shows the south walk turning under the trees to the west
  // court. Tuck its pale return between the carob and the palm.
  [
    cream,
    -0.36,
    [
      -1537.43, 893.72, -1540.19, 893.67, -1541.45, 895.74, -1538.35, 895.19, -1536.65, 895.24, -1535.94, 894.58,
      -1535.87, 893.8,
    ],
  ],
  [cream, 0.442, turningStone],
  [brick, 0.442, [...rim, ...turningStone]],
  [brick, 0.442, [...rim.slice(-2), ...rim.slice(0, 2), ...turningStone.slice(-2), ...turningStone.slice(0, 2)]],
  // Garden paths, including eight returns to the stepped wing. Keep the
  // visible junctions. Under the roof shadows fit each landing square
  // to its door, 1.56 m wide and 1.20 m deep, stopping 2 mm short of
  // the wall to accommodate rounding of the mapped corners.
  [
    clay,
    -0.42,
    [
      -1460.76, 804.66, -1476.65, 829.69, -1483.14, 839.72, -1495.56, 847.26, -1510.45, 853.48, -1524.72, 858.88,
      -1534.12, 862.6, -1533.69, 846.25, -1536.329, 845.003, -1536.996, 846.413, -1535.27, 847.23, -1535.71, 863.68,
      -1537.43, 893.72, -1535.87, 893.8, -1534.26, 865.67, -1525.887, 871.095, -1525.09, 871.989, -1523.925,
      870.952, -1524.722, 870.057, -1533.75, 864.04, -1524.52, 860.39, -1516.679, 866.114, -1515.886, 867.012,
      -1514.716, 865.981, -1515.508, 865.082, -1523.04, 859.82, -1509.91, 854.84, -1508.81, 854.38, -1503.055,
      860.688, -1502.267, 861.591, -1501.091, 860.566, -1501.879, 859.663, -1507.33, 853.77, -1495.44, 848.81,
      -1489.473, 855.37, -1488.68, 856.268, -1487.51, 855.237, -1488.303, 854.338, -1494.06, 848.07, -1482.76,
      841.21, -1477.043, 847.533, -1476.259, 848.439, -1475.079, 847.418, -1475.863, 846.512, -1481.67, 840.16,
      -1475.89, 831.22, -1471.733, 834.512, -1470.93, 835.401, -1469.772, 834.356, -1470.575, 833.467, -1475.09,
      829.99, -1467.07, 817.38, -1464.922, 821.188, -1464.097, 822.056, -1462.966, 820.981, -1463.791, 820.113,
      -1466.32, 816.2, -1459.81, 805.92, -1458.173, 807.889, -1457.359, 808.768, -1456.214, 807.709, -1457.028,
      806.829, -1458.79, 804.98, -1458.92, 805.04, -1461.52, 803.32, -1462.37, 801, -1462.74, 801.22,
    ],
  ],
]

const paths = panels.map(([color, angle, ring]) => ({
  color,
  ring,
  c: Math.cos(angle),
  s: Math.sin(angle),
  ...bounds(ring),
}))

export function inArcadaPath(x: number, z: number, r = 0) {
  if (x < -1571 - r || x > -1424 + r || z < 745 - r || z > 911 + r) return false
  return paths.some(
    (p) =>
      x >= p.west - r && x <= p.east + r && z >= p.north - r && z <= p.south + r && nearPolygon(x, z, p.ring, r),
  )
}

// Cut the ground face against one edge of a counter-clockwise plan
// triangle. Interpolate the original height as well as the two map axes.
function cut(face: V[], a: Vector2, b: Vector2) {
  if (!face.length) return face
  const dx = b.x - a.x,
    dz = b.y - a.y
  const result: V[] = []
  let p = face[face.length - 1]
  let d = dx * (p[2] - a.y) - dz * (p[0] - a.x)
  for (const q of face) {
    const e = dx * (q[2] - a.y) - dz * (q[0] - a.x)
    if (d * e < 0) {
      const t = d / (d - e)
      result.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), p[2] + t * (q[2] - p[2])])
    }
    if (e >= 0) result.push(q)
    d = e
    p = q
  }
  return result
}

function lay(batch: Batch, { color, c, s }: (typeof paths)[number], poly: V[], pitch: number) {
  // At world scale two cuts can coincide after conversion to float32.
  // Reject slivers at that precision, before adding any unused vertices.
  for (const p of poly) {
    p[0] = Math.fround(p[0])
    p[2] = Math.fround(p[2])
  }
  function add(p: V) {
    const x = p[0] + 1462.9,
      z = p[2] - 800.5
    return batch.vertex(p, color, (c * x + s * z) / pitch, (c * z - s * x) / pitch)
  }
  let first: number | undefined, last: number | undefined
  const a = poly[0]
  for (let i = 2; i < poly.length; i++) {
    const b = poly[i - 1],
      d = poly[i]
    if ((b[0] - a[0]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[0] - a[0]) >= -1e-5) {
      last = undefined
      continue
    }
    first ??= add(a)
    const side = last ?? add(b)
    last = add(d)
    batch.triangle(first, side, last)
  }
}

export function createArcadaPaths({ ground, streets, textures }: Assets) {
  const root = new Group()
  root.name = 'Las Adelfas · accesos y senderos'
  root.visible = false
  const batch = new Batch()
  const faces = new FaceIndex(ground)
  for (const panel of paths) {
    const { color, ring } = panel
    const contour: Vector2[] = []
    for (let i = 0; i < ring.length; i += 2) contour.push(new Vector2(ring[i], ring[i + 1]))
    const pieces = ShapeUtils.triangulateShape(contour, []).map(([i, j, k]) => {
      const a = contour[i],
        b = contour[j],
        d = contour[k]
      return {
        a,
        b,
        d,
        west: Math.min(a.x, b.x, d.x),
        east: Math.max(a.x, b.x, d.x),
        north: Math.min(a.y, b.y, d.y),
        south: Math.max(a.y, b.y, d.y),
      }
    })
    const pitch = color === lane ? 2.64 : color === clay ? 1.48 : 1.98
    for (let j = Math.floor(panel.north / 10); j <= Math.floor(panel.south / 10); j++)
      for (let i = Math.floor(panel.west / 10); i <= Math.floor(panel.east / 10); i++) {
        const tx = Math.floor(i / CELLS),
          tz = Math.floor(j / CELLS)
        const ids = faces.at(tx, tz)
        if (!ids) continue
        const cell = (j - tz * CELLS) * CELLS + i - tx * CELLS
        function vertex(offset: number): V {
          const x = tx * TILE + ground[offset] / 20,
            z = tz * TILE + ground[offset + 1] / 20
          return [x, streets.height(x, z) + kerb(0) + 0.006, z]
        }
        for (let f = ids[cell]; f < ids[cell + 1]; f += 3) {
          // Project only onto the uncovered soil, never onto paving,
          // a cycle lane or a vertical kerb.
          if (ground[ids[f] + 2] !== 0) continue
          const face = [vertex(ids[f]), vertex(ids[f + 1]), vertex(ids[f + 2])]
          const [u, v, w] = face
          const west = Math.min(u[0], v[0], w[0]),
            east = Math.max(u[0], v[0], w[0])
          const north = Math.min(u[2], v[2], w[2]),
            south = Math.max(u[2], v[2], w[2])
          for (const p of pieces) {
            if (p.west > east || p.east < west || p.north > south || p.south < north) continue
            const poly = cut(cut(cut(face, p.a, p.b), p.b, p.d), p.d, p.a)
            if (poly.length < 3) continue
            lay(batch, panel, poly, pitch)
          }
        }
      }
  }
  const material = colorMaterial(textures.stone)
  material.color.setRGB(2.26, 2.34, 2.46)
  material.polygonOffset = true
  material.polygonOffsetFactor = -1
  material.polygonOffsetUnits = -1
  const mesh = batch.addTo(root, material)
  if (mesh) trimLocalBatch(mesh)
  function update(x: number, z: number, _time: number, range: number) {
    root.visible = (x + 1498) ** 2 + (z - 826) ** 2 < (range + 113) ** 2
  }
  return { root, solids: [], update }
}
