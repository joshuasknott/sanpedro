import { random, TAU } from '../math.ts'
import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import type { Model, Site, Strand } from './model.ts'
import { access, marker, rescue, shower } from './access.ts'
import { beds, terrace } from './lidos.ts'

const slate = [0x9a9283, 0x847e72, 0x82776d, 0xa19887, 0x736e69, 0xaaa18e, 0x756e64]
const gravel = [0x968574, 0x91806e, 0x75706a, 0xad9d91, 0x665f57, 0xa59079]

// Angular stone armour with partly buried toes, a darker tideline and
// individually split caps. Rock tips alone extend below the surf.
function boulder(m: Model, s: Site, u: number, v: number, radius: number, crown: number, rng: () => number) {
  const p = s.floor(u, 0, v),
    angle = rng() * TAU,
    color = slate[Math.floor(rng() * slate.length)]
  const h = Math.max(-0.11, p[1] - 0.25) + crown
  const lower: V[] = [],
    upper: V[] = []
  for (let i = 0; i < 5; i++) {
    const a = (i * TAU) / 5 + angle + rng() * 0.33
    const r = radius * (0.83 + rng() * 0.44),
      x = Math.sin(a) * r,
      z = Math.cos(a) * r
    lower.push([p[0] + x, p[1] - 0.46, p[2] + z])
    const scale = 0.46 + rng() * 0.42
    upper.push([p[0] + x * scale, h - rng() * radius * 0.32, p[2] + z * scale])
  }
  m.skin = 'stone'
  const peak: V = [p[0] - radius * 0.16, h + radius * 0.06, p[2] + radius * 0.12]
  // Bake one disc per exposed stone as we build the mesh. The lower ring
  // is buried, so use the narrower shoulder. Skip steps and offshore rows
  // beyond the walker's reach even at the wading limit.
  if (v < 3 && peak[1] - Math.max(0, p[1]) > 0.28) s.hit(u, v, radius * 0.73)
  for (let i = 0; i < 5; i++) {
    const j = (i + 1) % 5
    m.quad(lower[i], lower[j], upper[j], upper[i], color, 1, 1, 0, 0, 0.19, 0.88)
    m.triangle(
      m.vertex(upper[i], color, 0, 0),
      m.vertex(upper[j], color, 1, 0),
      m.vertex(peak, color, 0.5, 1, 1.14),
    )
  }
  m.skin = 'paint'
}

// The western four groynes off the golf course and hotel are mostly
// submerged. The three to the east have conspicuous hooked shingle heads.
function groyne(s: Site, length: number, low: boolean) {
  const count = Math.ceil(length / 1.1)
  s.draw(
    (m) => {
      const rng = random(Math.floor(s.x * 671))
      for (let i = -3; i <= count; i++) {
        const f = i / count,
          width = 0.86 + 0.47 * Math.max(0, f)
        for (let j = -1; j <= 1; j++) {
          const r = (0.68 + rng() * 0.42) * width
          const crown = (low ? 0.33 : 0.6) + rng() * 0.32 - 0.21 * Math.abs(j)
          boulder(m, s, j * 1.08 * width + rng() * 0.5 - 0.25, i * 1.1 + rng() * 0.71, r, crown, rng)
        }
      }
    },
    (m) => {
      const rng = random(Math.floor(s.x * 71))
      for (let i = 0; i < 42; i++) {
        const u = (i % 2 ? -1 : 1) * (1.13 + rng() * 1.23)
        boulder(m, s, u, rng() * (length + 4) - 4, 0.14 + rng() * 0.34, 0.13 + rng() * 0.27, rng)
      }
    },
  )
}

function wrack(s: Site) {
  s.world.trim.add(s.x, s.z, (m) => {
    const rng = random(Math.round(s.x * 277))
    for (let i = 0; i < 51; i++) {
      const u = 9 * (rng() - rng()),
        v = 1.2 * (rng() - rng()) + 0.22 * Math.sin(u)
      const p = s.floor(u, 0, v),
        r = 0.029 + rng() ** 3 * 0.146
      const color = gravel[Math.floor(rng() * gravel.length)]
      const a = TAU * rng(),
        width = 0.48 + 0.38 * rng(),
        h = 0.25 + rng() * 0.2
      const peak = m.vertex([p[0] + r * 0.13, p[1] + r * h, p[2]], color)
      for (let j = 0; j < 6; j++) {
        const x = r * Math.cos((j * TAU) / 6),
          z = r * width * Math.sin((j * TAU) / 6)
        const dx = x * Math.cos(a) - z * Math.sin(a),
          dz = z * Math.cos(a) + x * Math.sin(a)
        m.vertex([p[0] + dx, p[1] - 0.22 * r, p[2] + dz], color, 0, 0, 0.2)
        m.vertex([p[0] + dx * 0.74, p[1] + r * h * 0.68, p[2] + dz * 0.74], color, 0, 0, 0.71)
      }
      for (let j = 0; j < 6; j++) {
        const left = peak + 1 + 2 * j,
          right = peak + 1 + 2 * ((j + 1) % 6)
        m.triangle(peak, right + 1, left + 1)
        m.triangle(left, left + 1, right)
        m.triangle(right, left + 1, right + 1)
      }
    }
  })
}

