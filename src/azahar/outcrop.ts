import { tri, type P, type Site } from '../heritage/site.ts'
import type { Batch, V } from '../world/batch.ts'
import { sword, limestoneRow } from './leaves.ts'

// The dark formation covers a much wider area than the raised blocks.
// Trace cross sections from the two aerials. The outer part reads as
// broken limestone laid into the timber, nearly flush underfoot.
export const apron = [
  [-27.9, 22.71, -28.074, 22.701],
  [-28.05, 23.06, -28.403, 23.154],
  [-27.97, 23.45, -28.639, 23.45],
  [-27.87, 23.79, -28.88, 23.892],
  [-27.67, 24.13, -29.23, 24.12],
  [-27.37, 24.39, -29.08, 24.48],
  [-27.06, 24.62, -28.62, 25.22],
  [-26.79, 24.78, -28.26, 25.97],
  [-26.54, 24.91, -27.934, 26.108],
  [-26.24, 25.02, -27.376, 26.404],
  [-26, 25.16, -26.998, 26.936],
  [-25.84, 25.32, -26.398, 26.724],
  [-25.8, 25.69, -26.144, 26.428],
  [-25.83, 26.11, -25.966, 26.401],
]

// A few long splits run diagonally across the bend. Stagger their
// junctions so that no continuous line of mortar follows a deck board.
// Indices 0–13 follow the water, 14–27 the path, 28–41 the fractures.
const cuts = [
  [0, 14, 15, 1],
  [1, 15, 16, 28, 2],
  [2, 28, 29, 3],
  [28, 16, 17, 36, 29],
  [3, 29, 4],
  [29, 36, 37, 30, 4],
  [36, 17, 18, 19, 37],
  [4, 30, 31, 5],
  [30, 37, 38, 31],
  [37, 19, 20, 38],
  [5, 31, 32, 6],
  [6, 32, 7],
  [31, 38, 39, 32],
  [38, 20, 21, 22, 39],
  [32, 39, 40, 33, 7],
  [39, 22, 23, 40],
  [7, 33, 8],
  [8, 33, 34, 9],
  [33, 40, 41, 34],
  [40, 23, 24, 41],
  [9, 34, 35, 10],
  [34, 41, 25, 35],
  [41, 24, 25],
  [10, 35, 11],
  [11, 35, 26, 12],
  [35, 25, 26],
  [12, 26, 27, 13],
]

function flagstones(batch: Batch, y: number) {
  const p: P[] = [
    ...apron.map(([x, z]): P => [x, z]),
    ...apron.map(([, , x, z]): P => [x, z]),
    [-28.287, 23.34],
    [-28.406, 23.81],
    [-28.055, 24.257],
    [-28.142, 24.67],
    [-27.68, 24.76],
    [-27.174, 25.442],
    [-26.779, 25.36],
    [-26.156, 25.97],
    [-28.692, 23.93],
    [-28.658, 24.375],
    [-28.314, 24.945],
    [-27.83, 25.605],
    [-27.44, 25.61],
    [-26.726, 26.24],
  ]
  const at = (id: number): V => [p[id][0], y + 0.005, p[id][1]]
  for (let i = 1; i < apron.length; i++) {
    const j = i + apron.length
    batch.quad(at(i - 1), at(j - 1), at(j), at(i), 0x9c917e, 1, 1, 0, limestoneRow)
  }
  for (const [i, ring] of cuts.entries()) {
    let cx = 0,
      cz = 0
    for (const k of ring) {
      cx += p[k][0] / ring.length
      cz += p[k][1] / ring.length
    }
    const phase = i * 2.68
    const tint =
      i === 1 || i === 2
        ? 0xd8c8ae
        : Math.sin(phase) > 0.6
          ? 0xc6b39c
          : Math.sin(phase) < -0.38
            ? 0xa1988b
            : 0xb5a694
    const peak = batch.vertex([cx, y + 0.031 + 0.011 * Math.cos(phase), cz], tint, 0, limestoneRow, 1.11)
    const rim = ring.map((id, k) => {
      const [x, z] = p[id]
      const m = 0.953 + 0.038 * Math.sin(phase * 3.7 + k * 2.1)
      const h = 0.012 + 0.005 * Math.sin(phase + k * 1.43)
      return batch.vertex(
        [cx + (x - cx) * m, y + h, cz + (z - cz) * m],
        tint,
        0,
        limestoneRow,
        0.858 + 0.104 * Math.sin(phase - 1.7 * k),
      )
    })
    for (let k = 0; k < rim.length; k++) batch.triangle(peak, rim[k], rim[(k + 1) % rim.length])
  }
}

