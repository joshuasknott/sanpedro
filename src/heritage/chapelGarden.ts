import { random, TAU } from '../math.ts'
import { crowns } from '../trees/crowns.ts'
import type { V } from '../world/batch.ts'
import { frame, tri, type Site } from './site.ts'

// The paired spires seen from Calle 17. A continuous shaded core keeps the
// silhouette at distance. Short, upright sprays break its edge at street level.
function cypress(site: Site, x: number, z: number, height: number, width: number, seed: number) {
  const { main, fine } = site
  const rand = random(seed)
  const y = site.ground(x, z)
  main.cylinder(x, y - 0.12, z, 0.26, 0.15, 2.3, 10, 0x655342, false)
  site.solid(x, z, 0.25)
  const profile = [
    0.12, 0.42, 0.5, 0.56, 0.65, 0.84, 0.94, 1, 0.94, 0.92, 0.84, 0.78, 0.7, 0.6, 0.5, 0.36, 0.23, 0.04,
  ]
  const sides = 15
  const lean = rand() * 0.54 - 0.27
  let prev: number[] = []
  for (const [j, radius] of profile.entries()) {
    const t = j / (profile.length - 1)
    const ring = []
    for (let i = 0; i < sides; i++) {
      const angle = ((i + 0.5 * (j % 2) + rand() * 0.24) * TAU) / sides
      const dx = Math.cos(angle),
        dz = Math.sin(angle)
      const r = width * radius * (0.86 + rand() * 0.21)
      const h = y + 1.24 + (height - 1.24) * t + (rand() - 0.5) * 0.33
      const point = (out: number, up: number, across = 0): V => [
        x + lean * t + dx * (r + out) - dz * across,
        h + up,
        z + dz * (r + out) + dx * across,
      ]
      const tone = 0.42 + t * 0.49 + rand() * 0.49
      ring.push(main.vertex(point(0, 0), 0x374a2c, 0, 0, tone))
      if (j === 0) continue
      for (let k = -1; k <= 1; k++) {
        const rise = 0.32 + rand() * 0.31
        const spread = 0.06 + 0.11 * radius
        const tip = point(0.05 + rand() * 0.19, rise + 0.19, k * spread)
        const tint = rand() < 0.5 ? 0x455a34 : 0x344b30
        fine.quad(
          point(0, 0),
          point(0.05, rise - 0.16, (k - 1) * spread),
          tip,
          point(0.09, rise - 0.21, (k + 1) * spread),
          tint,
          1,
          1,
          0,
          0,
          tone * 0.64,
          tone * 1.22,
        )
      }
    }
    for (let i = 0; i < prev.length; i++) {
      const n = (i + 1) % sides
      main.triangle(prev[i], ring[i], ring[n])
      main.triangle(prev[i], ring[n], prev[n])
    }
    prev = ring
  }
  const tip = main.vertex([x + lean, y + height + 0.26, z], 0x485a36)
  for (let i = 0; i < sides; i++) main.triangle(prev[i], tip, prev[(i + 1) % sides])
}

function datePalm({ main, fine }: Site, x: number, y: number, z: number) {
  main.cylinder(x, y, z, 0.32, 0.23, 3.25, 11, 0x6a5138, false)
  main.cylinder(x, y + 2.84, z, 0.25, 0.43, 1.04, 11, 0x54432b)
  for (let i = 0; i < 29; i++) {
    const r = 0.32 - 0.0028 * i
    fine.cylinder(x, y + i * 0.104, z, r, r + 0.027, 0.081, 10, i % 3 ? 0x866746 : 0x765938, false)
  }
  // Sample the town's date palm at a younger scale, arcing the oldest
  // leaves down towards the planter. Only the close batch gets leaflets.
  const half = (u: number) => 0.05 + 0.46 * Math.sin(Math.PI * u)
  for (const { point, age, brightness } of crowns.date) {
    const blade = (t: number, s: number): V => {
      const [u, v, w] = point(t, s)
      return [x + u * 0.41, y + 3.72 + v * 0.5, z + w * 0.41]
    }
    const tint = age < 0.23 ? 0x83924c : age > 0.87 ? 0x6d692e : 0x506b33
    for (let i = 0; i < 7; i++) {
      const t = i / 7,
        end = (i + 1) / 7
      main.quad(
        blade(t, -half(t)),
        blade(t, half(t)),
        blade(end, half(end)),
        blade(end, -half(end)),
        tint,
        1,
        1,
        0,
        0,
        brightness * (0.55 + t * 0.55),
        brightness * (0.55 + end * 0.55),
      )
      if (!i) continue
      for (const side of [-1, 1]) {
        const w = side * Math.sin(t * Math.PI)
        const a = blade(t, side * half(t))
        const b = blade(end, side * half(end))
        const middle: V = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
        tri(fine, a, blade(t + 0.1, w * 1.05), middle, tint)
        tri(fine, middle, blade(t + 0.14, w * 0.88), b, tint)
      }
    }
  }
}

export function chapelGarden(site: Site) {
  cypress(site, 4.24, 2.55, 14.18, 1.32, 411)
  cypress(site, -4.2, 2.86, 12.51, 1.24, 559)

  // Align the low limewashed bed with the pavement, between the first
  // buttress and the belfry. Local +Z runs along the long edge.
  const x = 5.22,
    z = -0.62,
    y = site.ground(x, z)
  const bed = frame(x, z, -0.17)
  const dx = Math.cos(0.17),
    dz = -Math.sin(0.17)
  site.main.box(x, y + 0.08, z, 0.88, 0.48, 2.45, 0x57402b, dx, dz)
  for (const side of [-1, 1]) {
    const [u, , v] = bed(0.46 * side, 0, 0)
    site.lime.box(u, y + 0.12, v, 0.12, 0.58, 2.6, 0xfffdf5, dx, dz)
    const [a, , b] = bed(0, 0, side * 1.24)
    site.lime.box(a, y + 0.12, b, 0.8, 0.58, 0.12, 0xfffdf5, dx, dz)
  }
  for (let i = -2; i <= 2; i++) {
    const [u, , v] = bed(0, 0, i * 0.43)
    site.solid(u, v, 0.53)
  }
  datePalm(site, x, y + 0.31, z)
}
