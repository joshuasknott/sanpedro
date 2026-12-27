import * as THREE from 'three'
import { frame, Place, point, polar, type Masonry } from './model.ts'

// Cut-out faces and returns are actual geometry, legible in profile and
// from a distance. The small alphabet also serves the bronze dedication.
const round = [
  0, 20, 4, 10, 13, 3, 24, 0, 48, 0, 59, 3, 68, 10, 72, 20, 72, 80, 68, 90, 59, 97, 48, 100, 24, 100, 13, 97, 4, 90,
  0, 80,
]
const counter = [17, 24, 19, 19, 25, 16, 47, 16, 53, 19, 55, 24, 55, 76, 53, 81, 47, 84, 25, 84, 19, 81, 17, 76]
const bowl = [17, 55, 42, 55, 50, 60, 52, 66, 52, 74, 49, 81, 42, 84, 17, 84]
const glyphs: Record<string, number[][]> = {
  A: [
    [0, 0, 28, 100, 49, 100, 78, 0, 59, 0, 54, 20, 23, 20, 18, 0],
    [27, 36, 39, 79, 50, 36],
  ],
  C: [
    [
      72, 32, 72, 20, 68, 10, 59, 3, 48, 0, 24, 0, 13, 3, 4, 10, 0, 20, 0, 80, 4, 90, 13, 97, 24, 100, 48, 100, 59,
      97, 68, 90, 72, 80, 72, 68, 55, 68, 55, 76, 53, 81, 47, 84, 25, 84, 19, 81, 17, 76, 17, 24, 19, 19, 25, 16,
      47, 16, 53, 19, 55, 24, 55, 32,
    ],
  ],
  D: [
    [0, 0, 0, 100, 42, 100, 55, 97, 65, 89, 72, 76, 72, 24, 65, 11, 55, 3, 42, 0],
    [17, 16, 40, 16, 49, 19, 55, 29, 55, 71, 49, 81, 40, 84, 17, 84],
  ],
  E: [[0, 0, 0, 100, 63, 100, 63, 84, 17, 84, 17, 59, 57, 59, 57, 43, 17, 43, 17, 16, 63, 16, 63, 0]],
  L: [[0, 0, 0, 100, 17, 100, 17, 16, 61, 16, 61, 0]],
  M: [[0, 0, 0, 100, 21, 100, 43, 43, 65, 100, 86, 100, 86, 0, 69, 0, 69, 65, 50, 18, 36, 18, 17, 65, 17, 0]],
  N: [[0, 0, 0, 100, 18, 100, 55, 32, 55, 100, 72, 100, 72, 0, 54, 0, 17, 67, 17, 0]],
  O: [round, counter],
  P: [[0, 0, 0, 100, 46, 100, 57, 97, 66, 89, 69, 78, 69, 61, 65, 50, 57, 43, 46, 39, 17, 39, 17, 0], bowl],
  Q: [round, counter],
  R: [
    [0, 0, 0, 100, 46, 100, 57, 97, 66, 89, 69, 78, 69, 61, 65, 50, 54, 41, 75, 0, 55, 0, 35, 39, 17, 39, 17, 0],
    bowl,
  ],
  S: [
    [
      0, 24, 18, 24, 21, 18, 29, 15, 44, 15, 52, 19, 54, 28, 50, 36, 14, 50, 5, 57, 1, 68, 1, 81, 6, 91, 15, 98, 24,
      100, 47, 100, 57, 97, 65, 90, 69, 77, 51, 77, 48, 83, 42, 85, 27, 85, 20, 82, 18, 73, 21, 66, 58, 52, 66, 45,
      71, 34, 71, 19, 65, 9, 57, 3, 46, 0, 24, 0, 12, 3, 4, 11,
    ],
  ],
  T: [[0, 84, 0, 100, 70, 100, 70, 84, 44, 84, 44, 0, 26, 0, 26, 84]],
  U: [
    [
      0, 100, 17, 100, 17, 26, 21, 19, 29, 16, 43, 16, 51, 19, 55, 26, 55, 100, 72, 100, 72, 22, 66, 9, 58, 3, 47,
      0, 25, 0, 14, 3, 6, 9, 0, 22,
    ],
  ],
}

function shapes(char: string) {
  const parts = glyphs[char.normalize('NFD')[0]]
  return parts.map((p) => {
    const q = []
    for (let i = 0; i < p.length; i += 2) q.push(new THREE.Vector2(p[i], p[i + 1]))
    return q
  })
}

