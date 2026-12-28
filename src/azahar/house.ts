import { ShapeUtils, Vector2 } from 'three'
import { bar, frame, type Frame, type P, type Site } from '../heritage/site.ts'
import { emitSpill } from './shade.ts'
import type { Batch, V } from '../world/batch.ts'
import { porch, roofs, span } from './roofs.ts'
import { walls } from './site.ts'

const white = 0xf5f3f0
const stone = 0xe7dfd0
const shadedStone = 0xbac3bc
const aluminium = 0xc4c6c1

// Openings are measured along the actual wall from its first corner. Last
// value selects a clear, curtained or frosted bay, or the walnut portal.
type Bay = [left: number, right: number, sill: number, head: number, panes: number, finish: number]
type Elevation = { windows?: Bay[]; lights?: number[] }
const downstairs: Record<number, Elevation> = {
  0: {
    windows: [
      [1.35, 4.52, 1.68, 2.48, 2, 2],
      [8.22, 11.21, 0.24, 2.75, 2, 1],
    ],
  },
  3: { windows: [[1.1, 4.22, 0.27, 2.8, 2, 1]], lights: [5.31] },
  4: { windows: [[1.08, 4.61, 0.13, 2.87, 3, 1]], lights: [0.56] },
  6: {
    windows: [
      [0.59, 3.28, 0.1, 2.87, 2, 0],
      [4.16, 7.28, 0.1, 2.87, 2, 1],
    ],
  },
  8: { windows: [[0.19, 4.32, 0.1, 2.94, 4, 0]] },
  10: {
    windows: [
      [0.53, 3.69, 0.1, 2.8, 3, 1],
      [4.15, 7.65, 0.1, 2.8, 3, 0],
    ],
  },
  11: {
    windows: [
      [0.77, 3.67, 0.1, 2.8, 2, 1],
      [4.82, 9.97, 0.1, 2.8, 4, 1],
    ],
    lights: [4.23, 10.65],
  },
  12: {
    windows: [
      [0.79, 3.46, 0.09, 2.9, 2, 1],
      [4.55, 6.88, 0.09, 2.9, 2, 1],
    ],
    lights: [4.01],
  },
  13: {
    windows: [
      [1.47, 4.3, 1.64, 2.57, 2, 2],
      [6.43, 8.6, 0.79, 2.59, 2, 1],
      [12.37, 14.33, 0.27, 2.72, 1, 0],
      [15.16, 17.28, 0.38, 2.68, 1, 0],
    ],
    lights: [0.71, 5.24, 10.85, 14.76, 19.56],
  },
  14: { windows: [[2.61, 5.92, 0.23, 2.68, 2, 0]], lights: [1.08, 7.32] },
  15: { windows: [[0.63, 3.19, 0.144, 3.18, 2, 3]] },
  18: { windows: [[0.34, 3.09, 0.27, 2.66, 2, 0]] },
  20: { windows: [[0.73, 2.63, 1.71, 2.54, 1, 2]] },
  23: { windows: [[0.57, 2.96, 0.2, 2.63, 2, 1]] },
  24: {
    windows: [
      [2.09, 4.65, 1.42, 2.46, 2, 2],
      [6.66, 9.19, 1.68, 2.53, 2, 2],
      [12.54, 16.98, 0.09, 2.66, 4, 1],
    ],
    lights: [0.86, 5.77, 11.44, 17.51],
  },
  25: { windows: [[1.36, 4.4, 0.61, 2.7, 2, 0]], lights: [0.62, 5.23] },
}

