import type { Batch } from '../world/batch.ts'
import { at } from './plan.ts'
import type { Side, Villa } from './plan.ts'

// Six residential blocks between Calle 10 and Calle 12. The PNOA image
// shows the landward approaches, not individual doors. These are inferred
// common entrances, fitted to the existing bays away from the parked cars.
// Wall id -> bay and threshold above the shared datum, in metres. The
// surface on the long stepped block rises almost 70 cm across the frontage.
type Lobby = [bay: number, rise: number, step?: number]
type Front = Partial<Record<number, Lobby>>
const fronts: Record<number, [z: number, walls: Front]> = {
  [-1265.85]: [1864.3, { 52: [1, 0.41], 60: [1, 0.42] }],
  [-1301.05]: [1826.41, { 32: [0, 0.74], 40: [1, 0.34] }],
  [-1195.25]: [1783, { 74: [0, 0.28], 86: [1, 0.4] }],
  [-1244.83]: [1704.76, { 2: [1, 0.1, 0.16], 10: [1, 0.19], 18: [2, 0.56], 26: [0, 0.49], 34: [1, 0.15] }],
  [-1223.2]: [1732.15, { 44: [0, 0.34], 60: [0, 0.48] }],
  [-1248.7]: [1688.25, { 50: [1, 0.51], 66: [1, 0.18] }],
}

export function apartmentFront(v: Villa) {
  if (!v.complex || v.p[0] < -1310 || v.p[0] > -1190) return
  const front = fronts[v.p[0]]
  if (front && v.p[1] === front[0]) return front[1]
}

// A single bay with an open reveal. The doors sit behind the wall plane,
// so the entrance reads in silhouette even outside the trim stream.
export function lobby(v: Villa, s: Side, [bay, rise, step]: Lobby, solid: Batch, atlas?: Batch) {
  const span = s.w / s.bays
  const u = (bay + 0.5) * span
  const sill = v.base + rise
  const h = Math.min(2.44, v.floor - rise - 0.18)
  const frame = v.seed % 2 ? 0x3b4943 : 0x493b30
  const stone = v.seed % 3 ? 0xd9c5ac : 0xd2c7b9
  const point = (x: number, y: number, d: number) => at(s, u + x, sill + y, d)
  const box = (x: number, y: number, d: number, w: number, height: number, depth: number, color: number) => {
    const [px, py, pz] = point(x, y, d)
    solid.box(px, py, pz, w, height, depth, color, s.ux, s.uz, true)
  }
  const face = (
    x: number,
    y: number,
    d: number,
    w: number,
    height: number,
    color: number,
    shade = 1,
    light = 1,
  ) => {
    const a = x - w / 2,
      b = x + w / 2
    solid.quad(
      point(a, y, d),
      point(b, y, d),
      point(b, y + height, d),
      point(a, y + height, d),
      color,
      1,
      1,
      0,
      0,
      shade,
      light,
    )
  }

  if (!atlas) {
    // Bronze pulls, intercom and a ventilated service cupboard. Keep the
    // small fittings in the existing close-range batch.
    for (const sign of [-1, 1]) {
      box(sign * 0.105, 1.02, -0.3, 0.037, 0.54, 0.13, 0xc9a16a)
      face(sign * 0.46, 0.09, -0.324, 0.79, 0.14, 0x867561)
    }
    box(1.19, 1.37, 0.344, 0.21, 0.46, 0.065, 0x484740)
    face(1.19, 1.42, 0.382, 0.16, 0.12, 0xa99e85)
    for (let i = 0; i < 4; i++) face(1.19, 1.2 + i * 0.05, 0.383, 0.108, 0.02, 0xede0c1)
    const cupboard = (s.id + v.seed) % 3 === 0
    if (cupboard) {
      box(-1.19, 0.78, 0.342, 0.34, 0.72, 0.055, 0x837d70)
      face(-1.19, 0.446, 0.376, 0.297, 0.67, 0xb6b1a4)
      for (let j = 0; j < 5; j++) face(-1.19, 0.51 + 0.05 * j, 0.383, 0.21, 0.016, 0x575b53)
    } else {
      box(-1.19, 1.79, 0.377, 0.15, 0.36, 0.13, frame)
      face(-1.19, 1.68, 0.45, 0.12, 0.22, 0xffdfa4)
    }
    return
  }

  // Carry the plaster down to the existing plinth, leaving a 1.88 m
  // opening. Deep stone returns close the sides and a projecting slab
  // covers the landing. The top strip joins the unaltered upper storeys.
  const wing = span / 2 - 0.94
  for (const sign of [-1, 1]) {
    face(sign * (0.94 + wing / 2), -rise, 0, wing, v.floor, v.lime, 0.7, 1)
    box(sign * 1.19, (h - rise) / 2, -0.03, 0.5, h + rise, 0.7, stone)
  }
  face(0, h, 0, 1.88, v.floor - rise - h, v.lime)
  box(0, h + 0.075, 0.47, 3.18, 0.15, 1.8, v.lime)
  box(0, h - 0.032, 0.35, 2.8, 0.065, 1.47, frame)
  face(0, 0, -0.36, 1.89, h, frame, 0.53, 0.82)
  const glass = Math.min(1.68, h - 0.49)
  // Use the clear two-leaf panel from the existing villa reflection atlas.
  const pane = (x: number, y: number) => point(x, 0.295 + y, -0.338)
  atlas.quad(pane(-0.85, 0), pane(0.85, 0), pane(0.85, glass), pane(-0.85, glass), 0xffffff, 1, 1, 0, 35 * 16)
  face(0, 0.29, -0.327, 0.09, glass + 0.01, frame)
  if (h > 2.3) for (const sign of [-1, 1]) face(sign * 0.456, 2.05, -0.34, 0.787, h - 2.19, 0x7896a0, 0.6, 0.91)

  // Only the downhill end needs a second tread.
  const drop = rise + 0.36
  box(0, -drop / 2, 0.29, 2.97, drop, 1.42, 0xc8b49c)
  if (step) box(0, -step - 0.16, 1.17, 2.97, 0.32, 0.34, stone)
}
