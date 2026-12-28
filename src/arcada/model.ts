import { at, type Side } from '../villas/plan.ts'
import { face } from '../villas/neighbours.ts'
import type { Batch } from '../world/batch.ts'

export interface Model {
  shell: Batch
  glass: Batch
  fine: Batch
}

// IGN first-coverage LiDAR, 2.5 m grid. Median over the eight high roofs
// is 9.6 m above local ground, including about half a metre of raised base.
export const storey = 3.06
export const lime = 0xfffdf7,
  coping = 0xe7e3d8,
  dark = 0x323d40

// Use the same furnished rooms and reflection mask as surrounding
// houses. All glass vertices stay in world space for reflections and lamps.
export function windowBay(
  m: Model,
  s: Side,
  u: number,
  y: number,
  d: number,
  w: number,
  h: number,
  id: number,
  door = false,
) {
  const l = u - w / 2,
    r = u + w / 2
  face(m.shell, s, u, y - 0.052, d, w + 0.105, h + 0.104, 0x645f56, 0.76, 0.53)
  m.glass.quad(
    at(s, l, y, d + 0.025),
    at(s, r, y, d + 0.025),
    at(s, r, y + h, d + 0.025),
    at(s, l, y + h, d + 0.025),
    0xffffff,
    1,
    1,
    0,
    16 * (door ? 36 : 32 + (id % 4)),
  )
  if (door) return
  // Front edge and sloped top of the limestone sill.
  const a = l - 0.085,
    b = r + 0.085,
    lip = d + 0.128
  face(m.fine, s, u, y - 0.068, lip, b - a, 0.054, coping)
  m.fine.quad(at(s, a, y - 0.014, lip), at(s, b, y - 0.014, lip), at(s, b, y, d), at(s, a, y, d), coping)
  if (id % 5 === 2) {
    const stop = h * (id % 2 ? 0.37 : 0.58)
    face(m.shell, s, u, y + h - stop, d + 0.062, w, stop, 0xe5e0d3, 0.95, 0.63)
    for (let j = 1; j * 0.102 < stop; j++) face(m.fine, s, u, y + h - j * 0.102, d + 0.071, w, 0.014, 0x9e988b)
  }
}
