import type { V } from '../world/batch.ts'
import { finish, type Work } from './finishes.ts'
import type { Gate } from './layout.ts'

type Local = (u: number, h: number, d: number) => V
const graphite = 0x333635,
  chalk = 0xfffef6,
  limestone = 0xded3bf,
  bronze = 0x987957

// Lot 563, Calle 8. IGN PNOA MA July 2025 (CC BY 4.0 scne.es) shows
// a pale flat cover about 2.8 m deep. Fit it between the extant returns.
// The slats, joinery and recessed lighting echo the two garden studios.
export function galleryEntrance(m: Work, g: Gate, local: Local, fine: boolean) {
  const seat = 2.69,
    width = 2 * (g.half + g.post / 2 + 0.29)
  const block = (u: number, h: number, d: number, w: number, rise: number, depth: number, color: number) =>
    m.box(...local(u, h, d), w, rise, depth, color, g.ux, g.uz, true)

  // Lintels are level. Only the bottom edge of each graphite shoe
  // follows the surveyed 137 mm fall between hinge axes on this apron.
  const foot = (u: number) => 0.108 - 0.137 * (0.5 + u / (2 * g.half))
  const jamb = g.half - g.post / 2
  const head = 2.14,
    rail = 0.29

  if (!fine) {
    // Cast fascia, shadow joint and thin overhanging folded cap.
    block(0, seat + 0.171, -0.43, width, 0.222, 2.78, chalk)
    block(0, seat + 0.302, -0.43, width - 0.074, 0.04, 2.706, 0x77756b)
    block(0, seat + 0.35, -0.43, width + 0.046, 0.056, 2.826, 0xf8f6ef)
    // Split the soffit around the recessed slot. It remains open from
    // below even when the small fittings are culled.
    block(0, seat + 0.03, -0.637, width - 0.12, 0.06, 2.246, 0xe9e1d1)
    block(0, seat + 0.03, 0.792, width - 0.12, 0.06, 0.216, 0xe9e1d1)
    block(0, seat + 0.051, 0.585, width - 0.12, 0.018, 0.198, graphite)
  } else {
    for (const u of [-2.4, -0.8, 0.8, 2.4]) {
      const light = (x: number, d: number) => local(u + x, seat + 0.039, 0.585 + d)
      m.glass(light(-0.072, -0.065), light(0.072, -0.065), light(0.072, 0.065), light(-0.072, 0.065))
    }
  }

  for (const sign of [-1, 1]) {
    const pier = sign * g.half
    if (!fine) {
      // Recess the support neck into the underside of the lintel.
      block(pier, (seat - 0.39) / 2, 0, g.post, seat + 0.25, 0.65, chalk)
      block(pier, seat - 0.035, 0, g.post - 0.076, 0.07, 0.566, graphite)
      block(pier, foot(pier) - 0.163, 0, g.post + 0.026, 0.55, 0.676, limestone)
    } else {
      for (const h of [0.47, 1.84]) block(sign * (jamb - 0.014), h, -0.086, 0.172, 0.105, 0.073, graphite)
      continue
    }

    // Two closed leaves. Stop the frame at the inside of the original
    // jambs and retain a narrow centre seam. The openings are real voids.
    const inner = 0.014,
      outer = jamb - 0.018
    const mid = (sign * (inner + outer)) / 2
    block(mid, head + 0.052, 0, outer - inner, 0.104, 0.13, graphite)
    const l = mid - (outer - inner) / 2,
      r = mid + (outer - inner) / 2
    for (const side of [-1, 1]) {
      const a = side === 1 ? l : r,
        b = side === 1 ? r : l,
        d = 0.065 * side
      m.quad(local(a, foot(a), d), local(b, foot(b), d), local(b, rail, d), local(a, rail, d), graphite)
      m.quad(local(b, foot(b), d), local(b, foot(b), -d), local(b, rail, -d), local(b, rail, d), graphite)
    }
    m.quad(local(l, rail, 0.065), local(r, rail, 0.065), local(r, rail, -0.065), local(l, rail, -0.065), 0x535752)
    m.quad(
      local(l, foot(l), -0.065),
      local(r, foot(r), -0.065),
      local(r, foot(r), 0.065),
      local(l, foot(l), 0.065),
      graphite,
    )

    const stile = (u: number, w: number) => block(sign * u, (rail + head) / 2, 0, w, head - rail, 0.128, graphite)
    stile(inner + 0.109, 0.218)
    stile(outer - 0.046, 0.092)

    // Crop one board from the shared timber strip per fin. The darker
    // returns give the screen depth on the oblique approach from Calle 16.
    const start = inner + 0.218,
      pitch = (outer - 0.092 - start) / 14
    for (let i = 0; i < 14; i++) {
      const u = sign * (start + (i + 0.5) * pitch)
      const a = u - 0.047,
        b = u + 0.047
      const offset = (((i * 7 + (sign + 1) * 2) % 16) + 0.125) / 16
      const tint = [0xb27b55, 0xaa7452, 0xad7853, 0xb9855d][i % 4]
      for (const side of [-1, 1]) {
        const x = side === 1 ? a : b,
          xx = side === 1 ? b : a,
          d = side * 0.051
        m.face(
          local(x, rail, d),
          local(xx, rail, d),
          local(xx, head, d),
          local(x, head, d),
          tint,
          finish.timber,
          12 / 256,
          offset,
          0.73,
          0.97,
        )
        m.quad(local(xx, rail, d), local(xx, rail, -d), local(xx, head, -d), local(xx, head, d), 0x77523c)
      }
    }
  }

  if (!fine) return
  // Bronze pulls, video entry and a weather hood over the mail slot.
  for (const side of [-1, 1]) {
    const u = side * 0.126
    for (const h of [0.78, 1.42]) block(u, h, 0.102, 0.033, 0.032, 0.083, bronze)
    block(u, 1.1, 0.148, 0.035, 0.802, 0.035, bronze)
  }
  const plate = (u: number, y: number, d: number, w: number, h: number, color: number) => {
    const p = (s: number, t: number) => local(u + (s * w) / 2, y + (t * h) / 2, d)
    m.quad(p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), color)
  }
  block(g.half, 1.356, 0.339, 0.176, 0.368, 0.048, graphite)
  plate(g.half, 1.43, 0.366, 0.146, 0.141, 0x161d21)
  plate(g.half, 1.44, 0.37, 0.048, 0.048, 0x68777a)
  plate(g.half, 1.252, 0.367, 0.097, 0.036, 0xc0b5a2)
  block(-g.half, 1.078, 0.339, 0.373, 0.157, 0.052, graphite)
  plate(-g.half, 1.093, 0.368, 0.308, 0.044, 0x111719)
  block(-g.half, 1.144, 0.383, 0.368, 0.023, 0.066, bronze)
}
