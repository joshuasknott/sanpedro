import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import type { Work } from './finishes.ts'
import type { Solid } from './layout.ts'

// IGN PNOA MA (scne.es, CC BY 4.0). Four transverse rows just south
// of the slatted shades. Set the east edge in from the villa coping.
// Pitch, support spacing and clearance under the panels are inferred.
const s = 0.06678,
  c = Math.sqrt(1 - s * s)
function point(u: number, d: number, y: number): V {
  return [-1066.241 + c * u - s * d, y, 1236.818 + s * u + c * d]
}

const beams = [8.96, 12.78]
const back = 32.14
export const umbriaSolids: Solid[] = beams.flatMap((u) =>
  [24.16, 28.16, back].map((d) => {
    const [x, , z] = point(u, d, 0)
    return { x, z, r: 0.21 }
  }),
)

const chalk = 0xf9f7ef
const alloy = 0x949fa2
const west = 8.62,
  gutter = 9.12,
  east = 13.72
const north = 23.72,
  south = 35.28

// Each rack sits on two purlins. Leave daylight through the intervals,
// with separate pale module backs and a folded grey rim seen from below.
function rack(m: Work, fine: boolean, d: number, y: number) {
  const panel = (u: number, t: number, h: number): V => point(u, d + t, y + 0.28 - 0.08 * t + h)
  const a = 9.16,
    pitch = 1.12,
    b = a + 4 * pitch
  const length = 2.2
  if (!fine) {
    for (const t of [0.23, length - 0.23]) {
      const h = 0.28 - 0.08 * t
      const [x, mid, z] = point((gutter + east) / 2, d + t, y + h / 2)
      m.box(x, mid, z, east - gutter, h, 0.18, chalk, c, s, true)
    }
    const rim = (h: number) => [panel(a, length, h), panel(b, length, h), panel(b, 0, h), panel(a, 0, h)] as const
    const lo = rim(0),
      hi = rim(0.065)
    m.quad(...hi, alloy)
    m.quad(lo[3], lo[2], lo[1], lo[0], 0x909698)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      m.quad(lo[i], lo[j], hi[j], hi[i], 0xb4bdbe)
    }
  }
  for (let j = 0; j < 4; j++) {
    const l = a + pitch * j + 0.022,
      r = l + pitch - 0.044
    if (fine)
      m.quad(
        panel(l, 0.03, -0.009),
        panel(r, 0.03, -0.009),
        panel(r, length - 0.03, -0.009),
        panel(l, length - 0.03, -0.009),
        0xd3d6d2,
      )
    else
      m.quad(
        panel(l, length - 0.03, 0.076),
        panel(r, length - 0.03, 0.076),
        panel(r, 0.03, 0.076),
        panel(l, 0.03, 0.076),
        j % 2 ? 0x2d3d4c : 0x334452,
      )
  }
}

export function umbria(streets: Streets, m: Work, fine: boolean) {
  const ground = umbriaSolids.map((p) => streets.surface(p.x, p.z))
  const lintel = Math.max(...ground) + 2.72
  for (const [i, { x, z }] of umbriaSolids.entries()) {
    const foot = ground[i]
    if (fine) {
      m.box(x, foot + 0.015, z, 0.29, 0.19, 0.29, 0xd4cabb, c, s)
      m.box(x, foot + 0.13, z, 0.236, 0.04, 0.236, 0x717a7c, c, s)
    } else {
      m.box(x, (foot - 0.065 + lintel) / 2, z, 0.18, lintel - foot + 0.065, 0.18, chalk, c, s)
    }
  }
  const seat = lintel + 0.29
  if (!fine) {
    for (const u of beams) {
      const [x, y, z] = point(u, (north + south) / 2, lintel + 0.145)
      m.box(x, y, z, 0.222, 0.29, south - north, chalk, c, s, true)
      // A tapered haunch under each cantilever keeps the southern
      // approach free of posts. Its two ends meet the column and beam.
      const toe = (w: number) => point(u + w, back + 0.09, lintel - 0.34)
      const heel = (w: number) => point(u + w, back + 0.09, lintel)
      const tip = (w: number) => point(u + w, back + 1.43, lintel)
      m.quad(toe(-0.081), toe(0.081), tip(0.081), tip(-0.081), 0xe1ded5)
      for (const w of [-0.081, 0.081]) {
        const i = m.vertex(toe(w), chalk)
        const a = m.vertex(heel(w), chalk),
          b = m.vertex(tip(w), chalk)
        if (w > 0) m.triangle(i, a, b)
        else m.triangle(i, b, a)
      }
    }
    // Broad west gutter and the pale end visible beyond the last row.
    const [x, y, z] = point((west + gutter) / 2, (north + south) / 2, seat + 0.15)
    m.box(x, y, z, gutter - west, 0.3, south - north, 0xeaeae5, c, s, true)
    const [ex, ey, ez] = point((gutter + east) / 2, south - 0.235, seat + 0.117)
    m.box(ex, ey, ez, east - gutter, 0.234, 0.47, chalk, c, s, true)
  }
  for (const d of [23.84, 26.61, 29.42, 32.31]) rack(m, fine, d, seat)
}