// At the far bend the stone follows the water, not the outer curve of
// the boards. Each outline starts at the pool and returns along the walk.
// Fit the broken ledges to the two aerial views. Heights are estimates.
function ledge(m: Batch, y: number, ring: P[], height: number, tint: number, tilt: number) {
  const n = ring.length
  let cx = 0,
    cz = 0
  for (const [x, z] of ring) {
    cx += x / n
    cz += z / n
  }
  const point = (j: number, scale: number, h: number): V => [
    cx + (ring[j][0] - cx) * scale,
    y + h,
    cz + (ring[j][1] - cz) * scale,
  ]
  const foot = ring.map((_, i) => point(i, 0.94, -0.032))
  const stain = ring.map((_, i) =>
    point(i, 1, Math.min(0.08, height * 0.27) * (1 + 0.32 * Math.sin(i * 3.75 + tilt))),
  )
  const shoulder = ring.map((_, i) =>
    point(i, 0.93 + 0.064 * Math.sin(tilt + i * 2.5), height * (0.55 + 0.17 * Math.cos(tilt + i * 1.73))),
  )
  const crown = ring.map((_, i) =>
    point(i, 0.56 + 0.21 * Math.cos(tilt + i * 2.57), height * (0.86 + 0.14 * Math.cos(tilt + (i * 6.28) / n))),
  )
  const top = m.vertex([cx, y + height, cz], tint, 0, limestoneRow)
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    // Damp foot, a broken pale bloom at the drying line, and the
    // sloping split faces above. Keep hard normals at the fractures.
    const light = 0.86 + 0.13 * Math.sin(i * 2.2 + tilt)
    const salt = Math.sin(i * 4.13 + tilt) > 0.15
    m.quad(foot[j], foot[i], stain[i], stain[j], 0x575952, 1, 1, 0, limestoneRow, 0.42, 0.92)
    m.quad(
      stain[j],
      stain[i],
      shoulder[i],
      shoulder[j],
      salt ? 0xb5a999 : tint,
      1,
      1,
      0,
      limestoneRow,
      salt ? 0.87 : 0.45,
      salt ? 0.61 : light,
    )
    m.quad(shoulder[j], shoulder[i], crown[i], crown[j], tint, 1, 1, 0, limestoneRow, light * 0.86, light * 1.14)
    m.triangle(
      top,
      m.vertex(crown[j], tint, 0, limestoneRow, light),
      m.vertex(crown[i], tint, 0, limestoneRow, light * 1.14),
    )
  }
}

