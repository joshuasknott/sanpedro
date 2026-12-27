import { type Batch, type Vertex } from './geometry.ts'
import { arch, bronze, gold, iron, lime, limestone, ochre, rim, roundel } from './openings.ts'
import { roof } from './roof.ts'

const axis = -1.8

function clock(m: Batch) {
  const y = 15.63,
    z = 0.154
  rim(m, limestone, 0, y, z, 0.58, 0.075, 0.115, true)
  rim(m, iron, 0, y, z + 0.032, 0.517, 0.078, 0.087, true)
  roundel(m, 0xf9f7e9, 0, y, z + 0.01, 0.524, true)
  for (let i = 0; i < 60; i++) {
    const a = (i * Math.PI) / 30,
      c = Math.cos(a),
      s = Math.sin(a)
    const tick = (r: number, d: number): Vertex => [s * r + c * d, y + c * r - s * d, z + 0.016]
    const w = i % 5 ? 0.007 : 0.025,
      inside = i % 5 ? 0.462 : 0.365
    m.quad(iron, tick(inside, -w), tick(inside, w), tick(0.49, w), tick(0.49, -w))
  }
  for (const [a, r, w] of [
    [-0.95, 0.29, 0.044],
    [0.84, 0.41, 0.033],
  ]) {
    const c = Math.cos(a),
      s = Math.sin(a)
    const at = (l: number, d: number): Vertex => [s * l + c * d, y + c * l - s * d, z + 0.029]
    m.quad(iron, at(-0.105, 0), at(0.14, w), at(r, 0), at(0.14, -w))
  }
  roundel(m, bronze, 0, y, z + 0.038, 0.062, true)
}

function bell(m: Batch, y: number, z: number, size: number) {
  const at = (h: number): Vertex => [0, y + h * size, z]
  const sections = [
    [0, 0.52, 0x554c3f],
    [0.05, 0.53, 0xbd9657],
    [0.15, 0.405, 0x796851],
    [0.38, 0.334, 0x635940],
    [0.68, 0.29, 0x76664a],
    [0.736, 0.3, 0x987947],
    [0.81, 0.268, 0x6c5d42],
    [0.87, 0.16, 0x68583c],
  ]
  for (let i = 1; i < sections.length; i++) {
    const [h, r, color] = sections[i],
      prev = sections[i - 1]
    m.tube(color, at(prev[0]), at(h), prev[1] * size, 16, r * size)
  }
  m.tube(0x3a3529, at(0.018), at(0.065), 0.49 * size, 16, 0.46 * size, true)
  m.tube(iron, at(-0.21), at(0.05), 0.035 * size, 6)
  m.tube(0x8e7448, at(-0.27), at(-0.15), 0.063 * size, 8, 0.088 * size, true)
  m.box(bronze, 0, y + 0.96 * size, z, 1.1 * size, 0.245 * size, 0.26 * size)
  m.tube(iron, [-0.88, y + 0.96 * size, z], [0.88, y + 0.96 * size, z], 0.055, 6)
  for (const s of [-1, 1]) m.box(iron, s * 0.218 * size, y + 0.92 * size, z, 0.05, 0.36 * size, 0.31 * size)
}

export function tower(m: Batch) {
  const belt = (tone: number, w: number, y: number, h: number) => m.box(tone, 0, y, axis, w, h, w)
  belt(lime, 3.8, 15.35, 3.05)
  clock(m)
  belt(ochre, 3.94, 16.76, 0.14)
  belt(gold, 4.08, 16.88, 0.12)
  belt(limestone, 3.98, 16.98, 0.11)
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) {
      m.box(ochre, s * 1.735, 15.37, axis + k * 1.735, 0.41, 2.72, 0.41)
      m.box(lime, s * 1.335, 18.89, axis + k * 1.335, 1.13, 3.77, 1.13)
    }
  }
  for (let i = 0; i < 4; i++) {
    const yaw = (i * Math.PI) / 2
    m.elevation(Math.sin(yaw) * 1.9, axis + Math.cos(yaw) * 1.9, yaw, () => {
      arch(m, 0, 18.99, 0.77, 20.78, 1.13)
      rim(m, 0xe4d4b6, 0, 18.99, 0.05, 0.77, 0.075, 0.06)
      for (const side of [-1, 1]) {
        m.box(ochre, 1.757 * side, 18.94, 0.046, 0.31, 3.8, 0.112)
        m.box(gold, 1.205 * side, 18.99, 0.042, 0.86, 0.098, 0.105)
        m.box(iron, 0.718 * side, 18.32, -0.565, 0.085, 2.58, 0.16)
      }
      m.box(ochre, 0, 19.999, 0.058, 0.196, 0.54, 0.112)
      m.box(ochre, 0, 20.29, 0.048, 3.42, 0.107, 0.12)
    })
  }
  // The front and rear arches look straight through onto two bronze bells.
  bell(m, 18.55, axis + 1.27, 1)
  bell(m, 17.59, axis + 1.06, 0.72)
  belt(gold, 3.96, 20.72, 0.122)
  belt(lime, 4.08, 20.84, 0.134)
  belt(limestone, 4.21, 20.95, 0.09)
  roof(m, 4.36, 4.36, axis, 21.14, 0.356)
  m.tube(limestone, [0, 21.9, axis], [0, 22.24, axis], 0.19, 8, 0.11, true)
  m.box(iron, 0, 22.89, axis, 0.057, 1.44, 0.064)
  m.box(iron, 0, 23.13, axis, 0.87, 0.062, 0.066)
  for (const s of [-1, 1]) {
    m.box(iron, 0.38 * s, 23.13, axis, 0.041, 0.2, 0.06)
    m.tube(iron, [0, 22.47, axis], [0.29 * s, 23.13, axis], 0.017, 4)
  }
}
