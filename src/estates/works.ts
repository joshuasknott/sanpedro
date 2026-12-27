import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { finish, type Work } from './finishes.ts'

// The 2025 PNOA orthophoto shows a cleared parcel on the return to the
// golf course. Keep the two mapped wall ends and infer a screened opening.
const x = -1459.01,
  z = 1931.47
const span = Math.hypot(3.6, 5.28)
const ux = 3.6 / span,
  uz = 5.28 / span
const point = (u: number, depth: number) => ({
  x: x + u * ux - depth * uz,
  z: z + u * uz + depth * ux,
})
export const siteScreen = {
  x,
  z,
  barriers: Array.from({ length: 16 }, (_, i) => ({
    ...point((i - 7.5) * 0.4, 0.12),
    r: 0.23,
  })),
}

export function putScreen(streets: Streets, m: Work) {
  const base = streets.height(x, z) + 0.036
  const at = (u: number, y: number, inset: number): V => {
    const p = point(u, inset)
    return [p.x, base + y, p.z]
  }
  const steel = 0x9b9e95,
    clip = 0x676c68
  for (const side of [-1, 1]) {
    const post = 2.972 * side
    m.box(...at(post, 0.918, 0.12), 0.089, 2.184, 0.088, steel, ux, uz)
    m.box(...at(post, 0.002, 0.156), 0.29, 0.193, 0.416, 0xada69a, ux, uz)
    m.box(...at(post, 2.01, 0.12), 0.1, 0.031, 0.096, clip, ux, uz)
    const mid = 1.483 * side
    const left = mid - 1.465,
      right = mid + 1.465
    for (const u of [left, right]) m.box(...at(u, 1.045, 0.114), 0.035, 1.85, 0.036, steel, ux, uz)
    for (const y of [0.128, 1.964]) m.box(...at(mid, y, 0.114), 2.94, 0.038, 0.04, steel, ux, uz)
    for (const y of [0.33, 1.76]) m.box(...at(post - side * 0.054, y, 0.11), 0.12, 0.086, 0.11, clip, ux, uz)
    m.course(
      at(left, 1.398, 0.111),
      at(right, 1.398, 0.111),
      at(right, 1.96, 0.111),
      at(left, 1.96, 0.111),
      0x859188,
      finish.mesh,
      1.58,
      0.1,
      68,
      54,
    )
    m.box(...at(mid, 1.43, 0.139), 2.92, 0.03, 0.033, steel, ux, uz)
    // Tension at the eyelets lifts the top edge of the faded green fabric.
    // Dips and folds differ between the two leaves, even at low detail.
    const tone = side < 0 ? 0x487a67 : 0x4c7e6f
    function seam(i: number, top: boolean) {
      const wave = Math.sin(i * 2.48 + side)
      const loose = i % 4 === 0 ? 0 : 0.5 + 0.35 * wave
      const y = top ? 1.485 - 0.082 * loose : 0.157 + 0.027 * loose
      return at(left + (i * 2.93) / 24, y, 0.078 - 0.038 * loose + (top ? 0 : 0.014 * wave))
    }
    for (let i = 0; i < 24; i++) {
      m.face(
        seam(i, false),
        seam(i + 1, false),
        seam(i + 1, true),
        seam(i, true),
        tone,
        finish.lime,
        1 / 24,
        i / 24,
        0.61,
        1.08,
      )
    }
    for (let i = 0; i <= 6; i++) {
      const u = left + (i * 2.93) / 6
      m.box(...at(u, 1.45, 0.092), 0.018, 0.093, 0.076, clip, ux, uz)
    }
  }
  m.box(...at(0.015, 1.04, 0.053), 0.325, 0.07, 0.038, steel, ux, uz)
  m.box(...at(-0.056, 0.992, 0.024), 0.061, 0.114, 0.044, 0xb58a45, ux, uz)
}
