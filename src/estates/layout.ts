import { random } from '../math.ts'
import type { Point } from '../math.ts'
import type { V } from '../world/batch.ts'
import { finish } from './finishes.ts'
import { dressCrossing, fairway, type Crossing } from './crossing.ts'
import { dressCourt, type Court } from './court-finish.ts'
import { fronts, profiles } from './fronts.ts'
import { joinWalls, type Masonry } from './masonry.ts'
import { dressNeighbour, type Frontage } from './neighbours.ts'

export interface Solid extends Point {
  r: number
}

export interface Palette {
  frontage?: Frontage
  crossing?: Crossing
  court?: Court
  wall: number
  cap: number
  plinth: number
  base: 'flush' | 'render' | 'clay' | 'ashlar'
  leaf: number
  drive: number
  profile: number
  stone: boolean
  hedge: number
  height: number
  tiled: boolean
  lamps: boolean
}

export interface Gate extends Point {
  open?: boolean
  ux: number
  uz: number
  half: number
  span: number
  inset: number
  depth: number
  height: number
  post: number
  crown: number
}

export interface Plot extends Point {
  points: Point[]
  entry: number
  gate?: Gate
  style: Palette
  endPost: boolean
  wall?: { style: Palette; trim: Masonry }
  boundary?: 'division' | 'mesh'
}

const pick = (r: () => number, list: number[]) => list[Math.floor(r() * list.length)]

function palette(r: () => number, trim: number): Palette {
  const profile = pick(r, [finish.timber, finish.timber, finish.louvre, finish.louvre, finish.iron])
  const modern = profile === finish.louvre
  const stone = r() < (modern ? 0.26 : 0.12)
  const low = r() < (modern ? 0.15 : 0.31)
  // Keep one palette draw per plot: the same stream also locates its gate.
  const wall = stone
    ? pick(r, [0xdac5a9, 0xc3b6a4, 0xe4d1b8])
    : pick(
        r,
        modern
          ? [0xe5e0d6, 0xfffcf5, 0xd8d5cd, 0xece4d4, 0xfaf9f5, 0xe2e4df]
          : [0xfffaf1, 0xf2dfc2, 0xebe3d4, 0xe9cdb2, 0xfffbf4, 0xf4efe6],
      )
  const cap = modern
    ? pick(r, [0xaaa69d, 0xf1ece1, 0xe8e4db])
    : pick(r, [0xc5825d, 0xd39972, 0xe5d3b6, 0xfaf2dc, 0xcda884])
  const leaf =
    profile === finish.timber
      ? pick(r, [0x995730, 0x77452d, 0x8a5335, 0x674236, 0xac744b])
      : pick(r, [0x343d3b, 0x433f39, 0x393d40, 0x3d534d, 0x504940])
  const base = stone
    ? 'render'
    : modern
      ? trim < 0.34
        ? 'render'
        : trim < 0.64
          ? 'flush'
          : 'ashlar'
      : trim < 0.16
        ? 'flush'
        : trim < 0.31
          ? 'render'
          : trim < 0.74
            ? 'ashlar'
            : 'clay'
  return {
    wall,
    cap,
    leaf,
    profile,
    stone,
    base,
    drive: pick(r, modern ? [0xbdb8ae, 0xccc5b9, 0xb0aeab] : [0xddb398, 0xceb599, 0xc18262, 0xe4d5bc]),
    plinth: pick(r, [0xdfceba, 0xbfb4a4, 0xc6ae96, 0xcdbda8, 0xd9d1c4]),
    hedge: low || r() < 0.27 ? pick(r, [0x547033, 0x496b33, 0x476531, 0x536839, 0x507238]) : 0,
    height: low ? 0.82 + r() * 0.38 : 1.47 + r() * 0.49,
    tiled: !modern && r() < 0.46,
    lamps: r() < (modern ? 0.46 : 0.79),
  }
}

