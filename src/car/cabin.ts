import { cowl, deck, glassFoot, screenFoot, shelf } from './body.ts'
import { arc, between, clamp, mix, sides, sum, up } from './geometry.ts'
import type { Coachwork, Surface, V } from './geometry.ts'

function roof(u: number, v: number): V {
  const bow = Math.sin(v * Math.PI)
  return [
    u * (0.591 + 0.012 * v + 0.016 * bow),
    mix(1.236, 1.214, v) + 0.048 * bow - 0.032 * u ** 2 - 0.027 * u ** 6,
    mix(-0.288 + 0.135 * u ** 2, 0.583 - 0.088 * u ** 2, v),
  ]
}

// Cubic rakes join the crown of the roof tangentially. The side lights and
// both screens share these edges, including the compound curve at the A post.
function screen(end: number, u: number, v: number): V {
  const foot = screenFoot(end, u),
    top = roof(u, end < 0 ? 0 : 1)
  const a = sum(between(foot, top, 0.335), [0.016 * u, 0.037, 0])
  const run = (foot[2] - top[2]) * 0.31
  const b = sum(top, [0.035 * u, -Math.abs(run) * (end < 0 ? 0.157 : 0.213), run])
  const mid = between(a, b, v)
  return between(between(between(foot, a, v), mid, v), between(mid, between(b, top, v), v), v)
}

function windowSide(side: number, u: number, v: number): V {
  const p = between(screen(-1, side, v), screen(1, side, v), u)
  const s = mix(cowl, shelf, u)
  const base = sum(deck(s, side * glassFoot(s)), between(screenFoot(-1, side), screenFoot(1, side), u), -1)
  const top = sum(roof(side, u), between(roof(side, 0), roof(side, 1), u), -1)
  return sum(p, between(base, top, v))
}

const rubber = 0x18191e
function glazing(b: Coachwork, end: number, lateral: boolean) {
  const at: Surface = lateral ? (u, v) => windowSide(end, u, v) : (u, v) => screen(end, 2 * u - 1, v)
  const normal: V = lateral ? [end, 0.32, 0] : [0, 0.79, end * 0.52]
  const lo = lateral ? 0.052 : 0.042,
    hi = lateral ? 0.914 : 0.952
  const vAt = (v: number) => mix(lo, hi, v)
  function bounds(v: number) {
    // Round the corners and leave a generous painted C post behind the quarter.
    const r = clamp(Math.max((0.105 - v) / 0.105, (v - 0.836) / 0.164))
    const round = 1 - Math.sqrt(1 - r * r)
    const start = lateral
      ? 0.022 + 0.022 * v + 0.046 * round
      : 0.048 + (end > 0 ? 0.036 * (1 - v) : 0) + 0.034 * round
    const finish = lateral ? 0.828 + 0.028 * v - 0.088 * round : 1 - start
    return [start, finish]
  }
  const pane: Surface = (u, v) => {
    const [a, d] = bounds(v)
    return at(mix(a, d, u), vAt(v))
  }
  function pillar(n: number, m: number, surface: Surface) {
    b.paint.grid(n, m, surface, normal)
    b.cabin.grid(n, m, (u, v) => sum(surface(u, v), normal, -0.009), sum([0, 0, 0], normal, -1), 0x27282c)
  }
  pillar(lateral ? 22 : 28, 2, (u, v) => at(u, lo * v))
  pillar(lateral ? 12 : 24, 2, (u, v) => at(u, mix(hi, 1, v)))
  pillar(2, 16, (u, v) => at(u * bounds(v)[0], vAt(v)))
  pillar(lateral ? 5 : 3, 16, (u, v) => at(mix(bounds(v)[1], 1, u), vAt(v)))
  b.glass.grid(20, 16, pane, normal, lateral ? 0xaebcbe : 0xc7d6d6)

  for (const edge of [0, 1]) {
    const edgeLine = (v: number) => pane(edge, v)
    const sillLine = (u: number) => pane(u, edge)
    b.trim.tube(edgeLine, 16, lateral ? 0.0095 : 0.012, rubber, 5)
    b.trim.tube(sillLine, 20, lateral ? 0.011 : 0.012, rubber, 5)
    if (lateral) {
      b.alloy.tube((u) => sum(sillLine(u), normal, 0.01), 20, 0.0027, 0xadb0b2)
      b.alloy.tube((v) => sum(edgeLine(v), normal, 0.009), 16, 0.0023, 0x989b9e)
    }
  }
  if (lateral) {
    // Keep the division bar upright as the surfaces taper towards the roof.
    const bar: Surface = (u, v) => {
      const z = 0.279 + 0.047 * v + u * 0.044
      const a = at(0, vAt(v))[2],
        d = at(1, vAt(v))[2]
      return at((z - a) / (d - a), vAt(v))
    }
    b.trim.grid(2, 10, (u, v) => sum(bar(u, v), normal, 0.005), normal, 0x17171c)
    b.cabin.grid(2, 10, (u, v) => sum(bar(u, v), normal, -0.008), [-end, 0, 0], rubber)
    b.alloy.tube((v) => sum(bar(0.82, v), normal, 0.005), 10, 0.0024, 0x636467)
  } else if (end === 1) {
    for (let i = 1; i < 10; i++) {
      b.cabin.grid(16, 1, (u, v) => sum(pane(u, 0.1 * i + 0.0013 * v), normal, -0.004), normal, 0x624537)
    }
  } else {
    for (const left of [0, 0.46]) {
      const pivot = sum(pane(left + 0.415, 0.02), normal, 0.019)
      const blade = (u: number) => sum(pane(left + 0.036 + u * 0.38, 0.096 - 0.059 * u), normal, 0.012)
      b.trim.tube(blade, 12, 0.0075, rubber)
      b.trim.tube((u) => between(pivot, sum(blade(0.52), up, 0.007), u), 2, 0.0052, 0x27272b)
    }
  }
}

