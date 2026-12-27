import { arc, Batch, between, mix, sides, smooth, sum, tau } from '../car/geometry.ts'
import type { V } from '../car/geometry.ts'

// Garment patterns in millimetres in the relaxed, straight-limbed bind pose.
// A station specifies height, half width, front/back, dye and fold amplitude.
type Row = [number, number, number, number, number, number?]
const linen = 0xb4ced7,
  light = 0xc7dce1,
  seam = 0x89aab8,
  shade = 0x7998a7
const slate = 0x353c44,
  edge = 0x46505b,
  dark = 0x242a31
const skin = 0xc98964,
  tan = 0xb87553,
  hide = 0x59392c,
  worn = 0x784c36,
  cord = 0x30201d
const mm = (x: number, y: number, z: number): V => [x * 0.001, y * 0.001, z * 0.001]

function cut(b: Batch, rows: Row[], x = 0, power = 0.87, count = 24, shape?: (p: V, u: number, i: number) => V) {
  function point(u: number, i: number, extra = 0): V {
    const [y, width, front, back, , fold = 0] = rows[i]
    const [c, s] = arc(u, power),
      a = tau * u
    const wrinkle =
      fold * (0.57 * Math.sin(5 * a + y * 0.012) + 0.29 * Math.sin(8 * a - y * 0.007) + 0.28 * Math.cos(3 * a))
    const p = mm(
      x + s * (width + extra + wrinkle),
      y + fold * (0.81 * Math.sin(2 * a + 0.018 * y) + 0.3 * s),
      mix(front, back, (1 - c) / 2) - c * (extra + wrinkle),
    )
    return shape ? shape(p, u, i) : p
  }
  const index = (v: number) => Math.round(v * (rows.length - 1))
  b.grid(
    count,
    rows.length - 1,
    (u, v) => point(u, index(v)),
    true,
    (_, v) => rows[index(v)][4],
    true,
  )
  return point
}

export function shirt() {
  const b = new Batch()
  const body = cut(
    b,
    [
      [1036, 141, -101, 106, shade],
      [1067, 158, -113, 118, seam],
      [1077, 171, -124, 130, linen, 5],
      [1093, 169, -123, 128, linen, 7],
      [1110, 160, -117, 120, seam, 8],
      [1123, 166, -124, 123, linen, 8],
      [1153, 159, -118, 118, linen, 6],
      [1177, 153, -114, 111, 0x9dbbc8, 5],
      [1191, 157, -117, 116, linen, 6],
      [1220, 157, -119, 112, linen, 4],
      [1288, 167, -129, 119, linen, 3],
      [1350, 180, -139, 125, linen, 2],
      [1399, 191, -143, 127, linen, 2],
      [1430, 194, -138, 123, linen, 2],
      [1468, 202, -124, 112, light, 2],
      [1498, 200, -104, 100, linen],
      [1523, 176, -83, 86, light],
      [1547, 86, -63, 62, seam],
      [1554, 0, 0, 0, shade],
    ],
    0,
    0.82,
    32,
    ([x, y, z], u, i) => {
      // Tension lines running from the side seams into the waistband.
      const a = tau * u,
        gather = smooth(1.055, 1.096, y) * (1 - smooth(1.17, 1.43, y))
      const drape = 0.005 * Math.sin(9 * a + 7 * y) + 0.003 * Math.sin(13 * a - 21 * y)
      return [
        x + gather * Math.sin(a) * drape,
        y + gather * (0.016 * Math.sin(2 * a + i * 0.46) + 0.009 * Math.cos(4 * a - i * 0.26)),
        z - gather * Math.cos(a) * drape,
      ]
    },
  )
  // Double stitched shoulder yoke, centre box pleat and button stand.
  for (const d of [0, 0.0028]) b.tube((t) => sum(body(0.27 + 0.46 * t, 13, 2), [0, d, 0]), 18, 0.001, seam)
  for (const s of sides) {
    b.grid(
      3,
      5,
      (u, v) => body(0.5 + s * (0.008 + u * 0.012) * (1 - 0.55 * v), 8 + Math.round(v * 5), u > 0.3 ? 4 : 1),
      s > 0,
      (u) => (u < 0.3 ? seam : linen),
    )
  }
  const placket = (u: number, v: number) => body((u - 0.5) * 0.017, 1 + Math.round(v * 12), 2)
  b.grid(4, 12, placket, true, (u) => (u === 1 ? seam : light))
  for (const i of [4, 7, 9.5, 11, 13]) {
    const button = between(body(0, Math.floor(i), 4), body(0, Math.ceil(i), 4), i % 1)
    b.oval(button, [0.005, 0.005, 0.002], 0xf1eddc, 1, 8, 4)
  }
  // Neck inclines forward under the jaw. The open V follows the shirt front.
  cut(
    b,
    [
      [1490, 68, -77, 69, 0x965239],
      [1540, 62, -72, 57, 0xa86447],
      [1587, 54, -79, 39, tan],
      [1648, 55, -82, 48, skin],
      [1660, 0, -20, -20, tan],
    ],
    0,
    1,
    20,
  )
  b.grid(6, 4, (u, v) => body((u - 0.5) * 0.098 * v, 13 + Math.round(4 * v), 4), true, 0xad7051)
  cut(b, [
    [1524, 79, -54, 86, shade],
    [1532, 86, -57, 86, linen],
    [1565, 70, -67, 64, light],
    [1568, 66, -81, 61, linen],
    [1559, 56, -69, 48, seam],
  ])
  for (const s of sides) {
    // Collar points fold away from the neckband onto the lapels.
    const leaf = (u: number, v: number) => {
      const tip = between(mm(s * 72, 1438, -132), mm(s * 6, 1453, -133), u)
      const stand = between(mm(s * 86, 1536, -36), mm(s * 24, 1565, -91), u)
      return sum(between(tip, stand, v), [0, 0, -0.021], Math.sin(Math.PI * v))
    }
    b.grid(5, 8, leaf, [0, 0, -1], (u) => (u === 0 ? 0xe2eaeb : light))
    b.grid(5, 8, leaf, [0, 0, 1], seam)
    b.tube((t) => leaf(t, 0), 5, 0.0015, linen)
  }
  // Patch pocket, folded upper lip and a narrow woven tab.
  const pocket = (u: number, v: number) =>
    sum(body(0.035 + u * 0.075, 10 + Math.round(v * 3), 3), [0, 0.008, 0], (1 - v) * Math.abs(2 * u - 1))
  b.grid(8, 3, pocket, true, (u, v) => (!u || u === 1 || !v ? 0x9abac5 : linen))
  b.tube((t) => pocket(t, 1), 8, 0.002, light)
  b.oval(pocket(0.93, 1), [0.005, 0.006, 0.002], 0x95503e, 0.5, 6, 4)
  return b
}

