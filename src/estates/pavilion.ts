import { bar } from '../heritage/site.ts'
import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { finish, type Work } from './finishes.ts'
import type { Solid } from './layout.ts'

// IGN PNOA MA, July 2025 (scne.es, CC BY 4.0). The two flat end roofs
// are already DGC buildings. Measure along their facing pool corners,
// positive d towards the water. Fabric, heights and furniture inferred.
const length = Math.hypot(12.85, 1.5)
const ux = 12.85 / length,
  uz = 1.5 / length
const point = (u: number, d: number, y: number): V => [-1425.575 + ux * u - uz * d, y, 1220.8 + uz * u + ux * d]
const pale = 0xf7f4eb,
  rail = 0x777971,
  teak = 0x805b43,
  linen = 0xeae1ce
const posts = [-5.93, -2.12, 2.12, 5.93]
const rows = [-5.67, 1.78]

// Only the feet and furniture occupy the walk. Leave the centre bay
// clear from the north path to the head of the T, and the west shutter
// accessible between the end posts.
const disc = (u: number, d: number, r: number) => {
  const [x, , z] = point(u, d, 0)
  return { x, z, r }
}
export const pavilionSolids: Solid[] = posts.flatMap((u) => rows.map((d) => disc(u, d, 0.204)))
for (const sign of [-1, 1]) {
  for (const u of [3.23, 3.79, 4.35, 4.91]) pavilionSolids.push(disc(sign * u, 1.71, 0.324))
  for (const u of [2.99, 3.63, 4.27, 4.91, 5.55]) pavilionSolids.push(disc(sign * u, 4.45, 0.405))
  for (const d of [5.1, 5.72]) pavilionSolids.push(disc(sign * 5.55, d, 0.396))
  pavilionSolids.push(disc(sign * 4.12, 5.74, 0.418))
}

function ground(streets: Streets, u: number, d: number) {
  const [x, , z] = point(u, d, 0)
  return streets.surface(x, z)
}
function box(
  m: Work,
  u: number,
  d: number,
  y: number,
  w: number,
  t: number,
  h: number,
  color: number,
  bottom = false,
) {
  const [x, , z] = point(u, d, y)
  m.box(x, y, z, w, h, t, color, ux, uz, bottom)
}

// Taut side panels run towards the pool. On the wider middle span the
// folds run across the walkway. Each hem meets its carrier at the ends.
function shade(m: Work, y: number, lo: number, hi: number, across: boolean, fine: boolean) {
  const n = across ? 5 : 3
  const start = across ? -5.76 : lo,
    end = across ? 1.87 : hi
  for (let i = 0; i < n; i++) {
    const a = start + ((end - start) * i) / n,
      b = start + ((end - start) * (i + 1)) / n
    const pos = (t: number, far: boolean, drop = 0) => {
      const x = a + (b - a) * t
      const height = y - (across ? 0.136 : 0.109) * 4 * t * (1 - t) - drop
      return across ? point(far ? hi : lo, x, height) : point(x, far ? 1.87 : -5.76, height)
    }
    if (fine) {
      if (i > 0) {
        if (across) box(m, (lo + hi) / 2, a, y - 0.018, hi - lo + 0.03, 0.061, 0.066, rail, true)
        else box(m, a, -1.945, y - 0.018, 0.059, 7.65, 0.066, rail, true)
      }
      if (across) continue
      // Bound edge of the fabric, visible looking back from the pool.
      for (let j = 0; j < 4; j++) {
        const l = j / 4,
          r = (j + 1) / 4
        m.quad(pos(l, true, 0.078), pos(r, true, 0.078), pos(r, true, 0.094), pos(l, true, 0.094), 0xb6aa91)
      }
      continue
    }
    for (let j = 0; j < 4; j++) {
      const l = j / 4,
        r = (j + 1) / 4
      m.quad(pos(l, false), pos(l, true), pos(r, true), pos(r, false), [0xe2ddce, 0xf3efe3, 0xf9f6eb, 0xece7db][j])
      if (!across) m.quad(pos(l, true), pos(r, true), pos(r, true, 0.078), pos(l, true, 0.078), linen)
    }
  }
}