// Low weathered rope returns mark the edge, leaving the desire line from
// Calle 9A and the sand path across the beach unobstructed.
function rope(s: Site, length: number) {
  const n = Math.ceil(length / 2.65)
  // Six intervals per bay keep the 31 cm walker clear of the rope even
  // midway between discs. Stop exactly at the terminal posts.
  for (let i = 0; i <= n * 6; i++) s.hit((i * length) / (n * 6), 0, i % 6 ? 0.08 : 0.115)
  s.draw((m) => {
    for (let i = 0; i <= n; i++) {
      const x = (i * length) / n
      m.cylinder(...s.floor(x, -0.08, 0), 0.077, 0.068, 0.94 + Math.sin(i * 4.6) * 0.035, 7, 0x95806b)
      if (i < n)
        for (let j = 0; j < 4; j++) {
          const knot = (t: number) => s.floor(x + (length * t) / n, 0.76 - 0.15 * Math.sin(t * Math.PI), 0)
          m.rail(knot(j / 4), knot((j + 1) / 4), 0.036, 0xb9a687)
        }
    }
  })
}

export function guadalmina(w: Strand, streets: Streets) {
  // OSM ways 483434706–712, checked against IGN PNOA. Cross the game's
  // surveyed waterline, which differs slightly from the historic OSM tips.
  for (const [x, angle, length] of [
    [-1422, -0.62, 9],
    [-1378, -0.67, 7],
    [-1345, -0.62, 9],
    [-1303, -0.56, 6],
    [-1252, -0.44, 16],
    [-1152, -0.4, 15],
    [-1047, -0.34, 17],
  ])
    groyne(w.site(x, streets.shore(x), angle), length, length < 12)
  const rng = random(117)
  for (let x = -1510; x < -570; x += 13 + rng() * 21) {
    const angle = Math.atan((streets.shore(x + 9) - streets.shore(x - 9)) / 18)
    wrack(w.site(x, streets.shore(x) - 8 - rng() * 5, angle))
  }

  // The hotel was being refurbished in December 2026. Do not fill the
  // mapped hotel concessions with operating lidos or repeat paseo furniture.
  const west = w.site(-1483.4, 2114.1, -0.8)
  // The last run is angled toward the walking destination (-1460, 2126).
  access(w.site(-1483.41, 2114.12, -1.101).offset(0, 2.1), 24.55, false)
  marker(west.offset(-4.8, 3.5), 'guadalmina')
  rope(west.offset(-24, 4.8), 17)
  rope(west.offset(7.9, 10.2), 13)
  const hotel = w.site(-1343, 1986, -0.71)
  rope(hotel.offset(-28, -11.6), 20)
  rope(hotel.offset(6, -6.7), 16)
  marker(hotel.offset(6.3, 3.7), 'guadalmina')

  // Calle 12 and Calle 13. The real beach has isolated facilities, with a
  // long open stretch beyond the chiringuito towards Las Bóvedas.
  access(w.site(-1117.7, 1781.5, -0.532), 36, false)
  marker(w.site(-1121.2, 1788, -0.575), 'guadalmina')
  beds(w.site(-1187.4, 1862, -0.707), 6, 2, 0xe8e4d9, 127)
  beds(w.site(-1160.65, 1839.48, -0.707), 6, 2, 0xe4dfd4, 437)
  const sol = w.site(-1040, 1715, -0.595)
  terrace(sol.offset(12.3, 0), 'sol', 0xc57548)
  beds(sol.offset(2.6, 16.1), 4, 1, 0xced9d3, 251)
  rescue(w.site(-1057.3, 1747.8, -0.595))
  access(w.site(-1061, 1731.5, -0.595), 34, false)
  shower(w.site(-1054.8, 1722.9, -0.595))
  marker(w.site(-1021, 1717, -0.535), 'guadalmina')
}