const upper: P[] = [
  [-25.14, 1.82],
  [-25.14, 4.96],
  [-28.32, 4.96],
  [-28.07, 10.3],
  [-20.24, 10.28],
  [-20.19, 6.07],
  [-17.93, 4.09],
  [-15.59, 6.25],
  [-15.73, 9.78],
  [-0.01, 9.99],
  [0, 0],
  ...walls.slice(15, 24),
  [-19.66, -2.16],
  [-23.16, -2.16],
  [-23.17, 1.65],
]
const upstairs: Record<number, Elevation> = {
  2: { windows: [[2.86, 4.85, 0.1, 2.62, 2, 0]] },
  3: { windows: [[0.54, 5.02, 0.08, 2.65, 4, 1]], lights: [6.21] },
  5: { windows: [[0.54, 2.47, 1.81, 2.42, 1, 2]] },
  8: {
    windows: [
      [0.43, 1.7, 0.09, 2.62, 1, 1],
      [2.79, 6.36, 0.09, 2.62, 3, 0],
      [12.97, 15.16, 0.09, 2.62, 2, 1],
    ],
    lights: [2.26, 7.49, 10.46, 12.19],
  },
  9: {
    windows: [
      [0.87, 2.98, 1.51, 2.31, 1, 2],
      [3.78, 6.7, 1.08, 2.68, 1, 0],
      [7.34, 9.21, 1.5, 2.34, 1, 2],
    ],
  },
  10: { windows: [[3.63, 4.94, 0.92, 2.51, 1, 1]] },
  11: { windows: [[0.79, 3.03, 0.01, 1.38, 1, 0]] },
  14: { windows: [[0.39, 3.03, 0.83, 2.55, 2, 0]] },
  19: { windows: [[0.51, 1.69, 1.14, 2.36, 1, 2]] },
  21: { windows: [[0.75, 2.74, 1.03, 2.45, 1, 1]] },
}

export function sconce(site: Site, p: Frame, u: number, h: number, glowWidth = 0.66) {
  const light = (a: number, b: number, d: number) => p(u + a, h + b, d)
  bar(site.main, light(-0.139, 0, 0.05), light(0.139, 0, 0.05), 0.116, 0xb6b6ae)
  bar(site.fine, light(-0.148, 0, 0.095), light(0.148, 0, 0.095), 0.078, 0xe4e0d4)
  site.veil.quad(
    light(-glowWidth, -1.51, 0.018),
    light(glowWidth, -1.51, 0.018),
    light(glowWidth, 1.51, 0.018),
    light(-glowWidth, 1.51, 0.018),
    0xffc067,
  )
}

function recess(
  site: Site,
  p: Frame,
  left: number,
  right: number,
  b: number,
  t: number,
  n: number,
  kind: number,
  sheltered: boolean,
) {
  const d = kind === 3 ? -0.28 : -0.154
  const reveal = site.lime,
    m = site.main
  const jamb = sheltered ? 0xc9cecc : 0xe9e4dc
  reveal.quad(p(left, b, 0), p(left, b, d), p(left, t, d), p(left, t, 0), jamb, 1, 1, 0, 0, 0.82, 1)
  reveal.quad(p(right, b, d), p(right, b, 0), p(right, t, 0), p(right, t, d), jamb, 1, 1, 0, 0, 0.82, 1)
  reveal.quad(p(left, b, d), p(left, b, 0.04), p(right, b, 0.04), p(right, b, d), sheltered ? shadedStone : stone)
  reveal.quad(p(left, t, 0), p(left, t, d), p(right, t, d), p(right, t, 0), sheltered ? 0xaeb3b0 : 0xcbc7bc)
  const pad = kind === 3 ? 0.071 : 0.055
  const enamel = kind === 3 ? 0x815139 : aluminium
  for (const y of [b + pad / 2, t - pad / 2]) bar(m, p(left, y, d + 0.02), p(right, y, d + 0.02), pad, enamel)
  for (let i = 0; i <= n; i++) {
    const u = left + pad / 2 + ((right - left - pad) * i) / n
    bar(m, p(u, b, d + 0.022), p(u, t, d + 0.022), i === 0 || i === n ? pad : pad * 0.77, enamel)
  }
  const [x, , z] = p(left, b, d)
  const variant = Math.abs(Math.round(x * 11.17 + z * 4.46 + b * 4.17)) % 8
  site.panels.quad(
    p(left, b, d),
    p(right, b, d),
    p(right, t, d),
    p(left, t, d),
    0xffffff,
    0.996,
    0.996,
    (variant * 4 + kind) * 2 + 0.002,
    0.002,
  )
  if (kind === 3) {
    // The tall centre pull sits proud of a glazed leaf. A wider timber
    // return catches the light from the hall on the left.
    const edge = left + 0.31
    site.stone.quad(
      p(left + 0.044, b + 0.015, d + 0.07),
      p(edge, b + 0.015, d + 0.07),
      p(edge, t - 0.014, d + 0.07),
      p(left + 0.044, t - 0.014, d + 0.07),
      0xd4a579,
      0.55,
      1.44,
    )
    bar(m, p(edge, b + 0.015, d + 0.069), p(edge, t - 0.014, d + 0.069), 0.028, 0x6e442d)
    bar(
      m,
      p((left + right) / 2 + 0.149, b + 0.72, d + 0.147),
      p((left + right) / 2 + 0.149, b + 1.84, d + 0.147),
      0.041,
      0xd3bc83,
    )
    for (const k of [0.78, 1.78])
      bar(
        m,
        p((left + right) / 2, b + k, d + 0.06),
        p((left + right) / 2 + 0.15, b + k, d + 0.143),
        0.039,
        0x937447,
      )
  }
}

