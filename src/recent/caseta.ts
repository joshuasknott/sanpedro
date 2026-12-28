import type { Model } from '../arcada/model.ts'
import { tileFaces } from '../villas/material.ts'
import { face, moulding } from '../villas/neighbours.ts'
import { at, walls } from '../villas/plan.ts'
import type { Streets } from '../world/town.ts'
import plan from './triangulo.json' with { type: 'json' }

// Own cadastral footprint, independent of the new villa behind it.
// The sandy render, steel leaves, cabinets and rolled eaves follow the
// DGC street photograph of the small building inside the Calle 4 bend.
export function caseta({ shell, fine }: Model, streets: Streets) {
  const sides = walls(plan.kiosk, 4)
  const front = sides[2],
    u = front.w * 0.53
  const [x, , z] = at(front, u, 0, 0.14)
  const h = streets.surface(x, z) + 0.06
  const base = Math.min(...sides.map((s) => streets.surface(s.x, s.z))) - 0.22
  const eave = h + 3.13,
    ridge = eave + 0.59
  const clay = tileFaces(shell)
  const inset = sides[1].w / 2
  const lo = at(front, inset, ridge, -inset),
    hi = at(front, front.w - inset, ridge, -inset)
  const lip = 0.17
  const corners = sides.map((s) => at(s, -lip, eave, lip))

  for (const [i, s] of sides.entries()) {
    const mid = s.w / 2
    face(shell, s, mid, base, 0, s.w, eave - base, 0xe4c5a7, 0.58, 0.94)
    face(shell, s, mid, base, 0.008, s.w, h + 0.15 - base, 0xb9a18c, 0.52, 0.8)
    moulding(shell, s, mid, eave - 0.115, 0.024, s.w + 0.09, 0.09, 0.066, 0xd3b197)
    moulding(shell, s, mid, eave - 0.045, 0.061, s.w + 0.27, 0.092, 0.177, 0x8b5640)
    const a = clay.vertex(corners[i], 0xffe1c1, 0, 0, 0.96)
    const b = clay.vertex(corners[(i + 1) % 4], 0xffe1c1, (s.w + 2 * lip) * 0.58, 0, 0.96)
    const c = clay.vertex(
      i === 0 || i === 1 ? lo : hi,
      0xffe9c6,
      ((i % 2 ? inset : s.w - inset) + lip) * 0.58,
      1.05,
    )
    clay.triangle(a, b, c)
    if (i % 2 === 0) {
      const d = clay.vertex(i === 0 ? hi : lo, 0xffe9c6, (inset + lip) * 0.58, 1.05)
      clay.triangle(c, d, a)
    }

    // Four facets across the rolled noses. Dark gaps expose the mortar.
    if (i === 0) continue
    const n = Math.round((s.w + lip * 2) / 0.214),
      pitch = (s.w + lip * 2) / n
    for (let j = 0; j < n; j++) {
      const centre = (j + 0.5) * pitch - lip
      const color = [0xb56943, 0xc37a51, 0xd0855a, 0xbb6e48, 0xca835d][(j * 7 + i) % 5]
      const start = fine.vertex(at(s, centre, eave - 0.034, lip + 0.009), 0x512f21)
      for (let k = 0; k <= 4; k++) {
        const a = (k * Math.PI) / 4
        const t = centre - Math.cos(a) * 0.084,
          y = eave - 0.036 + Math.sin(a) * 0.081
        const outer = fine.vertex(at(s, t, y, lip + 0.012), color, 0, 0, 0.93)
        const inner = fine.vertex(at(s, t, y + 0.073, lip - 0.242), color)
        if (k) {
          fine.triangle(outer - 2, outer, inner)
          fine.triangle(inner, inner - 2, outer - 2)
          fine.triangle(start, outer, outer - 2)
        }
      }
    }
  }
  moulding(shell, front, front.w / 2, ridge, -inset, front.w - 2 * inset + 0.14, 0.093, 0.17, 0xb96f4b)

  moulding(shell, front, u, h - 0.042, 0.1, 1.26, 0.112, 0.35, 0xa89884)
  moulding(shell, front, u, h + 1.05, 0.028, 1.15, 2.14, 0.082, 0x41474b)
  for (const sign of [-1, 1]) {
    const leaf = u + 0.263 * sign
    face(shell, front, leaf, h + 0.027, 0.075, 0.515, 2.028, 0x697682, 0.68, 1)
    for (const level of [0.16, 1.73]) {
      face(fine, front, leaf, h + level, 0.081, 0.385, 0.217, 0x343e46)
      for (let k = 0; k < 6; k++)
        moulding(fine, front, leaf, h + level + 0.027 + 0.035 * k, 0.091, 0.38, 0.019, 0.026, 0x647078)
    }
    for (const level of [0.24, 1.86])
      moulding(fine, front, u + 0.53 * sign, h + level, 0.089, 0.034, 0.104, 0.035, 0x58626a)
  }
  moulding(fine, front, u - 0.052, h + 0.965, 0.104, 0.026, 0.125, 0.056, 0x393634)
  for (const [offset, level, w, height, colour] of [
    [-0.85, 1.28, 0.47, 0.86, 0x717c80],
    [-1.32, 1.105, 0.39, 0.57, 0xb3b0a0],
  ]) {
    moulding(shell, front, u + offset, h + level, 0.096, w, height, 0.206, colour)
    moulding(fine, front, u + offset, h + level + height / 2, 0.108, w + 0.044, 0.037, 0.234, 0x60615d)
    face(fine, front, u + offset, h + level + 0.04, 0.203, w * 0.66, 0.113, 0x454a48)
    moulding(
      fine,
      front,
      u + offset,
      h + (level - height / 2) * 0.5,
      0.088,
      0.053,
      level - height / 2 + 0.15,
      0.072,
      0x716866,
    )
  }
  face(fine, front, u - 0.25, h + 1.29, 0.081, 0.198, 0.31, 0xd2cfc0)
  const warning = (d: number, r: number, ink: number) => {
    const point = (dx: number, dy: number) => fine.vertex(at(front, u - 0.25 + dx * r, h + 1.47 + dy * r, d), ink)
    fine.triangle(point(-1, -0.66), point(1, -0.66), point(0, 1))
  }
  warning(0.085, 0.096, 0x262822)
  warning(0.089, 0.074, 0xffc20d)
  face(fine, front, u - 0.25, h + 1.332, 0.085, 0.14, 0.029, 0x515359)
  face(fine, front, u - 0.32, h + 2.21, 0.012, 0.32, 0.145, 0x68716b)
  face(fine, front, u - 0.32, h + 2.239, 0.016, 0.216, 0.071, 0xb7b7a0)
}