function pergola(m: Work, streets: Streets, fine: boolean) {
  const y = ground(streets, posts[0], rows[0]) + 2.45
  for (const u of posts) {
    for (const d of rows) {
      const base = ground(streets, u, d)
      if (!fine) {
        box(m, u, d, base + 0.041, 0.29, 0.29, 0.278, 0xd6cbb8)
        box(m, u, d, (base + y) / 2, 0.207, 0.207, y - base + 0.014, pale)
      } else {
        box(m, u, d, base + 0.182, 0.237, 0.237, 0.059, rail)
        box(m, u, d, y - 0.064, 0.226, 0.226, 0.081, 0xd2cabc, true)
        // Recessed light facing out from the post shoe.
        const t = d === rows[0] ? -1 : 1
        box(m, u, d + t * 0.112, base + 0.399, 0.114, 0.033, 0.16, rail, true)
        const q = (a: number, h: number) => point(u + a, d + t * 0.131, base + h)
        m.glass(q(-0.038, 0.354), q(0.038, 0.354), q(0.038, 0.413), q(-0.038, 0.413))
      }
    }
    if (!fine) box(m, u, -1.945, y + 0.305, 0.158, 8.04, 0.211, pale, true)
  }
  for (const d of rows) {
    if (!fine) {
      box(m, 0, d, y + 0.103, 12.188, 0.245, 0.206, pale, true)
      box(m, 0, d, y + 0.305, 4.09, 0.123, 0.2, pale, true)
      for (const sign of [-1, 1]) box(m, sign * 4.025, d, y + 0.28, 3.67, 0.123, 0.164, pale, true)
    } else box(m, 0, d, y - 0.002, 11.8, 0.082, 0.026, 0xb1ab98, true)
  }
  for (let j = 0; j < 3; j++) shade(m, y + 0.404, posts[j] + 0.071, posts[j + 1] - 0.071, j === 1, fine)
}

// Two square shades on the pool apron. The corners sit higher than
// the scalloped centres. The small top vent masks the rib ends.
function parasol(m: Work, streets: Streets, sign: number, fine: boolean) {
  const u = sign * 4.12,
    d = 5.74
  const base = ground(streets, u, d),
    y = base + 2.56
  const [x, , z] = point(u, d, base)
  const rim = (i: number, s: number, h: number) => {
    const a = [-1, 0, 1, 1, 1, 0, -1, -1][i % 8],
      b = [-1, -1, -1, 0, 1, 1, 1, 0][i % 8]
    const t = i % 2 ? s * 0.975 : s
    return point(u + t * a, d + t * b, y + h - (i % 2 ? 0.043 : 0) * s)
  }
  for (let i = 0; i < 8; i++) {
    if (fine) {
      bar(m, [x, y + 0.422, z], rim(i, 1.47, -0.016), 0.029, 0xb1a695)
      if (i % 2 === 0) bar(m, [x, y - 0.25, z], rim(i, 0.63, 0.249), 0.024, rail)
    } else {
      m.quad(
        rim(i, 1.48, 0),
        rim(i + 1, 1.48, 0),
        rim(i + 1, 0.118, 0.445),
        rim(i, 0.118, 0.445),
        i % 2 ? 0xd1cebe : 0xdddcd0,
      )
      m.quad(rim(i, 1.48, -0.085), rim(i + 1, 1.48, -0.085), rim(i + 1, 1.48, 0), rim(i, 1.48, 0), 0xc3bfaf)
    }
  }
  if (fine) {
    m.cylinder(x, y + 0.492, z, 0.057, 0.038, 0.082, 8, teak)
    m.cylinder(x, y - 0.299, z, 0.068, 0.068, 0.102, 8, rail)
    m.cylinder(x, base + 0.407, z, 0.383, 0.384, 0.042, 12, teak, false)
  } else {
    box(m, u, d, y + 0.462, 0.365, 0.365, 0.064, linen, true)
    m.cylinder(x, base - 0.095, z, 0.045, 0.04, y - base + 0.539, 8, rail, false)
    m.cylinder(x, base - 0.123, z, 0.218, 0.145, 0.564, 8, 0x978a75, false)
    m.cylinder(x, base + 0.438, z, 0.391, 0.412, 0.063, 12, 0xebdcc4)
  }
}

