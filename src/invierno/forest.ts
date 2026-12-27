import { mix, TAU } from '../math.ts'
import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { Lights } from './lighting.ts'

type Point = (u: number, h: number, depth?: number) => V
type Strand = (t: number, offset: number, depth: number) => V

// Centres and cross-street bearings of the planting pairs in trees/planting.
// On three half-spans a high stay carries the branch past a missing tree.
const rows = [
  [-92.8465, -402.3025],
  [-95.2825, -414.6645],
  [-97.7185, -427.027],
  [-100.155, -439.389],
  [-102.5915, -451.7505],
  [-105.0275, -464.1135],
  [-107.586, -476.451],
  [-110.1475, -488.788],
  [-112.7095, -501.1245],
  [-115.2705, -513.4615],
  [-117.8325, -525.7985],
]
const gold = 0xffc251,
  champagne = 0xffeab6
const brass = [0xbd7e35, 0x966327, 0xe4a443, 0x885124, 0xb37935, 0xf4c966]

// Narrow brass rails around an open oval section. The light chain follows
// each rail, with the socket positions staggered between neighbouring turns.
function bundle(s: Lights, curve: Strand, radius: number, length: number) {
  const rails = radius > 0.12 ? 6 : 4
  const steps = Math.ceil(length * 2)
  const count = Math.ceil(length * 8)
  for (let i = 0; i < rails; i++) {
    const angle = (TAU * i) / rails
    const p = (t: number, w: number) => {
      const a = angle + 0.54 * t
      return curve(t, radius * Math.cos(a) + w, radius * Math.sin(a) * 0.82 + 0.35 * w)
    }
    // Cross ties at the foot, spring and along the arch carry the wire loom.
    const ties = Math.ceil(length / 1.45)
    const ring = (t: number, offset: number) => {
      const a = angle + 0.54 * t + (offset * TAU) / rails
      return curve(t, radius * Math.cos(a), radius * Math.sin(a) * 0.82)
    }
    for (let j = 0; j <= ties; j++) {
      const t = (j / ties) * (1 - 0.022 / length),
        b = t + 0.022 / length
      s.frame.quad(ring(t, 0), ring(t, 1), ring(b, 1), ring(b, 0), 0x90612c)
    }
    for (let j = 0; j < steps; j++) {
      const t = j / steps,
        end = (j + 1) / steps
      s.frame.quad(p(t, -0.013), p(t, 0.013), p(end, 0.013), p(end, -0.013), brass[i])
    }
    for (let j = 0; j < count; j++) {
      s.bulb(p((j + (i % 3) / 3) / count, 0), (j + i) % 5 ? gold : champagne)
    }
  }
}

function leaf(s: Lights, p: Point, u: number, h: number, tilt: number) {
  // Fold the two vanes back from the central rib.
  const at = (t: number, f: number, lift = 0) => {
    const v = Math.sin(t * Math.PI) * f
    return p(u - 0.83 * t, h + tilt * t + v * 0.22, 0.19 * t - Math.abs(v) * 0.13 + lift)
  }
  for (const f of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const t = i / 12,
        b = (i + 1) / 12
      const color = f > 0 ? 0x827350 : 0x594f39
      const a = s.frame.vertex(at(t, f), color)
      const c = s.frame.vertex(at(b, 0), color)
      if (i < 11) s.frame.triangle(a, s.frame.vertex(at(b, f), color), c)
      if (i) s.frame.triangle(a, c, s.frame.vertex(at(t, 0), color))
      s.bulb(at(t, f), 0xfff7da, 0.84)
      if (i && i < 11)
        s.frame.quad(
          at(t, 0.01, 0.006),
          at(t + 0.011, 0.01, 0.006),
          at(b + 0.011, f, 0.006),
          at(b, f, 0.006),
          0xe9d5a0,
        )
    }
  }
}

