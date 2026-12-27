import { bar, tri, type Site } from '../heritage/site.ts'
import { mix, random, TAU } from '../math.ts'
import type { Batch, V } from '../world/batch.ts'
import { court, pavingPoint } from './floor.ts'
import { porch } from './roofs.ts'

function paving(site: Site, stone: Batch) {
  const row = (u: number, a: number, b: number) => {
    const positions = [
      a,
      a + 0.184,
      ...Array.from({ length: 8 }, (_, i) => mix(a + 0.184, b - 0.184, (i + 1) / 9)),
      b - 0.184,
      b,
    ]
    return positions.map((z, i): V => {
      const { x, raise } = pavingPoint(u, z)
      return [x, site.ground(x, z) + raise * (i === 0 || i === 11 ? 1.48 : 1), z]
    })
  }
  let last = row(court[0][0], court[0][1], court[0][2])
  const vertex = ([x, y, z]: V, edge: boolean, fade: number) => {
    const wash = 0.93 + 0.071 * Math.sin(x * 1.32 + z * 0.4) + 0.073 * Math.sin(x * 0.73 - z * 1.7)
    return stone.vertex(
      [x, y, z],
      edge ? 0xf4d9b1 : 0xd9d4d5,
      (x + 0.032 * Math.sin(z * 1.7)) / 2.38,
      (z + 0.14 * Math.sin(x * 0.67)) / 2.38,
      (edge ? 2.71 : 1.37) * wash * fade,
    )
  }
  for (let i = 1; i < court.length; i++) {
    const from = court[i - 1],
      to = court[i],
      n = Math.ceil((to[0] - from[0]) / 0.56)
    for (let j = 1; j <= n; j++) {
      const [x, a, b] = from.map((v, k) => mix(v, to[k], j / n))
      const next = row(x, a, b)
      for (let k = 0; k < last.length - 1; k++) {
        const edge = k === 0 || k === last.length - 2
        const shade = k === 1 || k === last.length - 3 ? 0.74 : 1
        const a = vertex(last[k], edge, shade),
          b = vertex(last[k + 1], edge, shade)
        const c = vertex(next[k + 1], edge, shade),
          d = vertex(next[k], edge, shade)
        stone.triangle(a, b, c)
        stone.triangle(a, c, d)
      }
      for (const k of [0, last.length - 1]) {
        const [x, h, z] = last[k],
          [u, y, v] = next[k]
        site.main.quad([x, h - 0.15, z], [u, y - 0.15, v], next[k], last[k], 0x807060)
      }
      last = next
    }
  }
}

function planter(site: Site, x: number, z: number, y: number, h: number, rotation: number) {
  const { main, fine } = site
  main.cylinder(x, y - 0.14, z, 0.44, 0.46, 0.273, 18, 0xa78760)
  main.cylinder(x, y + 0.124, z, 0.47, 0.47, 0.054, 18, 0xe1cda7)
  main.cylinder(x, y + 0.179, z, 0.416, 0.416, 0.018, 18, 0x554034)
  main.cylinder(x, y + 0.19, z, 0.093, 0.128, h, 9, 0x624629)
  site.solid(x, z, 0.41)
  for (let i = 0; i < 8; i++)
    fine.cylinder(x, y + h - 0.61 + i * 0.095, z, 0.138, 0.104, 0.09, 8, i % 2 ? 0x906847 : 0x735639, false)
  const rand = random(4417 + Math.round(x * 100))
  const top = y + 0.18 + h
  for (let i = 0; i < 24; i++) {
    const a = rotation + i * 2.407,
      c = Math.cos(a),
      s = Math.sin(a),
      span = 0.52 + rand() * 0.57
    const rise = 0.68 - 0.041 * i + rand() * 0.16
    const at = (t: number, w: number): V => [
      x + span * t * c - w * s,
      top + t * rise + Math.sin(t * Math.PI) * 0.174,
      z + span * t * s + w * c,
    ]
    const center = at(0.56, 0)
    bar(main, at(0.01, 0), center, 0.018, 0x74823c)
    for (let j = -6; j <= 6; j++) {
      const tip = at(1 - j * j * 0.0044, j * 0.037)
      tri(main, center, at(0.94 - j * j * 0.0044, j * 0.037 - 0.036), tip, j % 2 ? 0x60712e : 0x869143)
      const end = at(1.047 - j * j * 0.0044, j * 0.037)
      end[1] -= 0.121
      tri(fine, at(0.94 - j * j * 0.0044, j * 0.037 - 0.036), tip, end, 0x4d692a)
    }
  }
}