function mirror(b: Coachwork, side: number) {
  const foot = windowSide(side, 0.044, 0.14)
  b.trim.oval(foot, [0.026, 0.056, 0.084], rubber, 0.76)
  b.trim.tube((u) => between(foot, [0.864 * side, 0.896, -0.478], u), 3, 0.026, 0x242428, 10)
  const rim = (u: number, scale: number, depth: number): V => {
    const [x, y] = arc(u, 0.735)
    return [
      side * (0.918 + 0.106 * x * scale),
      0.907 + (0.06 * y + 0.008 * x) * scale,
      -0.441 + x * scale * 0.022 + depth,
    ]
  }
  b.paint.grid(
    22,
    7,
    (u, v) => rim(u, Math.sin(v * 1.67), -0.115 * Math.cos(v * Math.PI * 0.5)),
    [0, 0, -1],
    0xffffff,
    true,
  )
  b.trim.grid(22, 2, (u, v) => rim(u, mix(0.996, 0.845, v), v * 0.004), [0, 0, 1], rubber, true)
  b.alloy.grid(22, 3, (u, v) => rim(u, 0.847 * v, 0.009 - 0.005 * v ** 2), [0, 0, 1], 0x9ba9b7, true)
}

function seats(b: Coachwork) {
  for (const side of sides) {
    const x = 0.351 * side
    const leather = 0x60392a,
      welt = 0x251a18,
      pad = 0x89523a
    const recline = (p: V) => sum(p, [0, 0, 0.245 * (p[1] - 0.63)])
    b.cabin.oval([x, 0.304, 0.077], [0.208, 0.065, 0.226], 0x141417, 0.46, 8, 4)
    b.cabin.oval([x, 0.411, 0.077], [0.246, 0.087, 0.273], leather, 0.55)
    b.cabin.oval([x, 0.68, 0.327], [0.244, 0.293, 0.077], welt, 0.61, 16, 10, recline)
    b.cabin.oval([x, 0.697, 0.265], [0.166, 0.242, 0.052], pad, 0.55, 12, 8, recline)
    for (const offset of sides) {
      b.cabin.oval([x + 0.191 * offset, 0.685, 0.26], [0.061, 0.242, 0.111], leather, 0.69, 12, 8, recline)
      b.cabin.tube((u) => recline([x + 0.141 * offset, 0.508 + 0.36 * u, 0.194]), 1, 0.003, 0xb88b62)
      b.alloy.tube((u) => [x + 0.068 * offset, 0.94 + 0.1 * u, 0.409], 1, 0.007, 0x838381)
    }
    b.cabin.oval([x, 1.018, 0.384], [0.157, 0.103, 0.072], leather, 0.58, 16, 10)
    b.cabin.oval([x, 1.019, 0.413], [0.152, 0.094, 0.051], welt, 0.59)
    b.cabin.grid(
      18,
      1,
      (u, v) => {
        const p = windowSide(side, u, 0)
        return [p[0], mix(0.24, p[1], v), p[2]]
      },
      [-side, 0, 0],
      0x322622,
    )
    b.cabin.oval([side * 0.652, 0.686, 0.08], [0.061, 0.055, 0.54], 0x241e1b, 0.54)
  }
}