function seating(m: Work, streets: Streets, s: number, fine: boolean) {
  const y = ground(streets, s * 4.26, 4.45)
  const cushions = [linen, 0xf2eadb, 0xe5dccb]
  if (!fine) {
    for (const [u, d, w, t] of [
      [4.26, 4.45, 3.28, 0.78],
      [5.55, 5.46, 0.746, 1.22],
    ]) {
      box(m, s * u, d, y + 0.047, w - 0.104, t - 0.104, 0.424, 0x614737)
      box(m, s * u, d, y + 0.292, w, t, 0.078, teak)
    }
    box(m, s * 4.26, 4.137, y + 0.579, 3.28, 0.145, 0.515, linen)
    box(m, s * 5.83, 5.141, y + 0.579, 0.14, 1.857, 0.515, linen)
    for (let i = 0; i < 3; i++) box(m, s * (3.15 + i * 1.04), 4.527, y + 0.395, 1.022, 0.613, 0.147, cushions[i])
    box(m, s * 5.47, 5.46, y + 0.395, 0.575, 1.197, 0.147, cushions[1])
  } else {
    for (let i = 0; i < 4; i++) {
      const h = y + 0.374 + 0.126 * i
      box(m, s * 4.26, 4.042, h, 3.28, 0.048, 0.083, teak, true)
      box(m, s * 5.923, 5.052, h, 0.048, 1.97, 0.083, teak, true)
    }
    // Textured cushion covers with a contrasting welt.
    for (let i = 0; i < 3; i++) {
      const u = s * (3.15 + i * 1.04)
      const q = (a: number, h: number) => point(u + a, 4.343, y + 0.441 + h)
      box(m, u, 4.266, y + 0.61, 0.962, 0.143, 0.341, i === 1 ? 0xbdb9a6 : 0x718d86, true)
      m.face(
        q(-0.48, 0),
        q(0.48, 0),
        q(0.48, 0.338),
        q(-0.48, 0.338),
        i === 1 ? 0xe9dabb : 0x89a59c,
        finish.lime,
        2,
      )
      box(m, u, 4.837, y + 0.432, 1.015, 0.019, 0.015, 0xc7b597)
    }
  }
}

function trough(m: Work, streets: Streets, s: number, fine: boolean) {
  const u = 4.07 * s,
    d = 1.71
  const y = ground(streets, u, d) + 0.47
  if (!fine) {
    box(m, u, d, y - 0.31, 2.23, 0.62, 0.62, 0xd7caba)
    box(m, u, d, y + 0.008, 2.07, 0.49, 0.021, 0x554033)
  } else {
    for (const t of [-1, 1]) {
      box(m, u, d + t * 0.276, y - 0.008, 2.268, 0.087, 0.072, pale, true)
      box(m, u + t * 1.09, d, y - 0.008, 0.088, 0.464, 0.072, pale, true)
    }
  }
  for (let i = 0; i < 5; i++) {
    const c = u + (i - 2) * 0.408
    const h = i % 2 ? 0.39 : 0.55
    for (let j = 0; j < (fine ? 6 : 2); j++) {
      const a = i * 1.91 + j * (fine ? 1.047 : 1.571)
      const leaf = (side: number, r: number, height: number) =>
        point(c + Math.cos(a) * r - Math.sin(a) * side, d + Math.sin(a) * r + Math.cos(a) * side, y + height)
      if (fine) {
        const l = leaf(-0.063, 0.153, 0.26),
          r = leaf(0.063, 0.153, 0.26)
        m.quad(leaf(0, 0.021, 0), l, leaf(0, 0.286, h), r, j % 2 ? 0x738349 : 0x62805b)
      } else
        m.spray(
          leaf(-0.206, 0, 0.006),
          leaf(0.206, 0, 0.006),
          leaf(0.28, 0, h),
          leaf(-0.28, 0, h),
          i % 2 ? 0x6d8548 : 0x879b5c,
          j,
        )
    }
  }
}

export function pavilion(m: Work, streets: Streets, fine: boolean) {
  pergola(m, streets, fine)
  for (const sign of [-1, 1]) {
    trough(m, streets, sign, fine)
    seating(m, streets, sign, fine)
    parasol(m, streets, sign, fine)
  }
}