export function at(g: Gate, u: number, y: number, d: number): V {
  return [g.x + g.ux * u - g.uz * d, y, g.z + g.uz * u + g.ux * d]
}

export function hinge(g: Gate, sign: number) {
  const [x, , z] = at(g, sign * g.half, 0, -g.inset)
  return { x, z }
}

function surveyedFinish(r: () => number, era: number, cover: number) {
  const style = palette(r, r())
  // Use the same finish on both sides of a corner site. Roof vintage
  // biases the joinery, while local canopy cover controls the hedge.
  if (era === 3 && r() < 0.86) {
    style.profile = finish.louvre
    style.leaf = pick(r, [0x494845, 0x605857, 0x716e66, 0x3b4142])
    style.wall = pick(r, [0xeceae1, 0xfffdf6, 0xd4cbbd, 0xf6f4ee])
    style.cap = pick(r, [0xd0ccc0, 0xdfdbd2, 0xb0aea7])
    style.tiled = false
    style.base = r() < 0.6 ? 'flush' : 'ashlar'
  } else if (era === 1 && r() < 0.6) {
    style.profile = finish.iron
    style.leaf = pick(r, [0x36423b, 0x343a37, 0xdcdacc, 0x384840])
    style.tiled = r() < 0.66
  }
  style.hedge = cover >= 5 ? pick(r, [0x48562e, 0x415023, 0x556434, 0x586331]) : 0
  if (cover >= 7) style.height = 0.86 + r() * 0.6
  else if (cover <= 2 && era > 0) style.height = 1.18 + r() * 0.65
  return style
}

function entry(a: Point, b: Point, depth: number, style: Palette, r: () => number, width?: number): Gate {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    w = Math.hypot(dx, dz)
  const shallow = depth < 3.7
  const post = shallow ? 0.32 : 0.42 + r() * 0.12
  return {
    x: (a.x + b.x) * 0.5,
    z: (a.z + b.z) * 0.5,
    ux: dx / w,
    uz: dz / w,
    span: w / 2,
    half: width ? Math.min(w / 2 - 0.61, (width / 10 + post) / 2) : Math.min(w / 2 - 0.84, 1.9 + r() * 0.39),
    depth,
    post,
    inset: shallow ? 0.5 + r() * 0.18 : 1.05 + r() * 0.96,
    height: Math.max(style.height + 0.08, 1.68 + r() * 0.28),
    crown: style.profile === finish.louvre || r() < 0.36 ? 0 : 0.13 + r() * 0.23,
  }
}

// Follow the actual cheeks and the recessed leaf, leaving a walkable forecourt.
// Overlapping discs are registered once, independently of visibility or LOD.
function barrier(out: Solid[], a: Point, b: Point) {
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  const n = Math.ceil(length / 0.64)
  for (let j = 0; j < n; j++) {
    const t = j / n
    out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, r: 0.33 })
  }
}