export function waist() {
  const b = new Batch()
  const strap = cut(
    b,
    [
      [1020, 167, -110, 133, cord],
      [1023, 173, -114, 135, worn],
      [1054, 164, -114, 126, hide],
      [1057, 155, -110, 122, cord],
    ],
    0,
    0.83,
    32,
  )
  for (const u of [0.08, 0.21, 0.38, 0.5, 0.62, 0.79, 0.92]) {
    b.grid(3, 3, (t, v) => strap(u + 0.012 * (t - 0.5), Math.round(v * 3), 2), true, edge)
  }
  b.oval(mm(0, 1039, -115), [0.032, 0.018, 0.004], 0xb6976b, 0.35, 12, 4)
  b.oval(mm(0, 1039, -119), [0.026, 0.013, 0.002], hide, 0.35, 10, 4)
  b.tube((t) => mm(30 * t, 1038, -122), 2, 0.002, 0xe2c286)
  for (const s of sides) {
    const welt = (t: number) => mm(s * (39 + 96 * t), 982 + 6 * t, 138 - 27 * t * t - 10 * t)
    b.tube(welt, 8, 0.005, dark)
    b.tube((t) => sum(welt(t), [0, 0.004, 0]), 8, 0.003, edge)
    b.oval(mm(85 * s, 972, 128), [0.006, 0.006, 0.003], 0x202027, 1, 8, 4)
  }
  return b
}

