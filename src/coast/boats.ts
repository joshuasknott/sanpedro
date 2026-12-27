import { colorMaterial, type V } from '../world/batch.ts'
import { Model } from './model.ts'
import type { Site, Strand } from './model.ts'

const white = 0xf3eee2,
  timber = 0xa27a51,
  navy = 0x204156
type Frame = (x: number, y: number, z: number) => V

// Lofted strakes. The sections narrow below the waterline, with a flatter
// transom aft and a pronounced sheer towards the stem.
function hull(
  m: Model,
  point: Frame,
  length: number,
  beam: number,
  depth: number,
  paint: number,
  trim: number,
  open: boolean,
) {
  const section = (t: number, side: number, h: number) => {
    const breadth = (1.03 - 0.113 * t - 0.9 * t * t) * (0.68 + h * 0.32)
    const rise = (0.29 + 0.13 * t) * t * t
    return point(0.5 * t * length * (0.901 + 0.099 * h), depth * (h + rise), 0.5 * side * beam * breadth)
  }
  const n = 14
  for (let i = 0; i < n; i++) {
    const a = (i * 2) / n - 1,
      b = ((i + 1) * 2) / n - 1
    for (const k of [-1, 1]) {
      for (const [low, high, color] of [
        [0, 0.3, navy],
        [0.3, 0.74, paint],
        [0.74, 0.88, white],
        [0.88, 1, trim],
      ]) {
        m.quad(
          section(a, k, low),
          section(b, k, low),
          section(b, k, high),
          section(a, k, high),
          color,
          1,
          1,
          0,
          0,
          0.8,
        )
      }
      m.quad(section(a, k, 1), section(b, k, 1), section(b, 0.874 * k, 1), section(a, 0.874 * k, 1), white)
      if (open) {
        m.quad(
          section(a, k * 0.86, 0.36),
          section(b, k * 0.86, 0.36),
          section(b, k * 0.874, 1),
          section(a, k * 0.874, 1),
          0xcdac81,
          1,
          1,
          0,
          0,
          0.38,
        )
      }
    }
    if (open) m.quad(section(a, -1, 0), section(b, -1, 0), section(b, 1, 0), section(a, 1, 0), navy)
    const h = open ? 0.36 : 1
    const width = open ? 0.86 : 0.874
    m.quad(
      section(a, width, h),
      section(b, width, h),
      section(b, -width, h),
      section(a, -width, h),
      open ? 0x856344 : white,
    )
  }
  for (const t of [-1, 1]) {
    m.quad(section(t, -1, 0), section(t, 1, 0), section(t, 1, 1), section(t, -1, 1), paint)
    m.rail(section(t, -1, 1), section(t, 1, 1), 0.057, trim)
  }
  return section
}

