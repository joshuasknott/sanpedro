import { isCalle10 } from './calle10.ts'
import { courtFinish } from './court-wings.ts'
import { clamp, edges, inside, random } from '../math.ts'
import type { Streets } from '../world/town.ts'
import type { V } from '../world/batch.ts'
import { paleRoof } from './survey.ts'
import plates from './levels.json' with { type: 'json' }
import doors from './approaches.json' with { type: 'json' }
import wings from './wings.json' with { type: 'json' }
import { puebloClearance } from '../pueblo/sites.ts'

export interface Lot {
  x: number
  z: number
  p: number[]
  base: number
  area: number
  floors: number
  style: number
}

export interface Side {
  x: number
  z: number
  ux: number
  uz: number
  w: number
  bays: number
  id: number
}

export interface Porch {
  side: Side
  left: number
  right: number
  depth: number
  spans: number
}

// A single house can split into two wings above the garage. The ground
// floor remains the common footprint for movement, shadows and the map.
export interface Tier {
  start: number
  count: number
  p: number[]
  sides: Side[]
  rim?: Side[]
  tiled?: boolean
}

// Key the finishes to the same local corners as the floor plates. A
// regeneration that moves a shell should retire its fitted details.
const cream = ['cream', 0xf4e7c6, 0xdac7ab, 0x534235, 0x565c50, 0xae7956] as const
const neighbours = {
  '147410,95365': cream,
  '146600,95815': cream,
  '144745,95285': cream,
  '140915,101630': ['solar', 0xfbf4e8, 0xc9b49e, 0x644132, 0x715647, 0xa96a4f],
  '139800,105825': ['walnut', 0xfffcf1, 0xdbc8a5, 0x493429, 0xeee6d5, 0xb68a63],
  '131000,113975': ['apricot', 0xf3c39e, 0xffeed6, 0x604333, 0x4e5645, 0xd5996c],
  '143650,92160': ['cypress', 0xf7e4bf, 0xceb287, 0x6a4937, 0x53614a, 0xc69d7b],
  '130770,107845': ['ivy', 0xfaf7e9, 0xe0d3bf, 0x48372a, 0x384e43, 0xaf7351],
  '136585,98585': ['ochre', 0xfff8ea, 0xc9895b, 0x674433, 0xf6efdf, 0xd8a16c],
  '140370,96595': ['court', 0xfffefa, 0xeae3d6, 0xece9df, 0xfaf9f1, 0xe0ba8e],
} as const
type Finish = (typeof neighbours)[keyof typeof neighbours]
const finishes: Record<string, Finish | undefined> = neighbours

// Local survey corners. Set the eaves and finishes independently of the
// random estate palette, keeping the original plate and entrance calculation.
const forkFinishes = {
  '148670,193420': ['ironwork', 2.91, 0xfffdf6, 0xc38857, 0x624434, 0x493731, 0xb88664],
  '150480,192235': ['plinth', 3.03, 0xfffffa, 0xb06b4b, 0x71523c, 0x815f48, 0xc69774],
  '145940,195205': ['oculus', 3.18, 0xfbfaf6, 0xd8d7d1, 0x424441, 0xf7f6ed, 0xe4dbca],
  '149380,195425': ['ceramic', 2.99, 0xfffdf8, 0xd6cbbc, 0x493128, 0x533b2e, 0xb67f60],
} as const
type ForkFinish = (typeof forkFinishes)[keyof typeof forkFinishes]
const forkPalette: Record<string, ForkFinish | undefined> = forkFinishes

export interface Villa {
  fork?: ForkFinish[0]
  neighbour?: Finish[0]
  tiers?: Tier[]
  pueblo?: Map<Side, number[]>
  p: number[]
  sides: Side[]
  entry: Side
  porches: Porch[]
  shade?: Porch
  upper?: { p: number[]; sides: Side[]; terrace: number[]; rim: Side[]; cut: number }
  base: number
  threshold: number
  footing: number
  top: number
  floor: number
  floors: number
  area: number
  seed: number
  modern: boolean
  arched: boolean
  complex: boolean
  annex: boolean
  lime: number
  stone: number
  timber: number
  shutter: number
  clay: number
}