export function outcrop(site: Site, y: number) {
  flagstones(site.main, y)
  const stone = (height: number, tint: number, tilt: number, ...ring: P[]) =>
    ledge(site.main, y, ring, height, tint, tilt)
  stone(0.118, 0xb2a394, 1.4, [-27.64, 22.38], [-27.8, 22.79], [-28.07, 22.8], [-28.02, 22.51], [-27.84, 22.33])
  stone(
    0.43,
    0x958e85,
    2.5,
    [-27.76, 22.74],
    [-27.87, 23.22],
    [-28.16, 23.29],
    [-28.3, 23.1],
    [-28.24, 22.83],
    [-28.02, 22.68],
  )
  stone(0.29, 0xaba79e, 0.2, [-27.86, 23.18], [-27.9, 23.52], [-28.01, 23.59], [-28.18, 23.42], [-28.12, 23.17])
  // The narrow nose between the two groups stays nearly flush at the bend.
  stone(0.103, 0x8a8176, 4.6, [-27.9, 23.49], [-27.79, 23.82], [-27.79, 23.835], [-27.926, 23.67], [-28, 23.53])
  stone(0.124, 0xada397, 2, [-27.79, 23.8], [-27.64, 24.04], [-27.51, 24.18], [-27.64, 24.23], [-27.749, 23.92])
  stone(
    0.25,
    0x918c83,
    3.6,
    [-27.55, 24.13],
    [-27.39, 24.31],
    [-27.14, 24.49],
    [-27.29, 24.67],
    [-27.46, 24.52],
    [-27.62, 24.26],
  )
  stone(0.35, 0xa59c8d, 0.6, [-27.19, 24.46], [-26.73, 24.76], [-26.82, 25.12], [-27.03, 25.07], [-27.32, 24.68])
  stone(0.31, 0x8b8985, 2.2, [-26.78, 24.74], [-26.43, 24.9], [-26.29, 25.15], [-26.52, 25.32], [-26.83, 25.1])
  stone(
    0.54,
    0xb1a595,
    5.3,
    [-26.49, 24.87],
    [-25.94, 25.08],
    [-25.78, 25.29],
    [-25.9, 25.57],
    [-26.24, 25.66],
    [-26.48, 25.32],
  )
  stone(
    0.67,
    0x938d81,
    3.3,
    [-27.08, 25.05],
    [-26.77, 24.97],
    [-26.36, 25.18],
    [-26.25, 25.63],
    [-26.63, 25.85],
    [-26.97, 25.62],
  )
  stone(0.37, 0x99978b, 1.8, [-26.33, 25.54], [-25.8, 25.45], [-25.84, 26.09], [-26.14, 26.2], [-26.44, 25.9])
  stone(0.21, 0xb7ab9a, 4.9, [-26.13, 26.13], [-25.84, 26.01], [-25.78, 26.38], [-25.95, 26.44], [-26.16, 26.31])

  // Keep the outer walk and the three vehicle contact discs clear on
  // the tight bend. The pool already has its own continuous barrier.
  for (const [x, z, r] of [
    [-27.88, 22.59, 0.236],
    [-28.06, 22.98, 0.281],
    [-28.035, 23.31, 0.192],
    [-27.93, 23.54, 0.089],
    [-27.743, 23.79, 0.071],
    [-27.651, 24, 0.066],
    [-27.53, 24.26, 0.135],
    [-27.29, 24.48, 0.208],
    [-27.009, 24.74, 0.239],
    [-26.78, 25.03, 0.291],
    [-26.58, 25.46, 0.423],
    [-26.14, 25.27, 0.376],
    [-26.11, 25.81, 0.339],
    [-25.97, 26.21, 0.216],
  ])
    site.solid(x, z, r)

  // Small fractured flakes at the dry foot of the ledges. The two
  // high points form a short arris rather than a conical pebble.
  for (const [x, z, a, r] of [
    [-28.086, 22.705, 0.51, 0.091],
    [-28.014, 22.621, -0.65, 0.053],
    [-27.219, 24.753, 1.02, 0.069],
    [-26.818, 25.715, 0.3, 0.105],
    [-26.683, 25.827, 1.42, 0.083],
    [-26.387, 26.012, 0.63, 0.141],
    [-26.416, 26.144, -0.57, 0.079],
    [-26.17, 26.255, 0.84, 0.072],
  ]) {
    const p = (u: number, d: number, h: number): V => [
      x + r * (u * Math.cos(a) - d * Math.sin(a)),
      y + r * h,
      z + r * (u * Math.sin(a) + d * Math.cos(a)),
    ]
    const l = p(-0.42, 0.09, 0.58),
      t = p(0.28, -0.11, 0.45)
    const b = p(-0.87, -0.34, -0.14),
      c = p(1, -0.51, -0.1),
      d = p(0.52, 0.57, -0.22),
      e = p(-0.99, 0.41, -0.12)
    site.fine.quad(c, b, l, t, 0x968e82, 1, 1, 0, 0, 0.37, 1)
    site.fine.quad(e, d, t, l, 0xb0a79b, 1, 1, 0, 0, 0.34, 0.98)
    tri(site.fine, b, e, l, 0x73695b)
    tri(site.fine, d, c, t, 0x8a8179)
  }

  // Spiky rosettes come out of the joints, getting taller at the
  // planted end. The low fans bend back over the stone.
  for (const [x, z, root, rise, reach, count] of [
    [-28.03, 22.82, 0.21, 0.67, 0.213, 8],
    [-26.55, 25.48, 0.49, 0.95, 0.49, 12],
    [-26.072, 25.6, 0.18, 1.18, 0.335, 13],
    [-27.48, 24.44, 0.052, 0.53, 0.218, 8],
    [-27.71, 24.195, 0.022, 0.316, 0.196, 6],
    [-26.06, 26.08, 0.13, 0.51, 0.207, 6],
  ]) {
    for (let i = 0; i < count; i++) {
      const age = (i + 0.5) / count
      const a = x + 2.4 * i
      const color = age > 0.88 ? 0x838844 : i % 2 ? 0x507741 : 0x547042
      sword(
        site.main,
        [x, y + root, z],
        a,
        reach * (0.34 + 0.66 * age),
        rise * (0.91 + 0.15 * Math.sin(a)),
        rise * (0.12 + 0.77 * age ** 2),
        (age < 0.42 ? 0.056 : 0.086) * rise,
        0.17 * Math.cos(a),
        color,
        1.05,
      )
    }
  }
}
