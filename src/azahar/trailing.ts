import type { Frame, Site } from '../heritage/site.ts'
import { random, TAU } from '../math.ts'

// Longer runners spill down the street side. The courtyard lip has
// only small tufts, with most of the white fascia still visible.
export function trailing(site: Site, p: Frame, span: number, y: number, face: number) {
  const m = site.fine
  const street = face < 1
  const r = random(street ? 13379 : 1405)
  const greens = [0x57752d, 0x72913c, 0x45672c, 0x789441, 0x648438]
  const point = (u: number, h: number, d: number) => p(u, y + h, face + d)
  const stem = (x: number, h: number, d: number, width: number) => {
    const a = m.vertex(point(x - width, h, d - width * 0.5), 0x45562a)
    const b = m.vertex(point(x + width, h, d + width * 0.5), 0x697538)
    return [a, b]
  }
  m.quad(
    point(-0.21, 0.05, -0.192),
    point(span + 0.21, 0.05, -0.192),
    point(span + 0.21, 0.05, -0.05),
    point(-0.21, 0.05, -0.05),
    0x544c39,
  )

  for (let i = 0; i < 8; i++) {
    const root = (span * (i + 0.17 + r() * 0.08)) / 7.45
    const fall = street ? 0.467 + r() * 0.432 : 0.081 + r() * 0.083
    const lean = (r() - 0.5) * 0.214
    const hand = r() < 0.5 ? -1 : 1

    if (street) {
      // Sky occlusion follows each root down the render, even when the
      // lintel faces away from the sun. Stop short of the opening.
      const drop = Math.min(0.684, fall)
      const at = (side: number, t: number) => point(root + side * (0.306 - 0.095 * t) + t * lean, -t * drop, -0.017)
      site.veil.quad(at(-1, 0), at(1, 0), at(1, 1), at(-1, 1), 0xffffff, 1, 0.472, 2, -0.236)
    }

    // A pair of long pendants, arched side shoots and short, airy tips.
    for (let j = 0; j < (street ? 8 : 5); j++) {
      const side = j % 2 ? hand : -hand
      let length = fall
      if (j === 1) length *= 0.8 + r() * 0.18
      else if (j >= 5) length *= 0.23 + r() * 0.26
      else if (j >= 2) length *= 0.55 + r() * 0.34
      const spread = side * (j < 2 ? 0.025 + r() * 0.054 : 0.048 + r() * 0.114)
      const start = root + side * r() * 0.047
      const bow = 0.046 + r() * 0.09
      const phase = r() * TAU
      const color = greens[Math.floor(r() * greens.length)]
      const nodes = 2 + Math.round(19 * length)
      // Clear the coping before bending down. Share both edges of each
      // stem segment and taper to a thread between the final leaflets.
      let [a, b] = stem(start, 0.05, -0.086, 0.003)
      for (let k = 0; k <= nodes; k++) {
        const t = (k + (k > 0 && k < nodes ? 0.48 * (r() - 0.5) : 0)) / nodes
        const arc = t * (2 - t)
        const x = start + spread * arc + lean * t + 0.019 * Math.sin(phase + 6 * t)
        const h = 0.051 - length * t ** 1.1
        const d = 0.03 + bow * arc * (1.38 - t) + 0.014 * Math.sin(phase + t * 8)
        const [nextA, nextB] = stem(x, h, d, 0.003 - 0.0019 * t)
        m.triangle(a, b, nextB)
        m.triangle(a, nextB, nextA)
        a = nextA
        b = nextB
        if (k === 0) continue

        // The shoulder catches the light before the blade turns down.
        // Split some into two fine points and leave gaps at the ends.
        for (const sign of [-1, 1]) {
          if (k === nodes && sign === side) continue
          const size = (0.077 + r() * 0.048) * (1 - 0.16 * t)
          const dx = size * sign * (0.29 + r() * 0.48) + spread * 0.14
          const dz = Math.max(0.008 - d, size * (r() * 0.85 - 0.22))
          const drop = size * (0.31 + 0.44 * r() + t * 0.37)
          const width = size * (0.075 + r() * 0.053)
          const light = (0.79 + r() * 0.34) * (0.93 + t * 0.29)
          const leaf = (u: number, v: number, depth: number, value: number) =>
            m.vertex(point(x + u, h - v, d + depth), color, 0, 0, value * light)
          const base = leaf(0, 0, 0, 0.57)
          const left = leaf(dx * 0.42 - width, drop * 0.27 + sign * width * 0.55, dz * 0.58, 0.89)
          const right = leaf(dx * 0.42 + width, drop * 0.27 - sign * width * 0.55, dz * 0.58 + width, 1.08)
          m.triangle(base, left, right)
          m.triangle(right, left, leaf(dx, drop, dz, 1.29))
          if (r() < 0.73) {
            const tip = leaf(dx * 0.38, drop * (1.02 + r() * 0.35), dz + width * 2, 1.14)
            if (sign > 0) m.triangle(base, tip, left)
            else m.triangle(base, right, tip)
          }
        }
      }
    }
  }
}
