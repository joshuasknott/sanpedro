import { clamp, mix, profile, sides, smooth, up } from './geometry.ts'
import type { Coachwork, V } from './geometry.ts'

// Stations on the centreline. Only the last few stations wrap around the nose
// and tail. All panel furniture is located on these same surfaces.
export const nose = -2.125,
  tail = 2.13,
  cowl = -0.681,
  shelf = 1.295
export const axles = [
  { z: -1.275, radius: 0.327, halfTrack: 0.768, width: 0.232, gap: 0.036 },
  { z: shelf, radius: 0.338, halfTrack: 0.773, width: 0.266, gap: 0.035 },
] as const
export type Axle = (typeof axles)[number]

const width = profile([
  [nose, 0.827],
  [-1.97, 0.851],
  [-1.66, 0.892],
  [-1.3, 0.904],
  [-1.06, 0.899],
  [-0.69, 0.871],
  [-0.28, 0.849],
  [0.05, 0.845],
  [0.43, 0.856],
  [0.93, 0.892],
  [1.31, 0.908],
  [1.68, 0.901],
  [2, 0.883],
  [tail, 0.868],
])
const crown = profile([
  [nose, 0.538],
  [-2.01, 0.573],
  [-1.78, 0.624],
  [-1.39, 0.693],
  [-1.04, 0.752],
  [-0.76, 0.783],
  [-0.2, 0.796],
  [0.6, 0.817],
  [1.18, 0.832],
  [1.55, 0.836],
  [1.9, 0.822],
  [2.05, 0.811],
  [tail, 0.798],
])
const haunch = profile([
  [nose, 0.047],
  [-1.99, 0.089],
  [-1.68, 0.134],
  [-1.38, 0.125],
  [-1.13, 0.087],
  [-0.8, 0.037],
  [-0.38, 0.02],
  [0.08, 0.019],
  [0.54, 0.027],
  [1.15, 0.069],
  [1.4, 0.074],
  [1.7, 0.058],
  [1.96, 0.035],
  [tail, 0.017],
])
export const glassFoot = profile([
  [nose, 0.68],
  [-1.2, 0.719],
  [cowl, 0.733],
  [-0.12, 0.748],
  [0.44, 0.747],
  [0.84, 0.736],
  [shelf, 0.712],
  [tail, 0.684],
])
function turn(s: number, t: number) {
  const end = 0.264 * smooth(-1.69, nose - 0.09, s) - 0.242 * smooth(1.71, tail + 0.09, s)
  return end * (0.24 * t * t + 0.76 * (1 - Math.sqrt(Math.max(0, 1 - t ** 4))))
}
function height(s: number, t: number) {
  const r = clamp((t - 0.815) / 0.185)
  return crown(s) + haunch(s) * smooth(0.32, 0.893, t) - 0.016 * t * t - 0.068 * (1 - Math.sqrt(1 - r * r))
}
export function deck(s: number, x: number, dy = 0): V {
  const t = Math.min(1, Math.abs(x) / width(s))
  return [x, height(s, t) + dy, s + turn(s, t)]
}
export function screenFoot(end: number, u: number): V {
  const s = end < 0 ? cowl : shelf
  return deck(s + end * (end < 0 ? 0.256 : 0.291) * (1 - u * u), glassFoot(s) * u)
}
function sideX(s: number, y: number) {
  const edge = height(s, 1),
    t = clamp((edge - y) / (edge - 0.145))
  const a = s < 0 ? axles[0] : axles[1]
  const dist = Math.hypot(s - a.z, Math.max(y - a.radius, 0)) - a.radius - a.gap
  const sill = smooth(0.35, 0.88, t) * (0.063 - 0.033 * smooth(0.24, 0.01, dist))
  const lip = 0.009 * smooth(0.086, 0.014, dist) * smooth(0, 0.045, edge - y)
  return width(s) + 0.008 * Math.sin(t * Math.PI * 1.6) - sill + lip + 0.018 * smooth(0.88, 0.97, t)
}
export function flank(side: number, s: number, y: number, offset = 0): V {
  return [side * (sideX(s, y) + offset), y, s + turn(s, 1)]
}
export function wing(side: number, s: number, t: number): V {
  return deck(s, side * mix(glassFoot(s), width(s), Math.sin(t * Math.PI * 0.5)))
}
export function fascia(end: number, t: number, y: number, offset = 0): V {
  const s = end < 0 ? nose : tail,
    x = Math.abs(t)
  const h = height(s, x) - y
  const roll = Math.sqrt(1 - (1 - clamp(h / 0.064)) ** 2)
  const bumper =
    end < 0
      ? 0.042 * smooth(0.55, 0.408, y) - 0.028 * smooth(0.36, 0.158, y)
      : 0.042 * smooth(0.43, 0.34, y) - 0.052 * smooth(0.32, 0.146, y)
  const recess = end < 0 ? 0 : 0.049 * smooth(0.47, 0.345, x) * smooth(0.35, 0.412, y) * smooth(0.58, 0.518, y)
  const z = (0.03 * roll + bumper - recess + offset) * Math.sqrt(Math.max(0, 1 - x ** 8))
  return [t * (sideX(s, y) + offset * x ** 4), y, s + turn(s, t) + end * z]
}

// Extend the circular openings with almost vertical tangents down to the sills.
function arch(a: Axle, t: number, extra = 0): [number, number] {
  const e = clamp((t - 0.1) / 0.8)
  const tail = clamp((Math.abs(t - 0.5) - 0.4) * 10)
  const r = a.radius + a.gap + extra
  return [
    a.z - Math.cos(e * Math.PI) * (r + tail ** 1.5 * 0.024),
    a.radius + Math.sin(e * Math.PI) * r - (a.radius - 0.145) * tail,
  ]
}

