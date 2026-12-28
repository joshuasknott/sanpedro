import { random, TAU } from '../math.ts'
import type { Batch, V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { finish, type Work } from './finishes.ts'
import { roundel } from './paths.ts'

// The pale disc, dark planted annulus and centre boss are legible on
// the July 2025 orthophoto. The sections and stonework are inferred.
export function gardenBasin(m: Work, water: Batch, streets: Streets, fine: boolean) {
  const { x, z, radius } = roundel
  const base = streets.surface(x, z)
  const sides = 36
  const at = (i: number, r: number, h: number): V => {
    const a = (TAU * i) / sides
    return [x + r * Math.sin(a), base + h, z + r * Math.cos(a)]
  }
  const rng = random(18194)
  const pale = 0xe7ddc6
  const disc = (i: number) => {
    const p = at(i, 1.33, 0.365)
    return water.vertex(p, 0x8caf9c, (p[0] - x) / 2.4, (p[2] - z) / 2.4)
  }
  if (!fine) {
    const center = water.vertex([x, base + 0.365, z], 0x789b83)
    const first = disc(0)
    let last = first
    for (let i = 0; i < sides; i++) {
      const next = i === sides - 1 ? first : disc(i + 1)
      water.triangle(center, last, next)
      last = next
    }
    // Low turned limestone spout. Hide the foot below the waterline.
    m.cylinder(x, base + 0.32, z, 0.365, 0.297, 0.144, 16, 0xbaaa8a)
    m.cylinder(x, base + 0.459, z, 0.219, 0.122, 0.254, 14, 0xd1bea1)
    m.cylinder(x, base + 0.709, z, 0.137, 0.39, 0.145, 16, pale)
    m.cylinder(x, base + 0.852, z, 0.397, 0.386, 0.055, 16, 0xddceb1)
    m.cylinder(x, base + 0.906, z, 0.327, 0.325, 0.005, 16, 0x839d8d)
    m.cylinder(x, base + 0.909, z, 0.052, 0.039, 0.091, 10, 0x786b4e)
  }
  for (let i = 0; i < sides; i++) {
    const a = (r: number, h: number) => at(i, r, h)
    const b = (r: number, h: number) => at(i + 1, r, h)
    const width = TAU / sides
    const shade = rng()
    if (!fine) {
      // Vary the apron depth downhill, keep the water and rolled lip level.
      m.course(
        a(radius, -0.17),
        b(radius, -0.17),
        b(radius, 0.14),
        a(radius, 0.14),
        0xb8a68b,
        finish.stone,
        (width * radius) / 2,
        (i * width * radius) / 2,
        8,
        23,
        0.52,
      )
      m.face(a(radius, 0.14), b(radius, 0.14), b(2.4, 0.14), a(2.4, 0.14), pale, finish.pavers, 0.22, 0.22 * i)
      m.face(
        a(2.405, 0.115),
        b(2.405, 0.115),
        b(2.33, 0.332),
        a(2.33, 0.332),
        0x43552a,
        finish.privet,
        0.18,
        0.18 * i,
        0.53,
        0.98,
      )
      m.face(
        a(2.33, 0.332),
        b(2.33, 0.332),
        b(1.48, 0.292),
        a(1.48, 0.292),
        0x62723f,
        finish.privet,
        0.22,
        i * 0.22,
        0.98,
        0.54,
      )
      m.course(
        a(1.55, 0.257),
        b(1.55, 0.257),
        b(1.55, 0.44),
        a(1.55, 0.44),
        0xb8a68b,
        finish.lime,
        0.15,
        i * 0.15,
        18,
        23,
        0.64,
      )
      m.face(
        a(1.58, 0.44),
        b(1.58, 0.44),
        b(1.31, 0.44),
        a(1.31, 0.44),
        shade > 0.51 ? pale : 0xeee2cd,
        finish.pavers,
        0.12,
        0.12 * i,
      )
      m.quad(b(1.31, 0.329), a(1.31, 0.329), a(1.31, 0.44), b(1.31, 0.44), 0x9b9e82)
    } else {
      m.quad(a(1.58, 0.405), b(1.58, 0.405), b(1.58, 0.44), a(1.58, 0.44), 0xd6c5aa)
      m.quad(a(1.55, 0.382), b(1.55, 0.382), b(1.58, 0.405), a(1.58, 0.405), 0x947e5d)
      // Alternating clipped and loose shoots break the precise circular cut.
      for (let j = 0; j < 3; j++) {
        const k = i + rng(),
          dr = 1.73 + rng() * 0.58,
          height = 0.332 + 0.128 * rng()
        const turn = 0.31 * rng() - 0.14
        m.spray(
          at(k - 0.59, dr - turn, 0.255),
          at(k + 0.59, dr + turn, 0.255),
          at(k + 0.41, dr + turn + 0.08, height),
          at(k - 0.41, dr - turn + 0.08, height),
          shade > 0.35 ? 0x657c3d : 0x778448,
          j % 2,
        )
      }
    }
  }
}