function bloom(s: Lights, p: Point, u: number, h: number, radius: number) {
  const at = (a: number, r: number, w = 0) => {
    const dx = Math.sin(a) * r + Math.cos(a) * w
    return p(u + dx, h + Math.cos(a) * r - Math.sin(a) * w, 0.07 + 0.16 * dx)
  }
  const centre = s.frame.vertex(at(0, 0), 0xd66a3c)
  for (let i = 0; i < 28; i++) {
    const a = (i * TAU) / 28,
      b = ((i + 1) * TAU) / 28
    const inner = radius * 0.235
    s.frame.triangle(centre, s.frame.vertex(at(a, inner), 0x753727), s.frame.vertex(at(b, inner), 0x743128))
    s.frame.quad(at(a, inner, -0.009), at(a, inner, 0.009), at(a, radius, 0.009), at(a, radius, -0.009), 0xc3675e)
    s.frame.quad(at(a, radius), at(b, radius), at(b, radius - 0.012), at(a, radius - 0.012), 0x824030)
    for (let j = 0; j <= 7; j++) {
      s.bulb(at(a, mix(inner, radius, j / 7)), j ? 0xff768b : 0xffc38e, 0.87)
    }
  }
}

function row(streets: Streets, s: Lights, index: number) {
  const [x, z] = rows[index]
  const base = streets.surface(x, z)
  const theta = index < 6 ? 0.1946 : 0.2048
  const c = Math.cos(theta),
    d = Math.sin(theta)
  const flowering = index % 2 ? -1 : 1
  for (const side of [-1, 1]) {
    const p: Point = (u, h, v = 0) => [x + c * u * side + d * v, base + h, z - d * u * side + c * v]
    const suspended = side < 0 ? index === 2 || index === 4 : index === 5
    const trunk = index >= 7 && index <= 9 ? 0.225 : 0.315
    const [tx, , tz] = p(4.48, 0)
    const foot = suspended ? 4.32 : streets.surface(tx, tz) - base + 0.21
    const spring = 5.1
    if (!suspended) s.pool(streets, tx, tz)
    bundle(
      s,
      (t, r, v) => {
        const taper = mix(trunk, 0.2, t) / 0.2
        return p(4.48 + r * taper, mix(foot, spring, t), v * taper)
      },
      0.2,
      spring - foot,
    )

    // The main branch starts tangent to the upright and meets its mate in
    // a shallow point. Tilt each section normal to the quadratic's tangent.
    bundle(
      s,
      (t, r, v) => {
        const u = 4.48 * (1 - t * t),
          h = spring + 6.54 * t - 2.48 * t * t
        const angle = Math.atan2(8.96 * t, 6.54 - 4.96 * t)
        return p(u + r * Math.cos(angle) * (1 - t ** 8), h + r * Math.sin(angle), v)
      },
      0.2,
      6.72,
    )
    const upper = side === flowering
    const start = upper ? 5.68 : 4.44
    const end = upper ? 7.16 : 5.86
    const bud = upper ? 2.39 : 2.56
    bundle(
      s,
      (t, r, v) => p(mix(4.43, bud, t * t) + r * (1 - t), mix(start, end, 1 - (1 - t) ** 2) + r * t, v),
      0.105,
      2.91,
    )
    if (upper) bloom(s, p, bud - 0.73, end, 0.91)
    else {
      leaf(s, p, bud, end, 0.42)
      leaf(s, p, bud, end, -0.21)
    }
  }
}

export function forest(streets: Streets, start: number, end: number) {
  const s = new Lights()
  for (let i = start; i < end; i++) row(streets, s, i)
  // Paired stays between the full uprights at either end of a suspended bay.
  for (const [index, side] of [
    [2, -1],
    [4, -1],
    [5, 1],
  ]) {
    if (index < start || index >= end) continue
    for (const r of [-0.12, 0.12]) {
      const tie = (i: number, h: number): V => {
        const [x, z] = rows[i]
        const u = side * 4.48 + r
        return [x + 0.98 * u, streets.surface(x, z) + h, z - 0.198 * u]
      }
      for (const i of [index - 1, index + 1]) {
        s.frame.quad(tie(i, 5.24), tie(i, 5.26), tie(index, 5.12), tie(index, 5.1), 0x4b3927)
      }
    }
  }
  return s
}