function sample(rows: [number, number][], t: number) {
  const p = t * (rows.length - 1),
    i = Math.min(rows.length - 2, Math.floor(p))
  return [mix(rows[i][0], rows[i + 1][0], p - i), mix(rows[i][1], rows[i + 1][1], p - i)]
}

const arcSteps = 30
function outline() {
  const rows: [number, number][] = [[nose, 0.145]]
  function to(s: number, n: number) {
    const last = rows.at(-1)![0]
    for (let i = 1; i <= n; i++) rows.push([mix(last, s, i / n), 0.145])
  }
  for (let j = 0; j < axles.length; j++) {
    const a = axles[j],
      count = arcSteps
    if (j) to(cowl, 4)
    to(arch(a, 0)[0], j ? 15 : 7)
    for (let i = 1; i <= count; i++) rows.push(arch(a, i / count))
  }
  to(tail, 7)
  return rows
}

function openings(b: Coachwork, side: number) {
  for (const a of axles) {
    const n = arcSteps
    const edge = (u: number, d: number, offset: number) => {
      const [s, y] = arch(a, u, d)
      return flank(side, s, y, offset)
    }
    b.paint.grid(n, 2, (u, v) => edge(u, 0.019 * v, 0.001 + 0.003 * Math.sin(v * Math.PI)), [side, 0, 0])
    b.paint.grid(n, 1, (u, v) => edge(u, -0.003 * v, 0.001 - 0.017 * v), [0, -1, 0], 0xbfc0c6)
    b.cabin.grid(
      n,
      1,
      (u, v) => {
        const p = edge(u, -0.003, -0.016)
        p[0] = mix(p[0], 0.552 * side, v)
        return p
      },
      [0, -1, 0],
      0x0c0c0f,
    )
    b.cabin.grid(
      n,
      1,
      (u, v) => {
        const [s, y] = arch(a, u)
        return [0.552 * side, mix(0.141, y, v), s]
      },
      [side, 0, 0],
      0x09090c,
    )
  }
}

function sills(b: Coachwork, side: number) {
  const start = arch(axles[0], 1)[0],
    end = arch(axles[1], 0)[0]
  const section = [
    [0.227, -0.005],
    [0.204, 0.018],
    [0.177, 0.028],
    [0.149, 0.018],
    [0.139, -0.018],
  ]
  for (let i = 0; i < section.length - 1; i++) {
    const [y0, x0] = section[i],
      [y1, x1] = section[i + 1]
    b.paint.grid(
      16,
      1,
      (u, v) => {
        const s = mix(start, end, u),
          lift = 0.037 * u ** 5 + 0.015 * (1 - u) ** 5
        return flank(side, s, mix(y0, y1, v) + lift * (1 - (i + v) / 4), mix(x0, x1, v))
      },
      [side, 0, 0],
    )
  }
  b.trim.grid(
    20,
    2,
    (u, v) => flank(side, mix(start, end, u), mix(0.153, 0.127, v), 0.009 - 0.02 * v),
    [side, 0, 0],
    0x29292d,
  )
}

export function shell(b: Coachwork) {
  const rows = outline(),
    n = rows.length - 1
  for (const side of sides) {
    b.paint.grid(
      n,
      11,
      (u, v) => {
        const [s, y0] = sample(rows, u)
        return flank(side, s, mix(y0, height(s, 1), v))
      },
      [side, 0, 0],
      (_, v) => (v < 0.07 ? 0xe6e5e3 : 0xffffff),
    )
    b.paint.grid(
      n,
      8,
      (u, v) => {
        const [s] = sample(rows, u)
        return wing(side, s, v)
      },
      up,
    )
    openings(b, side)
    sills(b, side)
    for (const end of sides) {
      const cut = end < 0 ? cowl : shelf,
        tip = end < 0 ? nose : tail
      const part = rows.filter(([s]) => end * (s - cut) >= -1e-6)
      b.paint.grid(
        part.length - 1,
        14,
        (u, v) => {
          const [s] = sample(part, u)
          const dz = (screenFoot(end, v)[2] - cut) * smooth(tip, cut, s)
          return deck(s + dz, glassFoot(s) * v * side)
        },
        up,
      )
      b.paint.grid(
        22,
        22,
        (u, v) => {
          const edge = glassFoot(tip) / width(tip)
          const t =
            side * (u * 22 < 14 ? (edge * u * 22) / 14 : mix(edge, 1, Math.sin((Math.PI * (22 * u - 14)) / 16)))
          if (u === 1) {
            // Share the exact side edge even though the bumper needs twice as
            // many vertical rows to describe the recess around the number plate.
            const a = Math.floor(v * 11) / 11,
              h = height(tip, 1)
            const start = flank(side, tip, mix(0.145, h, a))
            const next = flank(side, tip, mix(0.145, h, a + 1 / 11))
            start[0] = mix(start[0], next[0], (v - a) * 11)
            return [start[0], mix(0.145, h, v), start[2]]
          }
          const k = mix(1 - (1 - v) ** 1.35, v, smooth(0.91, 1, Math.abs(t)))
          return fascia(end, t, mix(0.145, height(tip, Math.abs(t)), k))
        },
        [0, 0, end],
      )
    }
  }
  b.trim.grid(1, 1, (u, v) => [mix(-0.556, 0.556, u), 0.146, mix(-2.01, 2.01, v)], [0, -1, 0], 0x101013)
}