export function trousers(s: number) {
  const b = new Batch()
  const seat = [
    [849, 180, -105, 112],
    [870, 182, -100, 115],
    [899, 182, -101, 122],
    [933, 183, -107, 137],
    [967, 180, -110, 139],
    [1009, 173, -110, 134],
    [1040, 165, -107, 120],
    [1053, 161, -103, 113],
  ]
  const leg = cut(
    b,
    [
      [92, 35, -42, 44, dark],
      [97, 59, -65, 60, dark],
      [102, 60, -68, 64, edge, 2],
      [123, 59, -67, 63, slate, 3],
      [133, 53, -57, 58, dark, 5],
      [146, 59, -63, 62, edge, 6],
      [171, 54, -56, 59, slate, 4],
      [199, 55, -56, 59, slate, 2],
      [304, 59, -56, 78, slate, 1],
      [382, 65, -60, 91, edge, 2],
      [442, 64, -67, 77, slate, 3],
      [465, 66, -68, 69, edge, 5],
      [485, 63, -64, 63, dark, 6],
      [498, 66, -70, 66, slate, 4],
      [532, 69, -80, 72, edge, 2],
      [572, 71, -78, 76, slate, 3],
      [640, 76, -90, 83, slate, 2],
      [745, 84, -104, 98, edge, 2],
      [810, 88, -106, 109, slate, 3],
      [849, 90, -105, 112, slate, 5],
      [870, 92, -100, 115, slate, 4],
      [899, 94, -101, 122, slate, 3],
      [933, 92, -107, 137, slate],
      [967, 90, -110, 139, slate],
      [1009, 88, -110, 134, slate],
      [1040, 82, -107, 120, slate],
      [1053, 81, -103, 113, dark],
    ],
    94 * s,
    0.89,
    24,
    (p, u, i) => {
      if (i < 19) return p
      // Bring the two leg patterns together along a shared rise. Taper
      // the inseams into the interior rather than adding a separate pelvis.
      const [y, w, f, r] = seat[i - 19]
      const t = ((s * u + 1.125) % 1) / 0.75
      const [c, a] = arc(Math.min(1, t) * 0.5, 0.82)
      const z = t <= 1 ? mix(f, r, (1 - c) / 2) : mix(r, f, (t - 1) * 3)
      const back = smooth(0, 110, z) * (1 - smooth(930, 1040, y))
      const seam = back * 11 * Math.exp(-((a * 5) ** 2))
      return between(p, mm(s * (w * a - 1), y, z - seam), smooth(18, 22, i))
    },
  )
  b.tube((t) => leg(s * 0.25, 2 + Math.round(20 * t), 0.5), 20, 0.0015, dark)
  b.tube((t) => leg(t, 3, 0.4), 20, 0.0013, dark, 4, true)
  return b
}

export function sleeve(s: number) {
  const b = new Batch()
  const sleeve = cut(
    b,
    [
      [1290, 51, -56, 56, shade],
      [1294, 66, -69, 68, seam],
      [1297, 68, -71, 70, light],
      [1321, 70, -71, 73, linen, 1],
      [1324, 69, -70, 71, seam, 1],
      [1331, 67, -67, 71, shade, 2],
      [1344, 72, -76, 74, linen, 5],
      [1363, 69, -70, 73, linen, 4],
      [1398, 74, -76, 78, linen, 3],
      [1449, 77, -81, 81, linen, 2],
      [1488, 69, -76, 73, linen],
      [1517, 49, -61, 60, light],
      [1530, 37, -45, 43, light],
      [1537, 0, 0, 0, linen],
    ],
    192 * s,
    0.94,
    20,
    ([x, y, z]) => {
      const top = smooth(1.455, 1.537, y)
      return [x - s * 0.035 * top, y - 0.022 * top * smooth(0.155, 0.252, Math.abs(x)), z]
    },
  )
  b.tube((t) => sleeve(t, 3, 0.5), 20, 0.0012, seam, 4, true)
  // A single continuous arm. Broader posterior triceps, shallow elbow
  // crease, brachioradialis tapering down into a flat wrist.
  cut(
    b,
    [
      [901, 24, -30, 30, tan],
      [945, 26, -32, 31, skin],
      [984, 29, -34, 33, skin],
      [1046, 38, -44, 40, 0xd5936e],
      [1109, 45, -49, 46, skin],
      [1142, 44, -46, 44, skin],
      [1174, 38, -36, 43, tan],
      [1192, 38, -35, 44, 0xbe7c58],
      [1210, 39, -39, 43, skin],
      [1259, 47, -52, 49, skin],
      [1285, 48, -52, 54, 0xb97853],
      [1297, 49, -51, 56, 0x92543c],
      [1320, 50, -53, 56, tan],
    ],
    192 * s,
    1,
    16,
  )
  return b
}

export function hand(s: number) {
  const b = new Batch(),
    x = 192 * s
  cut(
    b,
    [
      [829, 12, -22, 24, cord],
      [837, 18, -35, 37, hide],
      [854, 22, -42, 40, worn],
      [877, 23, -42, 38, hide],
      [898, 25, -36, 34, hide],
      [918, 25, -33, 32, cord],
    ],
    x,
    0.8,
    16,
  )
  cut(
    b,
    [
      [902, 26, -35, 34, cord],
      [904, 29, -37, 36, worn],
      [922, 29, -36, 36, hide],
      [925, 27, -34, 34, worn],
      [925, 23, -30, 29, cord],
    ],
    x,
    0.89,
    16,
  )
  b.oval(mm(221 * s, 914, -4), [0.003, 0.007, 0.007], 0xb68656, 1, 10, 4)
  for (let i = 0; i < 4; i++) {
    const z = i * 20 - 30,
      length = [71, 77, 70, 57][i],
      r = i === 3 ? 0.0086 : 0.0097
    const finger = (t: number) => mm(x + s * (6 - 4 * t - 31 * t * t), 849 - length * t + 17 * t ** 4, z - t * 3)
    b.tube(finger, 7, r, i === 3 ? hide : worn, 7)
    b.oval(finger(1), [r, r, r], hide, 1, 7, 4)
    b.oval(mm(206 * s, 852, z * 0.89), [0.006, 0.011, 0.008], hide, 1, 7, 4)
    b.oval(mm(214 * s, 871, z * 0.84), [0.0015, 0.004, 0.004], cord, 1, 6, 4)
  }
  const thumb = (t: number) => mm(s * (189 - 26 * t), 887 - 65 * t, -29 - 15 * Math.sin(t * 2.4))
  b.tube(thumb, 6, 0.013, hide, 8)
  b.oval(thumb(1), [0.012, 0.013, 0.012], worn, 1, 8, 4)
  b.tube((t) => mm(s * (210 + 3 * t), 851 + 48 * t, -24), 4, 0.0012, 0xc18e5d)
  return b
}

