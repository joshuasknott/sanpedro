import { Grid } from '../math.ts'
import { isLandmarkArea } from '../landmarks/sites.ts'
import type { Streets } from '../world/town.ts'
import type { Frame, Track } from './path.ts'
import { shift } from './path.ts'
import { ink, streetPlate, streetSlot, type StreetNumber } from './atlas.ts'

export const bendFeet = [-0.629, 0, 0.846] as const

export interface Post extends Frame {
  slot: number
  span: number
  extra?: 'signal' | 'led' | 'circle'
  size: number
}

/** Check both adjacent roads at a median and both extremities of a large
 * board. Do not plant a mast in a junction fillet or a building corner. */
export class Sites {
  posts: Post[] = []
  solids: { x: number; z: number; r: number }[] = []
  private space = new Grid<Post>(8)
  private streets: Streets
  private occupied: (x: number, z: number) => boolean
  constructor(streets: Streets, occupied?: (x: number, z: number) => boolean) {
    this.streets = streets
    this.occupied = occupied ?? ((x, z) => !!streets.index && streets.surface(x, z) - streets.height(x, z) < 0.075)
  }

  private clear(x: number, z: number, margin: number) {
    const list = this.streets.roads.at(x, z)
    if (!list.length) return false
    for (const p of list) {
      const a = x - p.x,
        b = z - p.z
      const t = Math.min(p.length, Math.max(0, a * p.dx + b * p.dz))
      if ((a - p.dx * t) ** 2 + (b - p.dz * t) ** 2 < (p.road.width * 0.5 + margin) ** 2) return false
    }
    return true
  }

  place(p: Frame, slot: number, extra?: Post['extra'], size = 1): boolean {
    const board = slot >= ink.guide && slot < ink.street
    const span =
      slot === ink.bend
        ? 2.92
        : board
          ? 2.22 * size
          : slot === ink.walk
            ? 1.32 * size
            : streetPlate(slot)
              ? 1.12
              : (slot === ink.yield || slot === ink.works ? 0.86 : extra === 'signal' ? 0.32 : 0.66) * size
    const s = this.streets,
      { x, z } = p
    if (z >= s.shore(x) - 5 || isLandmarkArea(x, z, span / 2)) return false
    for (const q of this.space.at(x, z)) {
      if ((q.x - x) ** 2 + (q.z - z) ** 2 < (1.4 + (span + q.span) * 0.5) ** 2) return false
    }
    if (s.inBuilding(x, z) || !this.clear(x, z, 0.48)) return false
    for (const side of [-1, 1]) {
      const end = shift(p, side * (span * 0.5 + 0.06))
      if (s.inBuilding(end.x, end.z) || !this.clear(end.x, end.z, 0.12)) return false
    }
    // The road union rounds tight inside corners and can swallow narrow
    // medians. Check the rendered surface under each foot as well as the
    // nominal centreline clearance. A bare test survey may lack the mesh.
    const foot = board ? span * 0.305 : 0
    const feet = slot === ink.bend ? bendFeet : board ? [-foot, foot] : [0]
    for (const r of feet) {
      const q = shift(p, r)
      if (this.occupied(q.x, q.z)) return false
    }
    const post = { ...p, slot, span, extra, size }
    this.space.add(x, z, post, 6)
    this.posts.push(post)
    for (const r of feet) {
      const q = shift(p, r)
      this.solids.push({ x: q.x, z: q.z, r: extra === 'signal' ? 0.11 : 0.082 })
    }
    return true
  }

  beside(t: Track, s: number, dir: number, slot: number, extra?: Post['extra'], size = 1, side = 1) {
    const big = slot >= ink.guide && slot < ink.street
    const base = t.side + (big ? 1.11 * size + 0.55 : extra === 'signal' ? 0.65 : 0.78)
    const shifts = big ? [0, -3, 3, -6, 6, -10, 10] : [0, -0.9, 0.8, -1.9, 1.75, -3.4]
    for (const along of shifts) {
      const station = s + dir * along
      if (station < 0 || station > t.length) continue
      const frame = t.tangent(station, dir, 1.6)
      for (const extraWidth of [0, 0.55]) {
        if (this.place(shift(frame, side * (base + extraWidth)), slot, extra, size)) return true
      }
    }
    // The only surviving islands at these two Ronda arms are offset
    // along the roundabout. Use their surveyed local wedge positions.
    if (slot === ink.yield) {
      const f = t.tangent(s, dir)
      if (t.road.id === 610029441 && this.place({ ...f, x: 529.6, z: -774.3 }, slot, extra, size)) return true
      if (t.road.id === 1229865949 && this.place({ ...f, x: 588.65, z: -731.94 }, slot, extra, size)) return true
    }
    // Some mapped ramps share the full apron with a frontage road. There
    // is no island between them. Move their mapped controls onto the verge.
    if (t.road.id === 77955078 || t.road.id === 1229865949 || t.road.id === 262676674) {
      for (const adjust of [0, -3, -6.5, -8]) {
        const f = t.tangent(s + adjust, dir, 1.6)
        for (let offset = 3.5; offset <= 8.5; offset += 0.5) {
          if (this.place(shift(f, base + offset), slot, extra, size)) return true
        }
      }
    }
    return false
  }
}

