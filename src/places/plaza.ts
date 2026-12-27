import { TAU, mix } from '../math.ts'
import { Place, frame, point } from './model.ts'
import type { V } from '../world/batch.ts'
import { jet } from './fountains.ts'

const red = 0x9c3e33,
  sun = 0xc5523d,
  oxide = 0x702f29
const ivory = 0xe6dcc6,
  sand = 0xcebfa1,
  steel = 0x697677
const axis = -0.202

// The two long ranks of shade frames are aligned on the church forecourt.
// Use the OSM roof axes (323001334, 323001335), with the 2019 red slats.
function canopy(s: Place, x: number, z: number) {
  const p = frame(x, z, axis)
  const y = s.floor(x, z) + 3.72
  const { stone, near } = s
  const box = (u: number, v: number, h: number, w: number, d: number, dy: number, tint: number) => {
    const [x, z] = p(u, v)
    stone.box(x, h, z, w, dy, d, tint, Math.cos(axis), Math.sin(axis), true)
  }
  for (const side of [-1, 1]) {
    const v = 1.8 * side
    box(0, v, y - 0.144, 19.74, 0.148, 0.253, red)
    box(0, v, y - 0.255, 19.8, 0.187, 0.037, oxide)
    for (const u of [-9.18, -3.06, 3.06, 9.18]) {
      const a = p(u, v),
        base = s.floor(...a)
      box(u, v, base + 0.03, 0.368, 0.368, 0.21, sand)
      box(u, v, base + 0.149, 0.315, 0.315, 0.027, oxide)
      box(u, v, (base + y) / 2 - 0.044, 0.149, 0.149, y - base - 0.173, red)
      s.solid(...a, 0.158)
      for (const f of [-0.118, 0.118]) {
        const [x, z] = p(u + f, v + f)
        near.cylinder(x, base + 0.16, z, 0.028, 0.027, 0.021, 6, steel)
      }
    }
  }
  for (let i = 0; i < 78; i++) {
    const u = (i - 38.5) * 0.252
    box(u, 0, y + 0.074, 0.104, 4.49, 0.202, i % 5 ? sun : 0xad4031)
  }
  for (const u of [-9.18, -3.06, 3.06, 9.18]) box(u, 0, y - 0.093, 0.144, 3.49, 0.156, red)
}

// The former circular fountain is now open pavement with flush stainless
// grilles. A full-width passage remains between the two rows of spouts.
function dryDeck(s: Place) {
  const p = frame(-141.62, -757.14, axis)
  const top = (u: number, v: number, rise: number) => s.surface(p(u, v), rise)
  for (let i = -8; i < 8; i++) {
    const a = i * 1.24,
      b = a + 1.24
    for (let j = -3; j < 3; j++) {
      const c = j * 0.93,
        d = c + 0.93
      const tint = j === -1 || j === 0 ? 0xc8c0ab : (j + i) % 2 ? 0x978f82 : 0xa9a493
      s.stone.quad(top(a, c, 0.037), top(a, d, 0.037), top(b, d, 0.037), top(b, c, 0.037), tint)
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      const u = (i - 5) * 1.75,
        v = 1.42 * side
      const start = p(u, v),
        end = p(u, v + 0.105 * side)
      const [x, z] = start,
        y = s.floor(x, z) + 0.061
      s.stone.cylinder(x, y - 0.067, z, 0.204, 0.204, 0.062, 12, steel)
      s.stone.cylinder(x, y - 0.007, z, 0.154, 0.154, 0.008, 12, 0x293b3f)
      for (let k = -3; k <= 3; k++) {
        const d = Math.sqrt(0.158 ** 2 - (k * 0.041) ** 2)
        s.near.rod(
          point(p(u - d, v + k * 0.041), y + 0.004),
          point(p(u + d, v + k * 0.041), y + 0.004),
          0.008,
          0xb5babb,
          4,
        )
      }
      jet(s, y, start, end, 0.38 + 0.68 * (0.5 + 0.5 * Math.sin(0.96 * i + side)), 0.049, true)
    }
    for (let i = -8; i < 8; i++) {
      const a = i * 1.24,
        b = a + 1.24
      const v = 2.79 * side
      s.stone.quad(top(a, v, 0.037), top(b, v, 0.037), top(b, v, -0.05), top(a, v, -0.05), sand)
      const u = 9.92 * side,
        c = (i * 2.79) / 8,
        d = c + 2.79 / 8
      s.stone.quad(top(u, c, 0.037), top(u, d, 0.037), top(u, d, -0.05), top(u, c, -0.05), sand)
    }
  }
}