// Low lace-up driving shoes. Rubber wraps up around the heel. The outsole
// stays flat through the ball then curls up for the last 4 cm of toe.
export function shoe(s: number) {
  const b = new Batch(),
    x = s * 94
  const rows: Row[] = [
    [0, 49, -198, 67, 0x322923],
    [3, 54, -207, 72, 0x433831],
    [7, 55, -210, 73, 0x645242],
    [8, 55, -210, 73, 0xd2c1a5],
    [21, 55, -210, 73, 0xede3cb],
    [24, 54, -208, 72, 0xcdb79d],
    [25, 53, -207, 71, cord],
    [32, 53, -206, 71, hide],
    [48, 52, -196, 68, worn],
    [56, 51, -175, 67, 0x895538],
    [65, 50, -128, 65, hide],
    [83, 47, -88, 61, worn],
    [99, 44, -68, 56, hide],
    [108, 43, -65, 55, cord],
    [111, 38, -60, 54, worn],
    [107, 30, -42, 44, cord],
    [95, 0, 0, 0, cord],
  ]
  function shape(u: number, i: number, offset = 0): V {
    const [y, w, front, back] = rows[i],
      [c, a] = arc(u, 0.74)
    const z = mix(front, back, (1 - c) / 2)
    const side = w * (0.83 + 0.18 * smooth(-35, -123, z) - 0.055 * Math.exp(-(((z + 26) / 34) ** 2))) + offset
    return mm(x + side * a - 5 * s * smooth(-65, -180, z), y + 12 * smooth(-161, -214, z), z - c * offset)
  }
  const row = (v: number) => Math.round(v * (rows.length - 1))
  b.grid(
    28,
    rows.length - 1,
    (u, v) => shape(u, row(v)),
    true,
    (_, v) => rows[row(v)][4],
    true,
  )
  b.grid(28, 1, (u, v) => between(mm(x, 0, -55), shape(u, 0), v), [0, -1, 0], 0x372d27, true)
  // Inset gum tread and flex grooves are visible on the trailing foot.
  for (let i = 0; i < 10; i++) {
    const z = 51 - i * 23,
      width = i < 4 ? 29 : i === 9 ? 36 : 42
    for (const d of sides)
      b.grid(
        2,
        1,
        (u, v) => mm(x + d * (3 + width * u), -0.35, z + 6 * u - 7 * v),
        [0, -1, 0],
        i === 4 ? 0x755544 : 0x534335,
      )
  }
  for (const i of [4, 9]) b.tube((t) => shape(t, i, 0.6), 28, 0.0012, i === 4 ? 0xd5c4ab : 0xb5825e, 4, true)
  b.grid(
    6,
    6,
    (u, v) => shape(0.43 + u * 0.14, 7 + Math.round(v * 6), 2),
    true,
    (_, v) => (v > 0.62 ? 0xad7751 : 0x4d3026),
  )
  for (const d of sides) {
    b.tube((t) => shape(0.5 + d * 0.075, 7 + Math.round(t * 6), 2), 6, 0.0013, 0xb88a60)
    b.tube((t) => shape(d * (0.205 - 0.11 * t), 7 + Math.round(t * 5), 2), 5, 0.0015, cord)
  }
  for (let i = 0; i < 4; i++) {
    const lace = (t: number) => {
      const a = 0.048 * (2 * t - 1)
      return sum(shape(a, 9 + i, 3), [0, 0.003, -0.002], Math.sin(Math.PI * t))
    }
    b.tube(lace, 6, 0.0023, 0xe1ceb0, 5)
    for (const t of [0, 1]) b.oval(lace(t), [0.004, 0.003, 0.003], 0xb9976d, 1, 6, 4)
  }
  return b
}
