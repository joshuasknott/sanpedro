import * as THREE from 'three'
import type { Streets } from '../world/town.ts'
import type { V } from '../world/batch.ts'
import { iron, lime, type P, type Works } from './model.ts'

// The converted block is a single concave collision polygon. Its eastern shed
// retains a broad pitched roof with a translucent strip over the working floor.
export function workshops(s: Works, p: P[], base: number) {
  const front = s.face(p[0], p[1], base)
  const w = front.w
  const roof = 5.2
  const crest = (u: number, d: number): V => front.at(u, roof + 2.57 * (1 - Math.abs((2 * u) / w - 1)), -d)
  const shape = p.map(([x, z]) => new THREE.Vector2(x, z))
  const vertices = p.map(([x, z]) => s.trim.vertex([x, base + roof, z], 0xaba89c))
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(shape, []))
    s.trim.triangle(vertices[a], vertices[b], vertices[c])
  for (let j = 0; j < p.length; j++) {
    const f = s.face(p[j], p[(j + 1) % p.length], base)
    const { w: length, box, at } = f
    f.wall(roof, [0xe8ddc2, 0xe2dbc9, 0xd5cbb8, 0xf7edda][j % 4])
    box(length / 2, -0.34, 0.014, length, 2.26, 0.074, 0xa39886)
    box(length / 2, 5.17, 0.025, length, 0.16, 0.26, 0x817c71)
    if (length < 5) continue
    const bays = Math.max(1, Math.floor(length / 5))
    for (let i = 0; i < bays; i++) {
      const x = (length * (i + 0.5)) / bays
      const door = (i + j) % 3 === 0 || j === 10
      if (i) box((length * i) / bays, 1.82, 0.06, 0.28, 6.58, 0.18, 0xf9f0dd)
      if (door) {
        const width = Math.min(4.15, length / bays - 0.95)
        const shade = [0x67787c, 0x81675b, 0x788887][(i + 2 * j) % 3]
        box(x, 1.05, 0.05, width, 5.09, 0.078, shade)
        box(x, 3.72, 0.14, width + 0.33, 0.27, 0.39, 0x504942)
        for (let row = -8; row < 20; row++) {
          const y = 0.08 + row * 0.18,
            l = x - width / 2,
            r = x + width / 2
          s.fine.quad(at(l, y, 0.094), at(r, y, 0.094), at(r, y + 0.022, 0.107), at(l, y + 0.022, 0.107), 0x494e4d)
        }
      } else {
        f.arch(x, 2.15, 2.21, 1.16)
        box(x, 2, 0.09, 2.6, 0.11, 0.35, 0xd6c3ae)
      }
    }
    box(0.31, 1.82, 0.19, 0.085, 6.63, 0.093, 0x6b6960, s.fine)
  }
  const depth = 23.4
  for (const d of [0, depth]) {
    const vertex = (u: number) => s.trim.vertex(crest(u, d), 0xe4dac1)
    s.trim.triangle(vertex(0), vertex(w / 2), vertex(w))
  }
  for (let i = 0; i < 32; i++) {
    const a = (i * w) / 32,
      b = ((i + 1) * w) / 32
    const light = i === 13 || i === 14
    s.trim.quad(
      crest(a, 0),
      crest(b, 0),
      crest(b, depth),
      crest(a, depth),
      light ? 0xe2eff1 : [0xaaa79f, 0xb4afa8, 0xb2aca3][i % 3],
    )
    const [x, y, z] = crest(a, depth / 2)
    s.fine.box(x, y + 0.025, z, 0.048, 0.072, depth, 0x817d76, (p[1][0] - p[0][0]) / w, (p[1][1] - p[0][1]) / w)
  }
  for (const j of [7, 10, 12]) {
    const f = s.face(p[j], p[j + 1], base)
    f.box(f.w / 2, 5.36, -0.13, f.w, 0.36, 0.28, lime)
    f.box(f.w / 2, 5.56, -0.13, f.w + 0.14, 0.085, 0.37, 0x918679)
  }
}