function bandstand(s: Place) {
  const p = frame(-116.96, -761.62, axis + Math.PI / 2)
  const y = s.floor(...p(0, 0)) + 0.806
  const pt = (u: number, h: number, v: number) => point(p(u, v), y + h)
  const { stone, near } = s
  // Shallow curved apron; the platform is level on the sloping square.
  const edge = (i: number, r: number, h: number) =>
    pt(r * Math.sin((i * TAU) / 36), h, 0.82 * r * Math.cos((i * TAU) / 36))
  for (let i = 0; i < 36; i++) {
    const a = edge(i, 4.86, 0),
      b = edge(i + 1, 4.86, 0)
    stone.tri(pt(0, 0, 0), a, b, 0xd8c9ac)
    stone.quad(edge(i, 4.86, -1.36), edge(i + 1, 4.86, -1.36), b, a, sand, 1, 1, 0, 0, 0.46, 1)
    stone.quad(edge(i, 4.9, -0.176), edge(i + 1, 4.9, -0.176), edge(i + 1, 4.9, 0), edge(i, 4.9, 0), ivory)
    stone.quad(a, b, edge(i + 1, 4.9, 0), edge(i, 4.9, 0), ivory)
  }
  for (let j = 0; j < 3; j++) {
    const r = 4.9 + j * 0.39,
      h = -0.145 * (j + 1)
    for (let i = -4; i < 4; i++) {
      stone.quad(edge(i, r, h), edge(i + 1, r, h), edge(i + 1, r + 0.39, h), edge(i, r + 0.39, h), ivory)
      stone.quad(
        edge(i, r + 0.39, h),
        edge(i + 1, r + 0.39, h),
        edge(i + 1, r + 0.39, j < 2 ? h - 0.145 : -1.15),
        edge(i, r + 0.39, j < 2 ? h - 0.145 : -1.15),
        sand,
      )
    }
    for (const i of [-4, 4]) {
      stone.quad(edge(i, r, h), edge(i, r + 0.39, h), edge(i, r + 0.39, -1.15), edge(i, r, -1.15), sand)
    }
  }
  // The folded shade rises towards the audience. Each batten joins the
  // back and front curves rather than floating over a flat slab.
  const roof = (u: number, v: number, h = 0): V => pt(u, 3.32 + 0.34 * Math.sin(u * 0.55) + 0.173 * v + h, v)
  for (const side of [-1, 1]) {
    for (const v of [-2.35, 1.61]) {
      const u = side * 3.43
      stone.rod(pt(u, -0.035, v), roof(u, v), 0.115, red, 8, 0.089)
      stone.rod(pt(u, 0, v), pt(u, 0.23, v), 0.153, oxide, 8)
    }
  }
  for (let i = 0; i < 30; i++) {
    const a = mix(-4.95, 4.95, i / 30),
      b = a + 0.33
    const front = (u: number) => 3.48 - u * u * 0.041
    const rear = (u: number) => -3.54 + u * u * 0.025
    const strip = (u: number, h: number) => [roof(u, rear(u), h), roof(u, front(u), h)]
    const [al, ar] = strip(a, 0),
      [bl, br] = strip(b, 0)
    const [tl, tr] = strip(a, 0.18),
      [ul, ur] = strip(b, 0.18)
    stone.quad(al, bl, br, ar, i % 2 ? 0xca966d : 0xb9855c)
    stone.quad(tl, ul, ur, tr, 0xe3e3db)
    stone.quad(ar, br, ur, tr, ivory)
    stone.quad(al, bl, ul, tl, ivory)
    near.rod(al, ar, 0.026, oxide, 4)
    if (!i) stone.quad(al, ar, tr, tl, ivory)
    if (i === 29) stone.quad(bl, br, ur, ul, ivory)
  }
  s.solid(...p(0, 0), 4.14)
  for (const side of [-1, 1]) s.solid(...p(3.66 * side, 0.35), 1.02)
}

export function churchSquare(s: Place) {
  canopy(s, -143.41, -765.05)
  canopy(s, -140.15, -748.99)
  dryDeck(s)
  bandstand(s)
}