function bedding(site: Site) {
  const rand = random(89626)
  const flower = (x: number, y: number, z: number, span: number, tint: number) => {
    for (let i = 0; i < 9; i++) {
      const a = rand() * TAU,
        reach = span * (0.35 + 0.71 * rand()),
        dx = reach * Math.cos(a),
        dz = reach * Math.sin(a)
      const p: V = [x + dx, y + reach * (0.82 + rand() * 0.91), z + dz]
      tri(
        site.main,
        [x, y - 0.04, z],
        [p[0] + dz * 0.36, p[1] - 0.043, p[2] - dx * 0.36],
        p,
        i % 2 ? 0x355127 : 0x768135,
      )
      const s = 0.022 + 0.018 * rand()
      site.fine.quad(
        [p[0] - s, p[1], p[2]],
        [p[0], p[1] - 0.62 * s, p[2] + s],
        [p[0] + s, p[1] + s * 0.43, p[2]],
        [p[0], p[1] + s, p[2] - s],
        tint,
      )
    }
  }
  const colors = [0xbc345e, 0xe9d9c1, 0xa82c42, 0xf39682, 0xe7b6c5]
  for (let i = 0; i < 71; i++) {
    const x = -5.03 + (i % 35) * 0.137,
      z = -0.334 - rand() * 0.179
    flower(x, site.ground(x, z), z, 0.157 + 0.065 * rand(), colors[Math.floor(i / 8) % colors.length])
  }
  for (let i = 0; i < 96; i++) {
    const x = -38 + i * 0.404,
      z = -9.77 - 0.18 * rand() + 0.36 * Math.cos(0.65 * x)
    if (x > -1 || x < -37) continue
    flower(x, site.ground(x, z), z, 0.2 + 0.164 * rand(), colors[Math.floor(i / 11) % colors.length])
  }
  for (const u of [-2.47, 2.47]) {
    const [x, , z] = porch(u, 0, 1.66)
    const y = site.ground(x, z) + 0.037
    planter(site, x, z, y, 2.03, u * 4)
    for (let i = 0; i < 17; i++) {
      const a = (TAU * i) / 17
      flower(x + 0.282 * Math.cos(a), y + 0.19, z + 0.282 * Math.sin(a), 0.123, colors[i % 4])
    }
  }
}

export function drive(site: Site, y: number, stone: Batch, water: Batch) {
  paving(site, stone)
  // The entry walk floats over a pair of shallow reflecting basins.
  const p = porch
  const waterY = y + 0.068
  for (const side of [-1, 1]) {
    const a = 0.83 * side,
      b = 3.23 * side
    const end = 4.2
    for (let i = 0; i < 9; i++) {
      const left = mix(a, b, i / 9),
        right = mix(a, b, (i + 1) / 9)
      const span = (v: number) => end - 1.06 * Math.pow((v - a) / (b - a), 2)
      const far = (u: number) => p(u, waterY, span(u))
      const point = (u: number, d: number) => {
        const [x, h, z] = p(u, waterY, d)
        return water.vertex([x, h, z], 0x325358, x / 3.4, z / 3.4)
      }
      const q = point(left, 0.18),
        r = point(left, span(left)),
        s = point(right, span(right)),
        t = point(right, 0.18)
      if (side === 1) {
        water.triangle(q, r, s)
        water.triangle(q, s, t)
      } else {
        water.triangle(s, r, q)
        water.triangle(t, s, q)
      }
      bar(site.main, far(left), far(right), 0.128, 0xd8c8a5)
    }
    bar(site.main, p(b, waterY, 0.18), p(b, waterY, 3.14), 0.13, 0xd6c6a8)
    const pos = (u: number, d: number): [number, number] => {
      const [x, , z] = p(u, 0, d)
      return [x, z]
    }
    site.barrier(pos(side * 1.08, 0.32), pos(side * 1.08, 4.01), 0.102)
    site.barrier(pos(side * 1.08, 4.01), pos(side * 3.1, 3.16), 0.125)
    site.barrier(pos(side * 3.1, 3.16), pos(side * 3.1, 0.2), 0.125)
  }
  const h = y + 0.148
  for (const side of [-0.889, 0.889]) {
    bar(site.main, p(side, h - 0.06, -0.02), p(side, h - 0.06, 4.51), 0.121, 0x855332)
    bar(site.fine, p(side, h - 0.113, 0.21), p(side, h - 0.113, 4.27), 0.025, 0xffc070)
  }
  site.stone.quad(
    p(-0.95, h, 4.54),
    p(0.95, h, 4.54),
    p(0.95, h, -0.05),
    p(-0.95, h, -0.05),
    0xf8e7c3,
    1.9 / 6.14,
    4.59 / 2.88,
  )
  site.main.quad(p(-0.95, h - 0.143, 4.54), p(0.95, h - 0.143, 4.54), p(0.95, h, 4.54), p(-0.95, h, 4.54), 0x62412a)
  bedding(site)
}
