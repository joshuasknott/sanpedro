import * as THREE from 'three'
import { Place, frame, point, polar, type Plan } from './model.ts'
import { TAU } from '../math.ts'
import { basin, crown, ellipse, jet, lineSolids, row } from './fountains.ts'
import {
  channel,
  eastLobe,
  elbow,
  head,
  lobes,
  mirror,
  northPool,
  rillEast,
  rillWest,
  steps,
  terrace,
} from './plans.ts'

// Only the water gardens. The bridges, their foundations and the lamps are
// supplied by landmarks. The jets are grouped in the open spaces between piers.
export function waterGardens(s: Place) {
  const [high, west, low] = lobes.map((p) => basin(s, p, 0.113, 0.205, 0x48aca0))
  crown(s, high, -83.1, -217.6, 2.75, 1.76, 7)
  jet(s, high, [-89.3, -217], [-89.2, -216.9], 1.17, 0.093)
  row(s, high, [-77.8, -214], [-70.6, -217.1], 5, 1.46, 0.34, 0.63)
  jet(s, west, [-95.2, -205.2], [-95, -205.1], 1.15, 0.084)
  crown(s, low, -90.7, -196.1, 2.78, 2.52, 8)
  crown(s, low, -68.3, -211.1, 3.1, 1.96, 8)
  row(s, low, [-84.1, -201.4], [-74.5, -202.6], 6, 1.86, 0.19, 1.37)
  for (const [x, z, r] of [
    [-83, -217.4, 4.19],
    [-88.4, -217, 2.43],
    [-95.1, -204, 3.69],
    [-90.6, -196.5, 4],
    [-89.2, -202.1, 3.18],
    [-84, -199.4, 2.9],
    [-77.1, -202.2, 4.1],
    [-68.5, -211.7, 5.55],
  ])
    s.solid(x, z, r)
  lineSolids(s, [-82.3, -211.9], [-70.2, -215.5], 3.38)
  lineSolids(s, [-68, -219.6], [-66.7, -210.6], 2.53)
  const [a, b] = channel.map((p) => basin(s, p, 0.13, 0.22, 0x40a9a2))
  crown(s, a, -62.9, -235.8, 3.35, 1.86, 8)
  crown(s, b, -59.4, -219.1, 3.66, 2.9, 10)
  jet(s, b, [-61.2, -212.3], [-61, -212.1], 1.85, 0.082)
  lineSolids(s, [-63.5, -235.9], [-59.1, -218.6], 4.92)
  s.solid(-61.2, -212.6, 2.68)
  const east = basin(s, eastLobe[0], 0.116, 0.195, 0x4bada5)
  crown(s, east, -53.7, -232.1, 2.28, 1.77, 6)
  jet(s, east, [-54, -243], [-53.8, -242.9], 2.05, 0.102)
  s.solid(-53.8, -243, 3.35)
  s.solid(-54.6, -237.1, 4.19)
  s.solid(-54.1, -231.6, 3.9)
  const north = basin(s, northPool[0], 0.144, 0.29)
  row(s, north, [-74.36, -272.6], [-71.34, -260.6], 7, 1.43, 2.8, -0.72)
  row(s, north, [-69.14, -274.9], [-66.42, -264.61], 7, 1.65, -2.4, 0.57)
  lineSolids(s, [-72.32, -273.23], [-69.38, -263.38], 4.82)
}

export function stairPools(s: Place) {
  const upper = basin(s, head[0], 0.23, 0.18)
  jet(s, upper, [-9, -295], [-8.76, -294.53], 1.21, 0.07)
  const [a, b] = steps.map((p) => basin(s, p, 0.115, 0.174, 0x339da0))
  row(s, a, [-8.37, -290.47], [-3, -282.63], 6, 0.98, 1.05, -0.75)
  row(s, b, [-0.8, -279.1], [3.4, -274.32], 5, 1.3, 1.18, -0.79)
  lineSolids(s, [-9.4, -294.34], [-5.36, -287.66], 3.01)
  lineSolids(s, [-4.75, -286.75], [2.54, -276.7], 3.52)
  s.solid(5.5, -276.2, 2.24)
}

export function eastCascade(s: Place) {
  const y = basin(s, terrace[0], 0.162, 0.31, 0x409d98)
  basin(s, rillWest[0], 0.34, 0.173)
  basin(s, rillEast[0], 0.33, 0.18)
  row(s, y, [149, -398.64], [194.36, -425.4], 18, 1.46, 0.65, 0.92)
  lineSolids(s, [145.9, -397.9], [160.6, -407.3], 2.06)
  lineSolids(s, [161.8, -407.93], [176.37, -415.78], 3.22)
  lineSolids(s, [178.1, -416.5], [194.1, -425.1], 4.5)
  lineSolids(s, [144.2, -398.53], [179.51, -422.27], 0.85)
}

