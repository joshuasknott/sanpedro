import { finish, type Work } from '../estates/finishes.ts'
import { clamp, mix, random, TAU } from '../math.ts'
import { Batch, type V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { access, palms } from './sites.ts'

// The garden behind the short timber rail is retained just below the
// capstones. Fade into the surveyed slope before the pool house.
export function raisedBed(depth: number, side: number) {
  return side > 0 ? 0.89 * clamp((12 - depth) / 10.6) * clamp((18 - side) / 3.4) : 0
}

// IGN PNOA and the two Catastro pool outlines. Stations run across the
// frontage from Calle 6A, with depths measured inland from the beach.
type Section = [side: number, front: number, back: number]

export function gardens(main: Work, surface: Streets['surface']) {
  const grass = new Batch()
  const rand = random(66496549)
  const point = (depth: number, side: number, h = 0): V => {
    const p = access.at(-depth, side)
    return [p.x, surface(p.x, p.z) + raisedBed(depth, side) + h, p.z]
  }

  function lawn(sections: Section[]) {
    const cols = 12
    const row = (side: number, front: number, back: number) => {
      let last = 0
      for (let i = 0; i <= cols; i++) {
        const depth = mix(front, back, i / cols)
        const p = point(depth, side, 0.047)
        // Darken the verge under the walls and the crowns of the existing palms.
        let shade = 0.96 + 0.055 * Math.sin(depth * 1.06 + side * 0.13)
        for (const [s, d, scale] of palms) {
          const r2 = (depth + s) ** 2 + (side - d) ** 2
          shade -= 0.36 * clamp(1 - r2 / (7 * scale * scale))
        }
        if (i === 0 || Math.abs(side) < 6.6) shade *= 0.57
        last = grass.vertex(p, side > 0 ? 0xd0edaf : 0xc3edbc, p[0] * 0.22, p[2] * 0.22, shade)
      }
      return last - cols
    }
    let start = row(...sections[0])
    for (let i = 1; i < sections.length; i++) {
      const [a, b, c] = sections[i - 1],
        [d, e, f] = sections[i]
      const n = Math.ceil(Math.max(Math.abs(d - a), Math.abs(c - f)) / 1.85)
      for (let j = 1; j <= n; j++) {
        const end = row(mix(a, d, j / n), mix(b, e, j / n), mix(c, f, j / n))
        for (let k = 0; k < cols; k++) {
          grass.triangle(start + k, start + k + 1, end + k)
          grass.triangle(start + k + 1, end + k + 1, end + k)
        }
        start = end
      }
    }
  }
  // Follow the stone return, the lattice and the pool house. The last
  // setback is parallel to the long edge of the western swimming court.
  lawn([
    [6.44, 1.47, 23.6],
    [11.25, 1.22, 17.1],
    [14.6, 1.05, 16.95],
    [14.72, 1.68, 16.95],
    [18, 1.68, 17.45],
    [19.1, 1.68, 17.55],
    [20, 1.68, 24],
    [28, 1.68, 24],
    [31.38, 1.68, 19.4],
    [54, 1.68, 22.33],
    [59, 1.68, 24],
    [75.92, 1.68, 23],
  ])
  // Keep the diagonal public walk outside the eastern lawn. Turn in
  // around the semicircular pool steps rather than covering the basin.
  lawn([
    [-32.9, 6.05, 7.85],
    [-21.76, 1.9, 8.92],
    [-21.73, 1.89, 10.07],
    [-21.06, 1.66, 10.52],
    [-20.3, 1.38, 11.74],
    [-19.8, 1.16, 14.45],
    [-17.6, 0.99, 14.55],
    [-6.21, 0.99, 14.65],
  ])

  function terrace(a: Section, b: Section, color: number) {
    const n = Math.ceil(Math.abs(b[0] - a[0]) / 1.25)
    const edge = (i: number, j: 1 | 2) => point(mix(a[j], b[j], i / n), mix(a[0], b[0], i / n), 0.078)
    const step = (b[0] - a[0]) / n / 3.75
    for (let i = 0; i < n; i++) {
      main.face(edge(i + 1, 1), edge(i, 1), edge(i, 2), edge(i + 1, 2), color, finish.pavers, step, i * step, 0.88)
    }
  }
  // Run the paving a few centimetres under the existing raised skirts.
  terrace([31.38, 17.8, 19.4], [53.88, 20.71, 22.31], 0xe7d6b9)
  terrace([-33.6, 14.44, 18.91], [-22.42, 15.45, 18.91], 0xd8ad91)
  terrace([-22.42, 15.45, 18.91], [-22.38, 14.01, 18.91], 0xd8ad91)
  terrace([-22.38, 14.01, 18.91], [-20.92, 13.45, 18.91], 0xd8ad91)
  terrace([-20.92, 13.45, 18.91], [-20.3, 11.74, 18.91], 0xd8ad91)
  terrace([-20.3, 11.74, 18.91], [-19.8, 14.45, 18.91], 0xd8ad91)
  terrace([-19.8, 14.45, 18.91], [-6.21, 14.65, 18.91], 0xd8ad91)

  // Low round clipped shrubs, with a ragged silhouette of leaf sprays.
  // Keep the sightline through the rail open.
  function cluster(depth: number, side: number, count: number, radius: number) {
    for (let i = 0; i < count; i++) {
      const along = side + (i - (count - 1) / 2) * radius * 1.27
      const t = depth + (rand() - 0.5) * radius * 0.77
      const r = radius * (0.79 + rand() * 0.26)
      const h = r * (0.78 + rand() * 0.71)
      const [x, y, z] = point(t, along)
      const leaf = [0x74a54d, 0x93b661, 0x629751, 0x759e58][Math.floor(rand() * 4)]
      const angle = rand() * TAU
      const rim = (j: number, w: number, up: number): V => [
        x + w * r * Math.cos(angle + (j * TAU) / 6),
        y + up,
        z + w * r * Math.sin(angle + (j * TAU) / 6),
      ]
      const top = main.vertex([x, y + h, z], leaf, 0.5, 7.5 / 11)
      for (let j = 0; j < 6; j++) {
        const a = rim(j, 0.8, h * 0.73),
          b = rim(j + 1, 0.8, h * 0.73)
        main.face(rim(j + 1, 1, -0.12), rim(j, 1, -0.12), a, b, leaf, finish.privet, 0.34, j * 0.34, 0.41, 1.15)
        main.triangle(top, main.vertex(b, leaf, 0.65, 7.65 / 11), main.vertex(a, leaf, 0.4, 7.2 / 11))
        if (j % 2 === 0)
          main.spray(a, b, rim(j + 1, 1, h + 0.06), rim(j, 1, h + rand() * 0.12), leaf, j % 3 === 0 ? 0 : 1)
      }
    }
  }
  cluster(3.1, 8.3, 3, 0.57)
  cluster(4.8, 13.9, 4, 0.73)
  cluster(12.4, 9.9, 4, 0.69)
  cluster(16.2, 29.8, 5, 0.72)
  cluster(18.4, 51.7, 4, 0.83)
  cluster(7.2, -8.6, 3, 0.59)
  cluster(12.6, -17.7, 3, 0.68)
  cluster(6.4, -24.3, 4, 0.54)
  return grass
}