const lime = [0xfffdf6, 0xf6eee2, 0xfff8e9, 0xf2e4cb, 0xfffcf1, 0xf4e9d5, 0xfbefe3, 0xf1d3b9]
const stone = [0xb7a08a, 0xccb9a3, 0xd5c5af, 0xc9b499, 0xb6a592]
const shutters = [0x3d5a52, 0x695044, 0x4b6669, 0x71614e, 0x9aafab, 0xf7ecd3]
const wood = [0x624230, 0x745038, 0x825334, 0x56372a, 0x966b45]
const clay = [0xefae82, 0xda986e, 0xd48964, 0xf5b47e, 0xebb08d, 0xf3be8e]

// OSM residential way 1383575514, simplified in local metres. Do not sweep
// in the apartment wings on the other side of the private access road.
const puebloBoundary = [
  -1395.6, 1603.3, -1404.9, 1611.2, -1408.9, 1622.3, -1409.2, 1632.7, -1406, 1650.1, -1405.9, 1673.8, -1401.1, 1687,
  -1385.2, 1696, -1364.4, 1704.8, -1349.2, 1712.6, -1342, 1721.7, -1333.4, 1735.6, -1255.4, 1665, -1275.6, 1638.9,
  -1324.5, 1568.4, -1329.4, 1563.5, -1348.5, 1583.6, -1364.9, 1593.7, -1380, 1599.8,
]
const wash = [0xfffdf8, 0xfffcf4, 0xf6e9d1, 0xfffcf4, 0xf2d6bd, 0xfffcf6, 0xf5eddc]
const paintedTrim = [0xa57154, 0x75857b, 0xb37d45, 0x914f40, 0xfdf5e8, 0x537779]

export function at(s: Side, u: number, y: number, out: number): V {
  return [s.x + s.ux * u - s.uz * out, y, s.z + s.uz * u + s.ux * out]
}

export function walls(p: number[], module: number): Side[] {
  const a: Side[] = []
  edges(p, (x, z, xx, zz, id) => {
    const w = Math.hypot(xx - x, zz - z)
    if (w > 0.01)
      a.push({ x, z, ux: (xx - x) / w, uz: (zz - z) / w, w, bays: Math.max(1, Math.round(w / module)), id })
  })
  return a
}

type Volume = [start: number, count: number, outline: number[], exposed: number[] | null]
type Survey = [roof: number, levels: Volume[]]
const survey = plates as unknown as Record<string, Survey | undefined>
const approaches: Record<string, number | undefined> = doors
const pitchedWings: Record<string, number[] | undefined> = wings

function cornerKey(p: number[]) {
  return Math.round(-p[0] * 100) + ',' + Math.round(p[1] * 100)
}

export function houseSurvey(p: number[]) {
  return survey[cornerKey(p)]
}

function readTiers(rows: Volume[], p: number[], sides: Side[], module: number, tiled?: number[]): Tier[] {
  // Floor offsets share the 5 cm survey grid. Add them as whole centimetres
  // so an upper corner reuses the exact coordinate of the wall below it.
  const unpack = (d: number, i: number) => (Math.round(p[i % 2] * 100) + d * 5) / 100
  return rows.map(([start, count, offsets, edges], i) => {
    const outline = start ? offsets.map(unpack) : p
    const rim: Side[] | undefined = edges ? [] : undefined
    if (edges && rim) {
      for (let i = 0; i < edges.length; i += 4) {
        const x = unpack(edges[i], 0),
          z = unpack(edges[i + 1], 1)
        const dx = unpack(edges[i + 2], 0) - x,
          dz = unpack(edges[i + 3], 1) - z
        const w = Math.hypot(dx, dz)
        rim.push({ x, z, ux: dx / w, uz: dz / w, w, bays: 1, id: i })
      }
    }
    return {
      start,
      count,
      p: outline,
      sides: start ? walls(outline, module) : sides,
      rim,
      tiled: tiled?.includes(i),
    }
  })
}