export function greenhouse(b: Coachwork) {
  b.paint.grid(24, 12, (u, v) => roof(2 * u - 1, v), up)
  b.cabin.grid(12, 6, (u, v) => sum(roof(2 * u - 1, v), up, -0.014), [0, -1, 0], 0x29282a)
  for (const side of sides) {
    glazing(b, side, true)
    glazing(b, side, false)
    b.trim.tube((v) => roof(0.973 * side, v), 16, 0.005, rubber)
    mirror(b, side)
  }
  seats(b)
  // Dark parcel shelf, binnacle, centre tunnel and rear-view mirror.
  b.cabin.oval([0, 0.709, 1.073], [0.737, 0.108, 0.514], 0x1e1e22, 0.48, 18)
  b.cabin.oval([0, 0.629, -0.657], [0.736, 0.156, 0.292], 0x222127, 0.53, 18)
  b.cabin.oval([-0.346, 0.746, -0.518], [0.223, 0.107, 0.152], 0x16171b, 0.6)
  b.cabin.oval([0, 0.41, 0], [0.109, 0.098, 0.562], 0x202024, 0.54)
  b.cabin.oval([0, 0.6, -0.058], [0.037, 0.045, 0.034], 0x151519)
  b.alloy.tube((u) => [0, 0.49 + 0.11 * u, -0.058], 1, 0.013, 0x838381)
  b.cabin.oval([0, 1.116, -0.298], [0.133, 0.034, 0.021], rubber, 0.44)
  b.cabin.tube((t) => [0, 1.136 + 0.085 * t, -0.298], 1, 0.011, rubber)
  b.cabin.grid(1, 1, (u, v) => [mix(-0.762, 0.762, u), 0.246, mix(-0.81, 1.38, v)], up, 0x101015)
  const wheel = (t: number): V => {
    const [x, y] = arc(t)
    return [-0.346 + x * 0.171, 0.749 + y * 0.154, -0.298 - y * 0.074]
  }
  const hub: V = [-0.346, 0.749, -0.298]
  b.cabin.tube((t) => between(hub, [-0.346, 0.673, -0.49], t), 1, 0.036, rubber, 10)
  b.cabin.tube(wheel, 32, 0.0175, rubber, 8, true)
  b.cabin.oval(hub, [0.082, 0.048, 0.041], 0x232327, 0.62)
  for (const t of [0.52, 0.75, 0.98]) b.alloy.tube((u) => between(hub, wheel(t), u), 1, 0.015, 0x58595e)
}