// Way ID, metres from the start of the way, facing, panel. On ramps the
// names follow OSM destination tags. On city streets they follow the actual
// route to the Bulevar, beaches and town. All panels are original artwork.
const guides: [number, number, number, number][] = [
  [29137288, 544, 1, 0],
  [551727674, 202, 1, 0],
  [610214836, 193, 1, 1],
  [1566820242, 438, 1, 1],
  [77955804, 237, 1, 2],
  [551727675, 212, 1, 9],
  [1573144990, 320, 1, 0],
  [1566784874, 264, 1, 9],
  [1495096053, 208, 1, 10],
  [262676471, 96, 1, 2],
  [77955078, 41, 1, 4],
  [262676674, 54, 1, 4],
  [29141507, 202, 1, 5],
  [176242843, 20, 1, 6],
  [1229865948, 56, 1, 6],
  [262676676, 82, 1, 3],
  [476767867, 69, 1, 3],
  [62183666, 72, 1, 7],
  [77961172, 120, 1, 11],
  [29183869, 33, 1, 7],
  [888604857, 135, 1, 12],
  [97674729, 167, 1, 13],
  [1573674983, 403, 1, 14],
  [1573674983, 172, 1, 5],
  [1572432740, 219, 1, 4],
  [187611980, 123, -1, 8],
  [77958874, 107, -1, 15],
  [63223341, 99, 1, 20],
  [63223304, 77, 1, 8],
  [63223304, 593, 1, 16],
  [63223304, 715, -1, 17],
  [576772588, 42, 1, 18],
  [1379142742, 36, -1, 19],
]

export function wayfinding(tracks: Track[], sites: Sites) {
  const byId = new Map(tracks.map((t) => [t.road.id, t]))
  for (const [id, s, dir, number] of guides) {
    const t = byId.get(id)
    if (!t) continue
    const scale = t.fast ? 1.52 : number >= 16 ? 0.78 : t.road.rank === 3 ? 1.15 : 0.97
    const panel = ink.guide + number * 2
    // Larger beach panels only where both feet and corners have room.
    if (number >= 16 && number <= 18 && sites.beside(t, s, dir, panel, undefined, 1.03)) continue
    sites.beside(t, s, dir, panel, undefined, scale)
  }

  // Way, station, verge relative to way direction, street, optional turn
  // in degrees. Cant corner plates into the approach. A quarter turn shows
  // the through street across the head of a T, as at Calle 7 / Calle 4.
  const blades: [number, number, number, StreetNumber, number?][] = [
    [63225150, 6.5, -1, '16', 68],
    [63225150, 498, 1, '16', -2],
    [63223304, 1192, 1, '8', 90],
    [63223341, 346, -1, '4', -45],
    [187611979, 4.2, -1, '14', 70],
    [187611979, 548, 1, '14', 61],
    [187611988, 10, -1, '14B', 85],
    [187611992, 7, 1, '15', -84],
    [77958874, 81, -1, '4', 90],
    [63225159, 742, -1, '7', -67],
    [63225159, 16, -1, '7', -67],
    [63225155, 298, -1, '6', 48],
    [63225157, 839, -1, '5', -24],
    [63225157, 420, -1, '5', 32],
    [63225155, 481, 1, '6', 34],
    [66496549, 12, -1, '6A', 80],
    [63223341, 225, 1, '4'],
    [63223304, 191, 1, '8'],
    [63223304, 646, -1, '8'],
    [1379142738, 14, 1, '9'],
    [1379142736, 19, -1, '9'],
    [576772588, 24, 1, '9'],
    [63223349, 32, 1, '9A'],
    [1379142744, 11, 1, '9B'],
    [1379142740, 13, 1, '10'],
    [576772584, 110, -1, '11'],
    [63223350, 17, 1, '12'],
  ]
  for (const [id, s, dir, number, turn] of blades) {
    const t = byId.get(id)
    if (!t) continue
    const slot = streetSlot(number)
    if (!turn) {
      sites.beside(t, s, dir, slot)
      continue
    }
    const f = t.tangent(s, dir)
    const a = (turn * Math.PI) / 180
    const dx = f.dx * Math.cos(a) - f.dz * Math.sin(a)
    const dz = f.dz * Math.cos(a) + f.dx * Math.sin(a)
    for (const offset of [0.78, 1.33]) {
      if (sites.place({ ...shift(f, t.side + offset), dx, dz }, slot)) break
    }
  }
  if (byId.has(63223304)) sites.place({ x: -1609.42, z: 1050.54, dx: -0.8, dz: 0.6 }, ink.bend)
  const end = byId.get(187611992)
  if (end) sites.beside(end, 15, 1, ink.deadEnd, undefined, 0.9)
  const spur = byId.get(187611988)
  if (spur) sites.beside(spur, 18, 1, ink.deadEnd, undefined, 0.9, -1)
  // From Calle 7, turn right off Calle 6 for the beach footway at the
  // end of 6A (614282761). The reverse face points left from Calle 3.
  const beach = byId.get(63225155)
  if (beach) sites.beside(beach, 161, -1, ink.walk)
  const loop = byId.get(63223349)
  if (loop) {
    // The public access spur at the south end of Calle 9A feeds OSM
    // track 614282765. The shore team owns the actual beach markers.
    if (!sites.beside(loop, 138.5, 1, ink.walk, undefined, 1.24)) sites.beside(loop, 138.5, 1, ink.walk)
    sites.beside(loop, 221, 1, ink.works, undefined, 0.98)
  }
}