export const roofPitch = (v: Villa) => (v.fork ? 0.26 : 0.32 + (v.seed % 8) * 0.012)
export const overhang = (v: Villa) => (v.fork ? 0.23 : v.annex ? 0.26 : 0.37 + (v.seed % 4) * 0.036)

export function porchLevels(v: Villa) {
  return v.tiers?.[0].count ?? (v.upper ? 1 : v.floors)
}

// Cut an open terrace from the sea / garden side of the upper storey.
// Only accept a single clean crossing, so the new wing remains connected.
function setback(p: number[], face: Side, area: number, module: number) {
  const distance = (x: number, z: number) => (x - face.x) * face.uz - (z - face.z) * face.ux
  for (const fraction of [0.24, 0.16, 0.33]) {
    const depth = clamp(Math.sqrt(area) * fraction, 2.2, 7)
    const top: number[] = [],
      terrace: number[] = []
    let cuts = 0,
      short = false
    edges(p, (x, z, xx, zz) => {
      const a = distance(x, z) - depth,
        b = distance(xx, zz) - depth
      if (Math.abs(a) < 0.28) short = true
      const target = a > 0 ? top : terrace
      target.push(x, z)
      if (a > 0 === b > 0) return
      const u = a / (a - b),
        px = x + u * (xx - x),
        pz = z + u * (zz - z)
      top.push(px, pz)
      terrace.push(px, pz)
      cuts++
    })
    if (short || cuts !== 2 || top.length < 8 || terrace.length < 8) continue
    let size = 0
    edges(top, (x, z, xx, zz) => {
      size += z * xx - x * zz
    })
    if (size < area * 0.85 || size > area * 1.74) continue
    const rim = walls(terrace, module)
    const cut = rim.findIndex(
      (s) =>
        Math.abs(distance(s.x, s.z) - depth) < 0.01 &&
        Math.abs(distance(s.x + s.ux * s.w, s.z + s.uz * s.w) - depth) < 0.01,
    )
    if (cut >= 0) return { p: top, sides: walls(top, module), terrace, rim, cut }
  }
}

// Place a pergola only over a complete, walkable piece of the upper deck.
function pergola(upper: NonNullable<Villa['upper']>, seed: number) {
  const end = upper.rim[(upper.cut + 1) % upper.rim.length]
  const side = upper.sides.find((s) => s.x === end.x && s.z === end.z)
  if (!side || side.w < 5.25) return
  const width = Math.min(8.2, side.w - 1.28),
    depth = 1.96
  for (const f of [seed % 2 ? 0.14 : 0.86, 0.5]) {
    const left = 0.5 + (side.w - 1 - width) * f,
      right = left + width
    let ok = true
    const steps = Math.ceil(width / 0.52)
    for (let i = 0; i <= steps && ok; i++) {
      const u = left - 0.23 + ((width + 0.46) * i) / steps
      for (const d of [0.4, depth / 2, depth + 0.23]) {
        const [x, , z] = at(side, u, 0, d)
        if (!inside(x, z, upper.terrace)) {
          ok = false
          break
        }
      }
    }
    if (ok) return { side, left, right, depth, spans: width > 5.4 ? 2 : 1 }
  }
}

function clear(streets: Streets, s: Side, u: number, depth: number, roadCheck: boolean) {
  const [x, , z] = at(s, u, 0, depth)
  if (streets.inBuilding(x, z)) return false
  if (!roadCheck) return true
  const road = streets.nearest(x, z)
  return !road || road.edge > (road.segment.road.rank > 0 ? 2.9 : 1.4)
}

function entranceOffset(s: Side, garage: boolean) {
  return garage ? s.w / 2 : (s.w / s.bays) * (Math.floor((s.bays - 1) / 2) + 0.5)
}