// Keep the surface and planting plans on the same seeded entrance dimensions.
// Ground cover only needs rows with a gate. It never builds the collision discs.
export function frontage(rowIndex: number) {
  const row = fronts[rowIndex]
  const surveyed = profiles[rowIndex - (fronts.length - profiles.length)]
  // The villa opposite the Calle 9 bend had been cleared by 2022.
  // The entire eastern frontage now serves the golf car park.
  if (row[2] === -1428.41 && row[3] === 1708.74) return
  // The two street walls of the through plot are part of the house model.
  if (surveyed?.[0] === 53967 && surveyed[1] > 0) return
  // The stepped row has thirteen separate gate returns. Retain the
  // third run on Calle 5, which closes the far end of the gardens.
  if (surveyed?.[0] === 25579 && (row[2] === -1354.7 || row[2] === -1268.9)) return
  const r = random(Math.imul(Math.round(row[2] * 100), 173957) ^ Math.imul(Math.round(row[3] * 100), 43751))
  const style = surveyed
    ? surveyedFinish(random(surveyed[0] * 12433), surveyed[1], surveyed[2])
    : palette(r, random(Math.round(row[2] * 1103) ^ Math.round(row[3] * 73689))())
  const point = (i: number) => ({ x: row[2 + i * 2], z: row[3 + i * 2] })
  const gate = row[0] < 0 ? undefined : entry(point(row[0]), point(row[0] + 1), row[1], style, r, surveyed?.[3])
  if (surveyed && surveyed[1] > 0) {
    dressNeighbour(surveyed[0], style, gate)
    dressCrossing(surveyed[0], style, gate)
    dressCourt(surveyed[0], style, gate)
  }
  // Calle 13 turning head. In PNOA (July 2025) the drive continues
  // through the curve, east of the longest straight cadastral edge.
  // Store the axis at the jambs. The apron runs out to the footway.
  if (gate && row[2] === -1042.29 && row[3] === 1491.66) {
    const ux = -0.546
    Object.assign(gate, {
      open: true,
      x: -1042.42,
      z: 1497.05,
      ux,
      uz: Math.sqrt(1 - ux * ux),
      half: 2.11,
      post: 0.4,
      span: 2.35,
      depth: 0,
      inset: 0,
    })
    style.drive = 0xd5c4a8
  }
  return { style, gate, surveyed }
}

export function layout(solids: Solid[]) {
  const plots: Plot[] = []
  const runs = new Map<number, Plot[]>()
  const starts = new Set(fronts.map((r) => r[2] + ',' + r[3]))
  for (const [rowIndex, row] of fronts.entries()) {
    const plan = frontage(rowIndex)
    if (!plan) continue
    const { style, gate, surveyed } = plan
    const index = gate?.open ? 1 : row[0]
    const points: Point[] = []
    for (let i = 2; i < row.length; i += 2) points.push({ x: row[i], z: row[i + 1] })
    // Retain the north tangent and restart on the south side of the
    // same curve. Both cheek walls terminate at the actual piers.
    if (gate?.open) points.splice(2, 5, { x: -1044.796, z: 1499.644 })
    const begin = points[0],
      end = points[points.length - 1]
    if (gate && style.crossing === 'fairway') {
      for (let i = 1; i < fairway.length; i++) barrier(solids, fairway[i - 1], fairway[i])
      solids.push({ ...fairway.at(-1)!, r: 0.33 })
    }
    const endPost = !starts.has(end.x + ',' + end.z)
    for (let i = 1; i < points.length; i++) {
      if (gate && i === index + 1) {
        const a = hinge(gate, -1),
          b = hinge(gate, 1)
        barrier(solids, points[i - 1], a)
        if (gate.open) {
          for (const sign of [-1, 1]) {
            const jamb = hinge(gate, sign)
            solids.push({ ...jamb, r: 0.25 })
            const [x, , z] = at(gate, sign * (gate.half + 0.21), 0, -0.87)
            barrier(solids, jamb, { x, z })
          }
        } else barrier(solids, a, b)
        barrier(solids, b, points[i])
      } else barrier(solids, points[i - 1], points[i])
    }
    if (endPost) solids.push({ ...end, r: 0.33 })
    const plot: Plot = {
      x: (begin.x + end.x) * 0.5,
      z: (begin.z + end.z) * 0.5,
      points,
      gate,
      style,
      entry: index,
      endPost,
      boundary: surveyed?.[1] === 0 ? 'mesh' : surveyed?.[1] === -1 ? 'division' : undefined,
    }
    plots.push(plot)
    if (surveyed && surveyed[1] > 0 && !style.frontage && !style.court && !style.crossing) {
      const group = runs.get(surveyed[0])
      if (group) group.push(plot)
      else runs.set(surveyed[0], [plot])
    }
  }
  for (const [seed, group] of runs) if (group.length > 1) joinWalls(seed, group)
  return plots
}