export function westCascade(s: Place) {
  const y = basin(s, mirror[0], 0.17, 0.26, 0x489da0)
  row(s, y, [-440.43, 49.23], [-404.61, 22.4], 15, 1.29, 0.7, 0.97)
  lineSolids(s, [-441, 50.1], [-404.2, 22.52], 1.7)
  const lower = basin(s, elbow[0], 0.135, 0.235)
  crown(s, lower, -473.6, 87.3, 2.3, 1.38, 7)
  lineSolids(s, [-478.6, 83.4], [-473.77, 87.91], 3)
  lineSolids(s, [-471.59, 88.3], [-450.06, 73.04], 1.16)
}

// The scroll on Pedro Gil is visible in plan from the west approach.
// Keep the inner band continuous and drop the outside faces into the turf.
export function pedroGil(s: Place) {
  const x = -502.32,
    z = 120.15
  const curve = new THREE.CatmullRomCurve3(
    [
      [-534.6, 107.8],
      [-529.9, 106.92],
      [-519.5, 99.4],
      [-510.3, 97.65],
      [-501, 101.25],
      [-493.34, 110.38],
      [-491.63, 120.7],
      [-495, 127.95],
      [-503.4, 130.34],
      [-509.2, 126.3],
      [-509.3, 119.67],
      [-505.62, 116.54],
    ].map(([u, v]) => new THREE.Vector3(u, 0, v)),
  )
  const at = (t: number, r: number, h: number) => {
    const p = curve.getPointAt(t),
      n = curve.getTangentAt(t)
    const uv: Plan = [p.x - n.z * r, p.z + n.x * r]
    return s.surface(uv, h)
  }
  const profile = (t: number) => {
    const w = 1.85 - 0.69 * t
    return [
      at(t, -w, -0.14),
      at(t, -w, 0.13),
      at(t, -w + 0.17, 0.14),
      at(t, w - 0.17, 0.14),
      at(t, w, 0.13),
      at(t, w, -0.14),
    ]
  }
  let a = profile(0)
  for (let i = 1; i <= 64; i++) {
    const b = profile(i / 64)
    for (let j = 0; j < 5; j++) {
      s.stone.quad(a[j], b[j], b[j + 1], a[j + 1], j === 2 ? (i % 2 ? 0xdacdb3 : 0xd5c7ad) : 0xad9073)
    }
    if (i === 1) s.stone.quad(a[0], a[1], a[4], a[5], 0xad9073)
    a = b
  }
  const y = basin(s, ellipse(x, z, 4.91, 36), 0.22, 0.35, 0x74b8bf)
  for (let i = 0; i < 12; i++) {
    const t = (i * TAU) / 12
    jet(s, y, polar(x, z, 3.94, t), polar(x, z, 1.21, t), 1.83 + 0.26 * (i % 2))
  }
  // The 2022 renovation provided a 25 m flagstaff. Fold a single surface
  // into wind-filled pleats with a taut hoist and drooping, loose fly.
  const { stone, near } = s
  const top = s.floor(x, z) + 25
  stone.cylinder(x, y - 0.24, z, 0.88, 0.76, 0.54, 24, 0xd4c6aa)
  stone.cylinder(x, y + 0.295, z, 0.633, 0.622, 0.095, 20, 0x847a68)
  stone.cylinder(x, y + 0.387, z, 0.198, 0.092, top - y - 0.387, 12, 0xd2d5d1)
  stone.oval([x, top + 0.054, z], 0.145, 0.13, 0.145, 0xbd9e60, 10)
  const cloth = frame(x, z, -0.53)
  const fold = (u: number, v: number) => {
    const t = 14 * u - 2.04 * v
    const depth = u * (0.83 * Math.sin(t) + 0.225 * Math.cos(t * 1.63))
    const drop = 0.78 * u + u * (0.193 * Math.cos(t * 0.8) + 0.38 * Math.sin(5.72 * u))
    return point(cloth(0.094 + u * (5.43 - 0.34 * v), depth), top - 0.32 - 4.04 * v - drop)
  }
  for (let i = 0; i < 24; i++) {
    for (let j = 0; j < 8; j++) {
      const a = i / 24,
        b = (i + 1) / 24,
        c = j / 8,
        d = (j + 1) / 8
      stone.quad(fold(a, c), fold(b, c), fold(b, d), fold(a, d), j < 2 || j >= 6 ? 0xb11825 : 0xf8bc27)
    }
  }
  near.rod(fold(0, 0), fold(0, 1), 0.035, 0xe2daca)
  for (const h of [top - 0.32, top - 4.36]) stone.cylinder(x, h - 0.055, z, 0.14, 0.14, 0.11, 10, 0x868a89)
  s.solid(x, z, 4.91)
}