export function courtyard(s: Works, streets: Streets, p: P[]) {
  const { at, box } = s.face(p[0], p[6], 0)
  const level = (u: number, v: number) => {
    const [x, , z] = at(u, 0, v)
    return streets.surface(x, z)
  }
  // The PNOA court runs between the nave, the service block and the pitch.
  // Each course follows the rendered terrain, including across tile boundaries.
  const slab = (i: number, j: number): V => {
    const u = -0.4 + 0.708 * i,
      v = 11.33 + 0.61 * j
    return at(u, level(u, v) + 0.026, v)
  }
  const lip = (a: V, b: V) => {
    s.trim.quad([a[0], a[1] - 0.08, a[2]], [b[0], b[1] - 0.08, b[2]], b, a, 0x938777)
  }
  let row = Array.from({ length: 41 }, (_, i) => slab(i, 0))
  for (let j = 1; j <= 30; j++) {
    const next = row.map((_, i) => slab(i, j))
    lip(row[0], next[0])
    lip(next[40], row[40])
    for (let i = 0; i < 40; i++) {
      if (j === 30) lip(next[i], next[i + 1])
      if (j === 1) lip(row[i + 1], row[i])
      // Leave an alcorque around the existing pine at (-568.32, 223.55).
      if ((i === 13 || i === 14) && (j === 15 || j === 16)) {
        if (i === 13) lip(next[i], row[i])
        else lip(row[i + 1], next[i + 1])
        if (j === 15) lip(row[i], row[i + 1])
        else lip(next[i + 1], next[i])
        continue
      }
      const border = i === 0 || i === 39 || j === 30 || (i >= 12 && i <= 15 && j >= 14 && j <= 17)
      const salmon = i % 7 === 4 && j < 25
      const stone = border ? 0x9f9489 : salmon ? 0xdba98d : 0xcfc6b8
      const tone = 0.91 + 0.011 * ((j * 71 + i * 19 + i * j) % 11)
      s.shell.quad(next[i], next[i + 1], row[i + 1], row[i], stone, 0.18, 0.15, i * 0.18, -j * 0.15, tone, tone)
    }
    row = next
  }
  // Two slatted bays, open underneath. Only the columns collide.
  const top = level(14, 26) + 3.35
  for (const u of [6.5, 13.5, 20.5]) {
    for (const d of [24.6, 28.4]) {
      const y = level(u, d) - 0.1
      const [x, , z] = at(u, 0, d)
      s.trim.cylinder(x, y, z, 0.105, 0.105, top - y, 8, 0x505656)
      s.solids.push({ x, z, r: 0.13 })
    }
    box(u, top, 26.5, 0.19, 0.23, 4.37, 0x515655)
  }
  for (const v of [24.44, 28.56]) box(13.5, top + 0.04, v, 14.41, 0.27, 0.13, 0x606765)
  for (let i = 0; i < 66; i++) {
    box(6.57 + i * 0.213, top + 0.17, 26.5, 0.104, 0.11, 4.07, 0x9c8060)
  }
  // Low white service building at the west entrance to the performance court.
  const y = level(2.5, 19.55)
  box(2.5, y + 1.16, 19.55, 2.86, 3.86, 6.64, lime)
  box(2.5, y + 3.12, 19.55, 2.98, 0.088, 6.76, 0xece7dd)
  box(2.5, y + 1.05, 22.91, 1.95, 2.49, 0.1, 0x78817e)
  box(2.5, y + 1.05, 22.975, 0.023, 2.49, 0.04, iron, s.fine)
  for (let i = 0; i < 9; i++)
    for (const u of [1.49, 3.51]) {
      const [x, , z] = at(u, 0, 16.65 + i * 0.725)
      s.solids.push({ x, z, r: 0.49 })
    }
  for (const d of [16.65, 22.45]) {
    const [x, , z] = at(2.5, 0, d)
    s.solids.push({ x, z, r: 0.56 })
  }
}