// A wall facing the road can be shared by adjoining survey polygons.
// Test the doorway itself, including the off-centre bay on an even frontage.
function openApproach(streets: Streets, s: Side, garage: boolean) {
  if (s.w < 2.35) return false
  const u = entranceOffset(s, garage)
  const half = garage ? Math.min(5.4, s.w - 0.71) / 2 : 0.5
  for (const depth of [0.2, 0.5, 1, 1.5]) {
    for (const offset of [0, -half, half]) {
      if (!clear(streets, s, u + offset, depth, false)) return false
    }
  }
  return true
}

function porch(streets: Streets, s: Side, complex: boolean, modern: boolean): Porch | undefined {
  const span = s.w / s.bays
  const width = Math.min(s.bays, complex ? 6 : 4) * span - 1.15
  const left = (s.w - width) / 2,
    right = s.w - left
  const spans = Math.max(1, Math.round(width / (modern ? 5.6 : 3.65)))
  for (const depth of [complex ? 1.85 : modern ? 2.38 : 2.12, 1.23]) {
    let ok = true
    const intervals = Math.ceil((width + 0.64) / 0.52)
    for (let i = 0; i <= intervals && ok; i++) {
      const u = left - 0.32 + (i * (width + 0.64)) / intervals
      ok =
        clear(streets, s, u, depth + 0.36, i % 3 === 0 || i === intervals) &&
        clear(streets, s, u, depth / 2, false) &&
        clear(streets, s, u, 0.18, false)
    }
    if (ok) return { side: s, left, right, depth, spans }
  }
}

function separate(a: Porch, b: Porch) {
  const [x, , z] = at(a.side, (a.left + a.right) / 2, 0, a.depth / 2)
  const [xx, , zz] = at(b.side, (b.left + b.right) / 2, 0, b.depth / 2)
  const radius = (p: Porch) => Math.hypot((p.right - p.left) / 2 + 0.32, p.depth / 2 + 0.33)
  return Math.hypot(x - xx, z - zz) > radius(a) + radius(b)
}

// Deliberately local. Preserve the old town, shops, major hotels and tall
// apartment blocks beyond the low estates on either side of the golf courses.
export function estate({ x, z, style, area, floors, p }: Lot) {
  if (style === 2 || style === 3 || area < 22 || (floors > 6 && area > 750)) return false
  if (x < -2110) return z > 900 && area < 3400
  if (x < -1050) return z > -120 && (z > 725 || area < 850)
  if (x < -780) return z > 525 && (z > 960 || area < 840)
  return x < -396 && ((z > 900 && area < 1300) || (z > 670 && !!houseSurvey(p)))
}

