import type { Streets } from '../world/town.ts'
import { at, type Side } from '../villas/plan.ts'
import { face } from '../villas/neighbours.ts'
import { lampUV } from '../world/windows.ts'
import { coping, dark, type Model } from './model.ts'

interface Landing {
  x: number
  z: number
  ux: number
  uz: number
  top: number
  count: number
  rise: number
}

const width = 1.48,
  tread = 0.294,
  // A walker stops 31 cm from the building. Leave standing space
  // behind the first nosing even at the lowest single-step doors.
  threshold = 0.35
const built = new WeakMap<Streets, Landing[]>()

// Both the foot contact and the visible edges use the same treads. Keep
// these independent of the underlying terrain used to fit the side cheeks.
export function landingHeight(streets: Streets, x: number, z: number) {
  if (x < -1559 || x > -1448 || z < 762 || z > 874) return
  const doors = built.get(streets)
  if (!doors) return
  for (const p of doors) {
    const a = x - p.x,
      b = z - p.z
    if (Math.abs(a) > 1.7 || Math.abs(b) > 1.7 || Math.abs(a * p.ux + b * p.uz) > width / 2) continue
    const d = b * p.ux - a * p.uz
    if (d >= 0 && d < threshold + p.count * tread)
      return p.top - Math.max(0, Math.floor((d - threshold) / tread)) * p.rise
  }
}

export function landings(streets: Streets, m: Model) {
  const doors: Landing[] = []
  built.set(streets, doors)
  return (s: Side, u: number, floor: number, soffit: number) => {
    const [x, , z] = at(s, u, 0, 0)
    const surface = (offset: number, d: number) => {
      const [a, , b] = at(s, u + offset, 0, d)
      return streets.surface(a, b) + 0.006
    }
    // One side of the court rises by over half a metre. The uphill
    // entrance meets the pavement directly, others need up to four treads.
    const apron = surface(0, 0.75)
    const top = Math.max(floor - 0.02, apron + 0.046)
    const count = Math.min(4, Math.max(1, Math.ceil((top - apron) / 0.157)))
    const low = surface(0, threshold + tread * count)
    const rise = (top - low) / count
    doors.push({ x, z, ux: s.ux, uz: s.uz, top, rise, count })
    const l = u - width / 2,
      r = u + width / 2
    const p = (u: number, y: number, d: number) => at(s, u, y, d)
    for (let i = 0; i < count; i++) {
      const rear = i ? threshold + i * tread : 0,
        d = threshold + (i + 1) * tread
      const high = top - i * rise
      const bottom =
        i < count - 1 ? high - rise : Math.min(low, surface(-width / 2, d), surface(width / 2, d)) - 0.038
      const tint = i % 2 ? 0xdfceae : 0xe8d9be
      // The lamp is over the landing. Fade its light down the treads
      // without adding a per-door light, shadow pass or overlay.
      const spill = (v: number) => 0.19 / (1 + 3.6 * v * v)
      m.fine.quad(
        p(l, high, d),
        p(r, high, d),
        p(r, high, rear),
        p(l, high, rear),
        tint,
        0,
        spill(rear) - spill(d),
        lampUV,
        spill(d),
        1,
        0.79,
      )
      face(m.fine, s, u, bottom, d, width, high - bottom, 0xc2aa91, 0.71, 0.91)
      for (const end of [l, r]) {
        m.fine.quad(p(end, low - 0.08, rear), p(end, low - 0.08, d), p(end, high, d), p(end, high, rear), 0xb7a58c)
      }
    }
    // Fixed light next to the wide door, with threshold and metal pull.
    face(m.fine, s, u + 0.312, floor, 0.081, 0.057, 2.28, dark)
    face(m.fine, s, u + 0.219, floor + 0.76, 0.107, 0.035, 0.46, 0xd2b16f)
    face(m.fine, s, u + 0.89, floor, 0.078, 0.048, 2.28, dark)
    face(m.fine, s, u - 0.89, floor, 0.078, 0.048, 2.28, dark)
    face(m.fine, s, u, floor + 2.17, 0.078, 1.78, 0.053, dark)
    face(m.fine, s, u + 1.09, floor + 1.32, 0.026, 0.147, 0.31, 0x494445)
    const panel = (x: number, h: number) => p(u + 1.09 + x, floor + h, 0.037)
    m.fine.quad(
      panel(-0.054, 1.39),
      panel(0.054, 1.39),
      panel(0.054, 1.57),
      panel(-0.054, 1.57),
      coping,
      0,
      0,
      lampUV,
      0.74,
    )
    const down = (x: number, d: number) => p(u + x, soffit - 0.004, d)
    m.fine.quad(down(-0.14, 0.2), down(0.14, 0.2), down(0.14, 0.34), down(-0.14, 0.34), coping, 0, 0, lampUV, 1.16)
  }
}
export type Doorstep = ReturnType<typeof landings>