function width(char: string) {
  return char === ' ' ? 0.4 : Math.max(...shapes(char)[0].map((p) => p.x)) / 100
}

function textShape(
  m: Masonry,
  label: string,
  height: number,
  depth: number,
  color: number,
  shade: number,
  baseline: (u: number) => [number, number, number, number],
) {
  const spacing = 0.116
  const length = [...label].reduce((n, c) => n + width(c) + spacing, -spacing)
  let cursor = -length / 2
  for (const c of label) {
    const w = width(c)
    const centre = (cursor + w / 2) * height
    cursor += w + spacing
    if (c === ' ') continue
    const [x, y, z, angle] = baseline(centre),
      p = frame(x, z, angle)
    const piece = (rings: THREE.Vector2[][], relief = 0) => {
      const coord = (v: THREE.Vector2, d: number) =>
        point(p((v.x / 100 - w / 2) * height, d), y + (v.y * height) / 100)
      const face = rings.flat().map((v) => coord(v, depth / 2 + relief)),
        back = rings.flat().map((v) => coord(v, -depth / 2))
      for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1))) {
        m.tri(face[i], face[j], face[k], color)
        m.tri(back[i], back[k], back[j], shade)
      }
      let offset = 0
      for (const ring of rings) {
        for (let j = 0; j < ring.length; j++) {
          const a = j + offset,
            b = ((j + 1) % ring.length) + offset
          m.quad(face[a], face[b], back[b], back[a], shade)
        }
        offset += ring.length
      }
    }
    piece(shapes(c))
    if (c === 'Á' || c === 'É') {
      piece([
        [
          new THREE.Vector2(27, 106),
          new THREE.Vector2(42, 124),
          new THREE.Vector2(62, 124),
          new THREE.Vector2(41, 106),
        ],
      ])
      // Recessed steel cleat behind the acute accent of the freestanding Á.
      if (c === 'Á') {
        const a = p(-0.013 * height, -0.36 * depth)
        m.rod(point(a, y + 0.984 * height), point(a, y + 1.1 * height), 0.019, 0x696b65)
      }
    }
    if (c === 'Q')
      piece(
        [
          [
            new THREE.Vector2(37, 28),
            new THREE.Vector2(54, 28),
            new THREE.Vector2(80, -5),
            new THREE.Vector2(63, -5),
          ],
        ],
        0.001,
      )
  }
}

// The A-397 island at the A-7 interchange, facing the incoming traffic.
// The freestanding white letters replaced the long-removed highway arch.
export function entranceLetters(s: Place) {
  const centre = 0.444,
    radius = 18.65
  const at = (t: number, dt: number) => polar(556.42, -749.18, radius + dt, t)
  const base = (t: number, r: number, h: number) => s.surface(at(t, r), h)
  for (let j = 0; j < 56; j++) {
    const a = centre + (j - 28) * 0.0234,
      b = a + 0.0234
    for (const sign of [-1, 1]) {
      const r = sign * 0.36
      s.stone.quad(base(a, r, -0.12), base(b, r, -0.12), base(b, r, 0.36), base(a, r, 0.36), 0x928e7f)
      if (j === 0 || j === 55) {
        const k = j === 0 ? a : b
        s.stone.quad(base(k, r, -0.12), base(k, 0, -0.12), base(k, 0, 0.36), base(k, r, 0.36), 0x928e7f)
      }
    }
    s.stone.quad(base(a, -0.36, 0.36), base(a, 0.36, 0.36), base(b, 0.36, 0.36), base(b, -0.36, 0.36), 0xc4baa6)
    if (!(j % 2)) s.solid(...at(b, 0), 0.41)
  }
  textShape(s.stone, 'SAN PEDRO ALCÁNTARA', 1.56, 0.27, 0xfffcf0, 0xdbded9, (u) => {
    const angle = centre + u / radius
    const [x, z] = at(angle, 0)
    return [x, s.floor(x, z) + 0.295, z, -angle]
  })
}

export function dedication(m: Masonry, x: number, y: number, z: number, angle: number) {
  const p = frame(x, z, angle)
  textShape(m, 'MARQUÉS DEL DUERO', 0.081, 0.008, 0xd7bd80, 0xb19b63, (u) => {
    const [x, z] = p(u, 0)
    return [x, y, z, angle]
  })
}