// The offline access survey needs the road-facing choice before overrides.
export function plan(h: Lot, streets: Streets, useApproach = true): Villa {
  const { x, z, p, area } = h
  // Coordinate seeds preserve an individual house when the map is recompiled.
  const seed = (Math.imul(Math.round(x * 100), 73856093) ^ Math.imul(Math.round(z * 100), 19349663)) >>> 0
  const rand = random(seed)
  const pick = (a: number[]) => a[Math.floor(rand() * a.length)]
  const pueblo =
    x > -1410 && x < -1255 && z > 1563 && z < 1736 && inside(x, z, puebloBoundary)
      ? new Map<Side, number[]>()
      : undefined
  const key = cornerKey(p)
  const record = !pueblo ? survey[key] : undefined
  const finish = record ? finishes[key] : undefined
  const fork = record ? forkPalette[key] : undefined
  // These wings face the inner patios on Calles 4A and 8. Their long
  // sheltered sides score well as gardens, but a porch would fill the void.
  const innerWing = record && (key === '126030,82080' || key === '113430,141395')
  const roofTone = record?.[0]
  const annex = !pueblo && area < 82 && (!record || h.floors === 1)
  const beachBlock = x > -1400 && x < -1110 && z > 1640 && area > 540
  const complex = beachBlock || area > 1190 || (area > 640 && (x < -2100 || z < 930))
  const modern =
    !pueblo && (roofTone ? roofTone === 4 : (paleRoof(x, z) ?? (beachBlock || rand() < (annex ? 0.46 : 0.34))))
  const arched = !modern && !annex && rand() < 0.55
  const floors = record
    ? h.floors
    : pueblo
      ? 2
      : annex
        ? 1
        : complex
          ? h.floors < 3
            ? h.floors
            : beachBlock
              ? 4
              : h.floors >= 4 && area > 1550
                ? 4
                : 3
          : h.floors === 1 && (!modern || area < 215)
            ? 1
            : 2
  const estimate = (annex ? 2.76 : modern ? 3.26 : 3.09) + 0.21 * rand()
  // Fit the partial fifth floor inside the existing camera clearance.
  const floor = fork?.[1] ?? (isCalle10(p) ? 2.87 : estimate)
  const module = (modern ? 4.25 : 3.53) + rand() * 0.47
  const sides = walls(p, module)
  let entry = sides[0],
    best = -Infinity
  const isGarage = (s: Side) => annex && s.w > 3.7 && seed % 4 !== 1
  const entrances: { side: Side; score: number }[] | undefined = record ? [] : undefined
  const gardens: { side: Side; score: number }[] = []
  for (const s of sides) {
    if (s.w < 2.3) continue
    const [px, , pz] = at(s, s.w / 2, 0, 0)
    const road = streets.nearest(px, pz)
    const facing = road
      ? ((road.z - pz) * s.ux - (road.x - px) * s.uz) / Math.max(1, Math.hypot(road.x - px, road.z - pz))
      : 0
    const drop = h.base - streets.height(px, pz) - 0.135
    const score = 17 * facing + Math.min(10, s.w) - (road?.edge ?? 25) * 0.6 - Math.max(0, drop - 0.48) * 9
    if (score > best) {
      best = score
      entry = s
    }
    entrances?.push({ side: s, score })
    if (pueblo) {
      // Keep private patios and the narrow entrance lane free of extruded
      // villa porches. Reserve 3D joinery for the visible street fronts.
      const [ax, , az] = at(s, s.w / 2, 0, 1)
      if ((road && road.edge < 19 && facing > 0.04) || puebloClearance(ax, az)) pueblo.set(s, [])
    } else if (!annex && !finish && !fork && !innerWing && s.w >= 5.55)
      gardens.push({ side: s, score: Math.min(18, s.w) + 5 * s.ux - 4 * facing })
  }
  if (entrances && !openApproach(streets, entry, isGarage(entry))) {
    // A short approach alone can lead into a closed patio between two wings.
    // Prefer an open frontage, keeping the best narrow lane as a fallback.
    const options = entrances
      .filter(({ side }) => openApproach(streets, side, isGarage(side)))
      .sort((a, b) => b.score - a.score)
    const front = options.find(({ side }) => {
      const u = entranceOffset(side, isGarage(side))
      return [3, 5, 7].every((d) => clear(streets, side, u, d, false))
    })
    entry = front?.side ?? options[0]?.side ?? entry
  }
  // A street can run behind a garden. Use the clear approach from the
  // plot's own entrance where the survey supports a single route.
  const preferred = record && useApproach ? approaches[key] : undefined
  if (preferred !== undefined) {
    const side = sides.find((s) => s.id === preferred)
    if (side && openApproach(streets, side, isGarage(side))) entry = side
  }
  gardens.sort((a, b) => b.score - a.score)
  const porches: Porch[] = []
  for (const g of gardens) {
    const chosen = porch(streets, g.side, complex, modern)
    if (chosen && porches.every((p) => separate(p, chosen))) porches.push(chosen)
    if (porches.length >= (complex ? 3 : 1)) break
  }
  // The survey slopes across many lots. Reference the doorway, retaining
  // a plinth on the downhill side rather than burying the front entrance.
  const span = entry.w / entry.bays
  const garage = isGarage(entry)
  const u = entranceOffset(entry, garage)
  // Keep the covered entrance between posts without moving the porch footprint.
  const cover = record && porches.find((p) => p.side === entry)
  if (cover) {
    const spacing = (cover.right - cover.left) / cover.spans
    const nearest = Math.round((u - cover.left) / spacing)
    if (Math.abs(u - cover.left - nearest * spacing) < 0.8) cover.spans++
  }
  const grade = (s: Side, along: number, depth: number) => {
    const [px, , pz] = at(s, along, 0, depth)
    return streets.height(px, pz) + 0.135
  }
  const ground = grade(entry, u, 0.4)
  const base = garage ? ground : Math.max(h.base - 0.37, clamp(h.base, ground - 0.02, ground + 0.13))
  if (pueblo) {
    // A long row can drop two metres. Step the ground-floor bays at the
    // party walls instead of hanging every threshold at one end's height.
    pueblo.set(entry, [])
    for (const [s, levels] of pueblo) {
      for (let i = 0; i < s.bays; i++) {
        const [px, , pz] = at(s, ((i + 0.5) * s.w) / s.bays, 0, 0.16)
        levels.push(streets.index ? streets.surface(px, pz) : grade(s, ((i + 0.5) * s.w) / s.bays, 0.16))
      }
    }
    return {
      p,
      area,
      base,
      seed,
      sides,
      entry,
      porches,
      floor,
      floors,
      top: base + floor * floors,
      threshold: Math.max(0.23, base - ground + 0.23),
      footing: 1.22,
      annex,
      complex,
      modern,
      arched,
      pueblo,
      lime: pick(wash),
      stone: pick(paintedTrim),
      timber: pick(wood),
      shutter: seed % 3 ? pick(wood) : 0x3f6259,
      clay: pick(clay),
    }
  }
  const threshold = Math.max(
    0.23,
    base - Math.min(ground, grade(entry, u - span * 0.32, 0.44), grade(entry, u + span * 0.32, 0.44)) + 0.23,
  )
  let footing = 1.22
  for (const { side, left, right, depth } of porches) {
    for (let i = 0; i <= 4; i++) {
      const q = left - 0.24 + ((right - left + 0.48) * i) / 4
      footing = Math.max(footing, base - Math.min(grade(side, q, 0), grade(side, q, depth + 0.14)) + 0.38)
    }
  }
  const garden = porches[0]?.side ?? gardens[0]?.side
  const tiers = record?.[1].length ? readTiers(record[1], p, sides, module, pitchedWings[key]) : undefined
  const upper =
    !record && !complex && floors === 2 && area >= 155 && garden && rand() < (modern ? 0.9 : 0.63)
      ? setback(p, garden, area, module)
      : undefined
  const villa: Villa = {
    p,
    area,
    base,
    threshold,
    footing,
    seed,
    sides,
    entry,
    porches,
    upper,
    tiers,
    floor,
    floors,
    top: base + floor * floors,
    shade: upper && seed % 5 <= (modern ? 3 : 1) ? pergola(upper, seed) : undefined,
    annex,
    complex,
    modern,
    arched,
    lime: modern ? (rand() < 0.5 ? 0xfffdf8 : 0xf1f0ea) : pick(lime),
    stone: pick(stone),
    timber: pick(wood),
    shutter: pick(shutters),
    clay:
      roofTone === 1
        ? pick([0xb3785c, 0xab6746, 0xb77850, 0x994f35])
        : roofTone === 2
          ? pick([0xda8152, 0xc66d4b, 0xdb8f60])
          : roofTone === 3
            ? pick([0xd9a579, 0xeac49b, 0xcc9974, 0xd09b76])
            : pick(clay),
  }
  if (fork) {
    const [profile, , lime, stone, timber, shutter, clay] = fork
    return { ...villa, fork: profile, lime, stone, timber, shutter, clay }
  }
  const patio = record && courtFinish(key)
  if (patio) return { ...villa, ...patio }
  if (!finish) return villa
  const [neighbour, plaster, trim, timber, shutter, tile] = finish
  return { ...villa, neighbour, lime: plaster, stone: trim, timber, shutter, clay: tile }
}