function skiff(s: Site, paint: number, trim: number, espeto = false, fishing = false) {
  const l = espeto ? 3.88 : 5.21,
    d = espeto ? 0.52 : 0.675
  const point: Frame = (x, y, z) => s.at(x, y + (espeto ? 0.24 : -0.065), z)
  for (let i = -2; i <= 2; i++) s.hit(l * i * 0.18, 0, i === 2 ? 0.35 : 0.59)
  s.shadow(0, 0, l * 1.42, 2.7)
  s.draw(
    (m) => {
      const section = hull(m, point, l, 1.455, d, paint, trim, true)
      if (fishing) {
        // Painted bow eyes and narrow ochre rubbing stripe, local Málaga
        // fishing-boat details. One hauled-up boat, clear of the beach path.
        for (const k of [-1, 1]) {
          for (let j = 0; j < 14; j++) {
            const a = j / 7 - 1,
              b = (j + 1) / 7 - 1
            m.quad(
              section(a, k * 1.012, 0.679),
              section(b, k * 1.012, 0.679),
              section(b, k * 1.012, 0.733),
              section(a, k * 1.012, 0.733),
              0xedb54b,
            )
          }
          for (const [size, side, ink] of [
            [1, 1.027, white],
            [0.59, 1.046, 0x122b3d],
          ]) {
            const eye = (i: number, sign: number) =>
              section(0.705 + 0.077 * size * Math.cos(i), k * side, 0.494 + sign * 0.135 * size * Math.sin(i))
            for (let j = 0; j < 7; j++) {
              const a = (j * Math.PI) / 7,
                b = ((j + 1) * Math.PI) / 7
              m.quad(eye(a, 1), eye(b, 1), eye(b, -1), eye(a, -1), ink)
            }
          }
        }
        // Cork floats on a line looped over the gunwale.
        for (const k of [-1, 1]) {
          const top = section(-0.215, k, 1)
          const mid = section(-0.215, k * 1.148, 0.81)
          m.rail(top, mid, 0.019, 0x846039)
          const [x, y, z] = mid
          m.cylinder(x, y - 0.238, z, 0.051, 0.109, 0.091, 9, 0xc65f32, false)
          m.cylinder(x, y - 0.147, z, 0.109, 0.11, 0.065, 9, 0xe8923f, false)
          m.cylinder(x, y - 0.082, z, 0.11, 0.041, 0.09, 9, 0xdb6728)
        }
        m.rail(point(-1.91, 0.871, -0.12), point(1.63, 0.606, -0.167), 0.048, timber)
        m.rail(point(-1.92, 0.87, -0.12), point(-1.24, 0.819, -0.128), 0.189, 0xd6a047, 0.036, true)
        m.rail(point(2.59, 1.092, 0), s.floor(2.84, 0.223, -0.204), 0.032, 0xc3a271)
        m.rail(s.floor(2.84, 0.223, -0.204), s.floor(3.143, 0.027, -0.397), 0.032, 0xc3a271)
        m.rail(s.floor(3.143, 0.027, -0.397), s.floor(3.705, 0.012, -0.592), 0.032, 0xc3a271)
      }
      for (const t of [-0.48, 0.37]) {
        if (espeto) {
          const x = l * t * 0.5
          for (const k of [-1, 1]) {
            m.rail(s.floor(x, -0.04, 0.61 * k), point(x, 0.103, 0.33 * k), 0.083, navy)
          }
          m.rail(point(x, 0.036, -0.6), point(x, 0.036, 0.6), 0.085, navy)
        } else {
          m.rail(section(t, -0.91, 0.795), section(t, 0.91, 0.795), 0.24, timber, 0.053)
          m.rail(
            s.floor((t * l) / 2, 0.049, -0.777),
            s.floor((t * l) / 2, 0.049, 0.777),
            0.125,
            0x92613b,
            0.11,
            true,
          )
        }
      }
      if (espeto) {
        for (let j = -3; j <= 3; j++) {
          const x = 0.31 * j
          m.rail(
            point(x, 0.315, -0.396),
            point(x + 0.187, 0.31, 0.36),
            0.189,
            j % 2 ? 0x5d432d : 0x392d24,
            0.126,
            true,
          )
        }
      } else {
        m.rail(point(-1.911, 0.829, 0), point(1.641, 0.606, 0.26), 0.051, timber)
        m.rail(point(-1.911, 0.829, 0), point(-1.171, 0.776, 0.051), 0.26, trim, 0.04, true)
        m.rail(point(2.51, 0.85, 0), point(2.62, 1.16, 0), 0.058, paint, 0.091, true)
      }
    },
    (m) => {
      if (espeto) {
        for (let j = -4; j <= 4; j++) {
          const x = j * 0.244
          m.rail(point(x, 0.235, 0.369), point(x + 0.06, 0.897, 0.041), 0.017, 0xc9a476)
          for (let i = 0; i < 4; i++) {
            const y = 0.56 + i * 0.062,
              v = 0.242 - i * 0.034
            m.rail(
              point(x - 0.055, y, v),
              point(x + 0.133, y + 0.023, v),
              0.036,
              i % 2 ? 0x9c9488 : 0x98958b,
              0.034,
            )
          }
        }
      } else {
        for (const k of [-1, 1]) {
          m.rail(point(-1.32, 0.693, k * 0.555), point(-1.32, 0.784, k * 0.555), 0.034, navy)
          m.rail(point(-1.43, 0.771, k * 0.555), point(-1.21, 0.771, k * 0.555), 0.044, navy)
        }
        for (let i = 0; i < 16; i++) {
          const knot = (a: number) => point(-0.1 + 0.321 * Math.cos(a), 0.277 + 0.011 * a, 0.23 * Math.sin(a))
          m.rail(knot((i * Math.PI) / 4), knot(((i + 1) * Math.PI) / 4), 0.027, 0xe0c89b)
        }
      }
    },
  )
}

