import { clamp, mix, random, TAU } from '../math.ts'
import type { V } from '../world/batch.ts'
import type { Work } from './finishes.ts'
import type { Palette } from './layout.ts'

type Local = (u: number, h: number, d: number) => V

// Street-facing growth from the two garden walls. The pedestrian openings
// have a level datum, but the adjoining coping rises along each street.
export function courtVines(m: Work, style: Palette, p: Local) {
  if (style.court !== 'timber' && style.court !== 'orchard') return
  const orchard = style.court === 'orchard'
  const rand = random(orchard ? 33420 : 11657)
  const grade = orchard ? 0.011 : 0.023
  const greens = orchard ? [0x658340, 0x889e47, 0x98af52, 0xb0bf62] : [0x4b672f, 0x617e39, 0x839746, 0x99a754]

  // Pull low tips in against the skirting above the narrow soil strip.
  const at: Local = (u, h, d) => {
    const outward = 0.42 + 0.58 * clamp((h - 1.23) / 0.38)
    return p(u, h + u * grade, d > 0.2 ? 0.2 + (d - 0.2) * outward : d)
  }

  function cane([x, y, z]: V, [u, h, d]: V, r: number) {
    const a = Math.atan2(h - y, u - x)
    const dx = -Math.sin(a) * r,
      dy = Math.cos(a) * r
    m.quad(
      at(x - dx, y - dy, z - r),
      at(x + dx, y + dy, z + r),
      at(u + dx * 0.81, h + dy * 0.81, d + r),
      at(u - dx * 0.81, h - dy * 0.81, d - r),
      r > 0.014 ? 0x624634 : 0x7a6239,
    )
  }

  // Fan each cutout from a narrow root, rolling one shoulder forward
  // and the other back so the foliage still reads along the pavement.
  function leaves([x, y, z]: V, a: number, size: number, lit: boolean) {
    const dx = Math.cos(a) * size,
      dy = Math.sin(a) * size
    const roll = (rand() - 0.5) * 0.36
    const width = 0.76 + rand() * 0.32
    const edge = (s: number, t: number) => {
      const w = s * width * (0.37 + 0.63 * t)
      return at(x + dx * t - dy * w, y + dy * t + dx * w, z + size * (t * 0.079 + w * roll))
    }
    const tint = greens[Math.floor(rand() * 2) + (lit ? 2 : 0)]
    m.spray(edge(-1, 0), edge(1, 0), edge(1, 1), edge(-1, 1), tint, rand() < 0.5 ? 0 : 1)
  }

  // Small cupped clusters of three paper bracts at a time. Reserve the
  // pale flowers for the foot of the timber wall.
  function bloom([x, y, z]: V, cream = false) {
    const hue = cream ? [0xffdfb2, 0xfff6d6, 0xf4c67e] : [0xbf2944, 0xea4161, 0xff8895]
    const turn = rand() * TAU
    for (let j = 0; j < 3; j++) {
      const u = x + 0.038 * Math.cos(turn + j * 2.4),
        h = y + 0.031 * Math.sin(turn + j * 2.4)
      const d = z + 0.012 * j
      cane([x, y, z], [u, h, d], 0.004)
      for (let k = 0; k < 3; k++) {
        const a = turn + j + (k * TAU) / 3,
          r = 0.026 + rand() * 0.017
        const dx = Math.cos(a) * r,
          dy = Math.sin(a) * r
        m.quad(
          at(u, h, d),
          at(u + dx * 0.66 - dy * 0.51, h + dy * 0.66 + dx * 0.51, d + 0.006),
          at(u + dx, h + dy, d + 0.018),
          at(u + dx * 0.61 + dy * 0.56, h + dy * 0.61 - dx * 0.56, d + 0.013),
          hue[k],
        )
      }
    }
  }

  // Stems climb out of the hedge and spill over the lip. Shorten the
  // hanging ends towards the jamb, leaving the peach render exposed.
  function trail(u: number, length: number, flower: boolean) {
    const cap: V = [u, 1.84 + rand() * 0.12, 0.23 + rand() * 0.04]
    cane([u - 0.08, 1.85, -0.29], cap, 0.012)
    leaves(cap, 0.05 + rand() * 3.15, 0.19 + rand() * 0.21, true)
    leaves([u, cap[1], 0.09], -1.5 + rand() * 0.94, 0.34, true)
    m.spray(
      at(u - 0.22, 1.89, -0.25),
      at(u + 0.16, 1.87, -0.26),
      at(u + 0.32, cap[1] - 0.054, 0.32),
      at(u - 0.31, cap[1] + 0.105, 0.265),
      greens[2],
      u < 0 ? 0 : 1,
    )
    length = Math.min(length, cap[1] - 0.35)
    let prev = cap
    const lean = (rand() - 0.5) * 0.32
    const n = Math.ceil(length / 0.162)
    const floweringNode = Math.ceil(n * (0.48 + 0.31 * Math.sin(u * 7.6)))
    for (let i = 1; i <= n; i++) {
      const t = i / n
      const end: V = [u + lean * t + 0.05 * Math.sin(i * 1.26 + u), cap[1] - length * t, 0.262 + 0.043 * rand()]
      cane(prev, end, 0.009)
      leaves(prev, -1.56 + (rand() - 0.5) * 1.32, 0.31 + rand() * 0.12, i <= 2)
      leaves(end, -1.56 + (i % 2 ? 1 : -1) * (0.69 + rand() * 0.6), 0.21 + rand() * 0.13, rand() > 0.52)
      if (flower && i === floweringNode) {
        const bud: V = [end[0] + lean * 0.73, end[1] + 0.048, 0.35]
        cane(end, bud, 0.006)
        bloom(bud)
      }
      prev = end
    }
  }

  if (!orchard) {
    for (let i = 0; i < 21; i++) {
      const u = -4.48 + i * 0.153 + rand() * 0.06
      const drop = u < -2.44 ? 1.21 + 0.21 * Math.cos(4.4 * u) : 0.43 + (-u - 1.42) * 0.51
      trail(u, drop * Math.min(1, 0.43 + 0.28 * i) + rand() * 0.25, [1, 2, 5, 10, 12, 16, 18].includes(i))
    }
    for (let i = 0; i < 7; i++) trail(1.43 + i * 0.21, 0.24 + rand() * 0.62, i === 2)
    for (let i = 0; i < 15; i++) {
      const u = -4.34 + i * 0.184 + 0.057 * Math.sin(i * 2.2)
      for (let j = 0; j < 3; j++)
        leaves([u, -0.05, 0.235], 0.88 + j * 0.55 + rand() * 0.22, 0.29 + rand() * 0.24, j === 1)
      if (i % 2 === 0) {
        const bud: V = [u, 0.17 + 0.13 * rand(), 0.367]
        cane([u + 0.04, 0.02, 0.233], bud, 0.006)
        bloom(bud, i % 3 !== 0)
      }
    }
    return
  }

  for (let i = 0; i < 12; i++) trail(-4.27 + i * 0.19, 0.55 + rand() * 0.91, i === 4)
  // A woody fork comes up behind the arch from the left. Most stems
  // hang down near the fork, a few much longer whips reach into the sky.
  const trunk: V = [-1.32, 1.71, -0.39],
    knee: V = [-1.08, 2.28, -0.31],
    fork: V = [-0.45, 2.95, -0.24]
  cane(trunk, knee, 0.046)
  cane(knee, fork, 0.033)
  function shoot(start: V, tip: V, bow: number, flower: boolean) {
    let prev = start
    const n = Math.ceil(Math.hypot(tip[0] - start[0], tip[1] - start[1], bow * 2) / 0.21)
    for (let i = 1; i <= n; i++) {
      const t = i === n ? 1 : (i + 0.42 * Math.sin(2.15 * i)) / n
      const end: V = [
        mix(start[0], tip[0], t) + 0.028 * Math.sin(5 * i),
        mix(start[1], tip[1], t) + 4 * bow * t * (1 - t) + rand() * 0.046,
        mix(start[2], tip[2], t),
      ]
      cane(prev, end, 0.013 - 0.009 * t)
      const a = Math.atan2(end[1] - prev[1], end[0] - prev[0])
      const size = (0.32 + rand() * 0.16) * (1 - 0.54 * t)
      leaves(end, a + (i % 2 ? 1 : -1) * (0.9 + rand() * 0.55), size, t > 0.44)
      if (t < 0.8) leaves(prev, a + (rand() - 0.5) * 1.37, size * 1.08, false)
      // A few folded leaves between the last widely spaced bunches.
      if (t > 0.62 && n > 8) {
        const u = mix(prev[0], end[0], 0.52),
          h = mix(prev[1], end[1], 0.52),
          d = mix(prev[2], end[2], 0.52)
        const b = a + (i % 2 ? -1.1 : 1.1)
        const dx = 0.084 * Math.cos(b),
          dy = 0.084 * Math.sin(b)
        m.quad(
          at(u, h, d),
          at(u + 0.5 * dx - 0.28 * dy, h + 0.5 * dy + 0.28 * dx, d + 0.014),
          at(u + dx, h + dy, d + 0.004),
          at(u + 0.55 * dx + 0.28 * dy, h + 0.55 * dy - 0.28 * dx, d - 0.01),
          greens[(i % 3) + 1],
        )
      }
      prev = end
    }
    if (flower) bloom(prev)
  }

  shoot(knee, [-1.51, 1.37, 0.29], 0.44, false)
  shoot(knee, [-2.42, 1.56, 0.26], 0.37, false)
  shoot(fork, [-0.93, 2.05, 0.25], 0.34, false)
  for (let i = 0; i < 10; i++) {
    shoot(
      i % 3 ? knee : fork,
      [-1.46 - rand() * 2.41, 1.72 + rand() * 0.87, rand() * 0.55 - 0.28],
      0.25 + rand() * 0.49,
      i === 1,
    )
  }
  for (let i = 0; i < 9; i++)
    shoot(fork, [-1.39 + rand() * 2.6, 2.57 + rand() * 0.49, 0.28], 0.29 + rand() * 0.36, i === 5)
  shoot(fork, [-0.64, 2.32, 0.3], 0.36, false)
  shoot(fork, [0.33, 2.49, 0.31], 0.28, false)
  shoot(fork, [-0.31, 4.48, -0.19], 0.19, false)
  shoot(fork, [0.24, 4.21, -0.05], 0.28, false)
  shoot(fork, [2.73, 4.16, -0.13], 0.16, false)
  shoot(fork, [2.42, 3.03, 0.16], 0.78, true)
  shoot(fork, [2.16, 2.56, 0.22], 0.65, true)
  shoot(fork, [1.53, 2.04, -0.19], 0.36, false)
}