function elevations(
  site: Site,
  plan: P[],
  bottom: number,
  y: number,
  roof: number,
  sides: Record<number, Elevation>,
) {
  for (let i = 0; i < plan.length; i++) {
    const [x, z] = plan[i],
      [a, b] = plan[(i + 1) % plan.length]
    const length = Math.hypot(a - x, b - z)
    const p = frame(x, z, Math.atan2(b - z, a - x))
    // The recessed rear wall and short returns see the garden through
    // four metres of covered terrace. Keep the upstairs render exposed.
    const sheltered = plan === walls && i >= 7 && i <= 10
    const wall = (l: number, r: number, lo: number, hi: number) => {
      if (r - l < 0.001 || hi - lo < 0.001) return
      // Where both storeys share a plane the splash line belongs at
      // ground level and the eave shadow belongs under the upper roof.
      const stacked = plan === upper ? (i >= 9 && i <= 19) || i === 3 : (i >= 13 && i <= 22) || i === 6
      const floor = plan === upper && stacked ? bottom - 3.69 : Math.max(bottom, y - 0.14)
      const height = (plan === walls && stacked ? y + 6.72 : roof) - floor
      site.lime.quad(
        p(l, lo, 0),
        p(r, lo, 0),
        p(r, hi, 0),
        p(l, hi, 0),
        sheltered ? 0xcfd9db : white,
        (r - l) / length,
        (hi - lo) / height,
        l / length,
        (lo - floor) / height,
      )
    }
    const side = sides[i]
    let edge = 0
    for (const [l, r, sill, head, n, finish] of side?.windows ?? []) {
      if (l < edge || r > length || head + y > roof) throw Error('Opening exceeds wall ' + i)
      wall(edge, l, bottom, roof)
      wall(l, r, bottom, y + sill)
      wall(l, r, y + head, roof)
      recess(site, p, l, r, y + sill, y + head, n, finish, sheltered)
      edge = r
    }
    wall(edge, length, bottom, roof)
    for (const u of side?.lights ?? []) sconce(site, p, u, y + 1.98, 0.49)
  }
}

function rail(site: Site, glass: Batch, y: number, [x, z]: P, [a, b]: P) {
  const w = Math.hypot(a - x, b - z),
    p = frame(x, z, Math.atan2(b - z, a - x))
  const n = Math.ceil(w / 1.55)
  for (let i = 0; i < n; i++) {
    const left = (w * i) / n + 0.006,
      right = (w * (i + 1)) / n - 0.006
    glass.quad(p(left, y + 0.05, 0), p(right, y + 0.05, 0), p(right, y + 0.97, 0), p(left, y + 0.97, 0), 0x8bcdc9)
    bar(site.fine, p(left, y, 0), p(left, y + 0.97, 0), 0.012, 0x9caea8)
  }
  bar(site.main, p(0, y + 0.064, 0), p(w, y + 0.064, 0), 0.131, 0xe7e5de)
  bar(site.main, p(0, y + 0.97, 0), p(w, y + 0.97, 0), 0.023, 0xd2dedc)
}