function yacht(length: number, paint: number, color: number) {
  const m = new Model(),
    scale = length / 10
  const p: Frame = (x, y, z) => [x * scale, (y - 0.53) * scale, z * scale]
  hull(m, p, 10, 2.87, 1.24, paint, navy, false)
  // Stack the cabin and glazing so the windows never compete for depth
  // with a white wall just 14 mm behind them at shore viewing distances.
  const cabin = (base: number, top: number, tint: number) =>
    m.box(...p(-0.17, (base + top) / 2, 0), 3.948 * scale, (top - base) * scale, 1.754 * scale, tint)
  cabin(1.13, 1.41, white)
  cabin(1.41, 1.6, navy)
  cabin(1.6, 1.667, white)
  m.rail(p(0.617, 1.58, 0), p(0.617, 13.87, 0), 0.105 * scale, 0xb6bec1)
  m.rail(p(0.617, 2.725, 0), p(-4.022, 2.821, 1.201), 0.113 * scale, 0xb8bebd)
  for (const k of [-1, 1]) m.rail(p(0.617, 13.771, 0), p(4.749 * k, 1.556, 0), 0.024 * scale, 0x93948f)
  // Billowed main and jib taper independently towards the masthead.
  for (const side of [1, -1]) {
    const panel = (u: number, v: number) => {
      const a = 1 - v
      const x = side < 0 ? 0.536 - 4.37 * u * a : 0.756 + (3.971 * u - 0.31) * a
      const z = a * ((side < 0 ? u * 1.17 : (1 - u) * -1.27) + Math.sin(u * Math.PI) * 0.848)
      return p(x, (side < 0 ? 2.823 + v * 10.767 : 2.498 + v * 10.651) - (side > 0 ? 0.71 * a * u : 0), z)
    }
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 8; j++) {
        const shade = side < 0 && (j === 1 || j === 6) ? color : side < 0 ? white : 0xf6f3e9
        const a = panel(i / 5, j / 8),
          b = panel((i + 1) / 5, j / 8)
        if (j === 7) m.triangle(m.vertex(a, shade), m.vertex(b, shade), m.vertex(panel(0, 1), shade))
        else m.quad(a, b, panel((i + 1) / 5, (j + 1) / 8), panel(i / 5, (j + 1) / 8), shade, 1, 1, 0, 0, 0.934)
      }
  }
  return m
}

export function boats(w: Strand) {
  skiff(w.site(-1448.4, 2123.25, 2.158), 0x247e95, 0xb23e32, false, true)
  skiff(w.site(-1048.7, 1736.55, -0.55), 0x397d96, 0xc84f2e, true)
  skiff(w.site(-34, 967.1, -0.864), 0x287995, 0xd05730, true)
  skiff(w.site(329, 694.1, -0.445), 0xbe4a30, 0xe9b444)
  skiff(w.site(414.4, 600.5, -0.761), 0x3a8890, 0xf0e0c1, true)
  skiff(w.site(642.5, 438.6, -0.884), 0x187890, 0xd9412e)
  skiff(w.site(648.3, 437.1, -0.357), 0xceb052, 0x28708b)
  // All yacht surfaces use vertex colours. Avoid sampling the cutout
  // atlas with identical UVs across every triangle.
  const yachtMaterial = colorMaterial()
  const craft = [
    [-1391, 2368, 9.4, -0.203, white, 0xb95235],
    [-1256, 2180, 10.7, 0.48, navy, 0x277e99],
    [-912, 2168, 12.3, -2.45, 0xeee8d8, 0xcf6847],
    [-671, 1809, 8.6, -0.212, 0x257a8b, 0x2b536e],
    [-52, 1276, 11, 0.36, white, 0xce603c],
    [252, 1152, 8.85, 2.938, navy, 0x1c748a],
    [543, 836, 10.7, -0.349, navy, 0xc2a15d],
    [887, 629, 11.6, 0.31, 0xcde0dd, 0x257691],
    [1169, 551, 11, -2.271, white, 0xd98451],
  ].map(([x, z, length, yaw, paint, stripe]) => {
    const mesh = yacht(length, paint, stripe).addTo(w.root, yachtMaterial, false, false)!
    mesh.position.set(x, 0.143, z)
    mesh.rotation.y = yaw
    mesh.name = 'Velero'
    return {
      mesh,
      along: (x * 0.61 + z * 0.793) * 0.247 + Math.sin(x * 0.063) * 0.29,
      across: z * 0.54 - x * 0.2,
    }
  })
  return (x: number, z: number, t: number, range: number) => {
    for (const { mesh, along, across } of craft) {
      const p = mesh.position
      mesh.visible = (x - p.x) ** 2 + (z - p.z) ** 2 < (range + 12) ** 2
      if (!mesh.visible) continue
      // Match the deep water in world/swell.ts at the hull centre.
      const a = along + t * 1.43,
        b = across + t * 1.81
      p.y = 0.143 + 0.13 * Math.sin(a) + 0.049 * Math.sin(b)
      mesh.rotation.z = 0.023 * Math.cos(a)
      mesh.rotation.x = 0.039 * Math.sin(b) + 0.039
    }
  }
}