export function house(site: Site, y: number, glass: Batch) {
  const { lime: m, main, fine } = site
  elevations(site, walls, y - 1.25, y, y + 3.55, downstairs)
  elevations(site, upper, y + 3.55, y + 3.55, y + 6.72, upstairs)
  const slab = (a: number, b: number, c: number, d: number, h: number, t: number, tint: number) => {
    m.box((a + b) / 2, y + h - t / 2, (c + d) / 2, b - a, t, d - c, tint, 1, 0, true)
  }
  // Cap both actual outlines, including the concave junction between
  // the pool loggia and the angled entrance, leaving the garden well open.
  function lid(ring: P[], h: number, tint: number) {
    const flat = ring.map(([x, z]) => new Vector2(x, z))
    const idx = ring.map(([x, z]) => m.vertex([x, y + h, z], tint, 0.5, 1))
    for (const [a, b, c] of ShapeUtils.triangulateShape(flat, [])) m.triangle(idx[c], idx[b], idx[a])
  }
  lid(upper, 6.694, 0xeeeae1)
  lid(walls, 3.538, stone)
  // The little walls flanking the open roof terraces are set back from
  // the lower outline. Keep an edge course visible below their parapets.
  slab(-26.18, -19.69, -4.09, 1.8, 3.55, 0.23, stone)
  slab(-33.38, -28.29, 4.98, 10.95, 3.55, 0.22, stone)
  slab(-28.31, -27.91, 5.01, 10.85, 3.549, 0.224, stone)
  slab(-15.63, -0.04, 9.76, 13.89, 3.55, 0.34, stone)
  slab(-7.68, -0.04, 13.89, 21.05, 3.55, 0.34, stone)
  // Capped parapets break at the low glass balustrades.
  for (const [x, z, w, d, h] of [
    [-33.26, 7.96, 0.23, 5.97, 1.04],
    [-30.81, 5.06, 4.9, 0.2, 1.04],
    [-30.82, 10.83, 4.93, 0.24, 0.96],
    [-0.165, 15.43, 0.21, 11.17, 0.6],
    [-3.89, 20.94, 7.68, 0.226, 0.38],
    [-7.56, 19.04, 0.217, 3.67, 0.41],
  ])
    m.box(x, y + 3.54 + h / 2, z, w, h, d, white)
  for (const [a, b] of [
    [
      [-15.31, 13.76],
      [-7.56, 13.76],
    ],
    [
      [-7.56, 13.76],
      [-7.56, 17.19],
    ],
    [
      [-7.56, 17.19],
      [-7.56, 20.91],
    ],
    [
      [-7.56, 20.91],
      [-0.19, 20.91],
    ],
  ] as [P, P][])
    rail(site, glass, y + 3.55, a, b)

  // Bake the loss of sky and a faint pool tint into the existing faces.
  // These are reflectance multipliers, so they dim with clouds and night.
  function corners(left: number, right: number, rear: number, front: number, h: number): V[] {
    return [
      [left, h, front],
      [right, h, front],
      [right, h, rear],
      [left, h, rear],
    ]
  }
  for (const [x, z, w, d] of [
    [-20.71, 13.58, 0.59, 0.6],
    [-15.32, 13.58, 0.56, 0.58],
    [-13.97, 13.58, 0.52, 0.55],
    [-8.11, 13.58, 0.51, 0.55],
    [-20.7, 10.61, 0.57, 0.6],
  ]) {
    const h = x < -14.5 ? 3.97 : 3.36
    const ring = (height: number) => corners(x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + height)
    const foot = ring(0),
      head = ring(h)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      // Leave the outer faces bright. The sides lose sky towards the beam.
      const exposed = z > 13 && (i === 0 || (i === 3 && x < -20))
      const tint = exposed ? white : z < 11 || i === 2 ? 0xd5dfe0 : 0xe3edeb
      m.quad(foot[i], foot[j], head[j], head[i], tint, 1, 1, 0, 0, 1, exposed ? 1 : 0.88)
    }
    m.quad(head[0], head[1], head[2], head[3], white)
    site.solid(x, z, w * 0.57)
  }
  slab(-21.01, -20.39, 10.29, 13.86, 3.99, 1.05, white)
  slab(-15.62, -15.05, 9.79, 13.84, 3.99, 1.05, white)
  slab(-15.12, -7.74, 13.42, 13.9, 3.44, 0.63, white)
  // The stone floor fades from sun-warmed limestone at the step to the
  // cooler shade at the glazing. Only the top face needs the gradient.
  const rim = corners(-21.02, -7.68, 9.65, 13.93, y + 0.035)
  const base = corners(-21.02, -7.68, 9.65, 13.93, y + 0.035 - 0.204)
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    m.quad(base[i], base[j], rim[j], rim[i], stone)
  }
  const a = m.vertex(rim[0], stone, 0, 0)
  const b = m.vertex(rim[1], stone, 1, 0)
  const c = m.vertex(rim[2], shadedStone, 1, 1)
  const d = m.vertex(rim[3], shadedStone, 0, 1)
  m.triangle(a, b, c)
  m.triangle(a, c, d)
  m.quad(base[3], base[2], base[1], base[0], stone)
  // Stone panel joints under the loggia.
  for (let i = 1; i < 13; i++)
    bar(fine, [-21.02 + i, y + 0.034, 9.8], [-21.02 + i, y + 0.034, 13.91], 0.006, 0xb7b09e)
  for (let j = 1; j < 5; j++)
    bar(fine, [-21.0, y + 0.034, 9.66 + j * 0.88], [-7.7, y + 0.034, 9.66 + j * 0.88], 0.006, 0xa9a699)
  const [landingX, , landingZ] = porch(0, 0, 0.469)
  // The marble landing projects into both ponds and meets the timber
  // causeway just below the top plank. It also supports the ceramic pots.
  m.box(landingX, y + 0.047, landingZ, 4.39, 0.19, 1.51, 0xe7dfd2, -0.6417, -0.76696)
  const pillar: Frame = (u, h, d) => porch(u, h, d + 0.61)
  for (const u of [-1.66, 1.66]) {
    const [x, , z] = porch(u, 0, span - 0.27)
    m.box(x, y + 1.99, z, 0.426, 4.67, 0.473, white, -0.6417, -0.76696)
    site.solid(x, z, 0.254)
    const [a, , b] = porch(u, 0, 0.33)
    m.box(a, y + 2.11, b, 0.44, 4.42, 0.56, white, -0.6417, -0.76696)
    site.solid(a, b, 0.244)
    // The back posts cover the original wall plane.
    sconce(site, pillar, u, y + 1.99, 0.218)
    // Low reflected light under the porch, on the inside faces of
    // the four masonry uprights. The exterior faces remain in moonlight.
    for (const [d, w, depth] of [
      [span - 0.27, 0.213, 0.236],
      [0.33, 0.22, 0.28],
    ]) {
      const face = (v: number, h: number) => porch(u - Math.sign(u) * (w + 0.004), y + h, d + v)
      emitSpill(
        site,
        face(-depth, -0.09),
        face(depth, -0.09),
        face(depth, 4.25),
        face(-depth, 4.25),
        0xffc183,
        d < 1 ? 0.592 : 0.195,
      )
      const jamb = (a: number, h: number) => porch(u + a, y + h, d + depth + 0.004)
      emitSpill(site, jamb(-w, 0.03), jamb(w, 0.03), jamb(w, 4.13), jamb(-w, 4.13), 0xffc792, d < 1 ? 0.32 : 0.06)
    }
  }
  roofs(site, y)
}
