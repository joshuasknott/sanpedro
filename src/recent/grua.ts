import { Vector3 } from 'three'
import type { Model } from '../arcada/model.ts'
import type { Batch, V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { southSlabY } from './sur.ts'

// Obra derivada de IGN PNOA MA, July 2025, CC BY 4.0 scne.es.
// The mast, its eastward shadow and the southwest jib are visible on
// the bare slab. Height, rigging, finish and trolley station are inferred.
const x = -904.9,
  z = 1132.1
const azimuth = Math.atan2(29.6, -17.5)
const ux = Math.cos(azimuth),
  uz = Math.sin(azimuth)
const ivory = 0xe5e2d4,
  galvanised = 0xa5aaa5,
  slate = 0x434e53,
  orange = 0xc96a2e

// Three faces read as a pipe at street scale. Ends bury in the chords.
// Reuse a frame during the one-time build, including for vertical stays.
function steel() {
  const along = new Vector3(),
    n = new Vector3(),
    v = new Vector3()
  return (b: Batch, a: V, c: V, r: number, tint: number) => {
    along.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize()
    if (Math.abs(along.y) > 0.999) n.set(1, 0, 0)
    else n.set(0, 1, 0)
    n.cross(along).normalize()
    v.crossVectors(along, n)
    const at = (p: V, i: number): V => {
      const s = (i === 0 ? 1 : -0.5) * r
      const t = (i === 0 ? 0 : i === 1 ? 0.866 : -0.866) * r
      return [p[0] + n.x * s + v.x * t, p[1] + n.y * s + v.y * t, p[2] + n.z * s + v.z * t]
    }
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3
      b.quad(at(a, i), at(a, j), at(c, j), at(c, i), tint)
    }
  }
}

export function grua({ shell, fine }: Model, streets: Streets) {
  const base = southSlabY(streets)
  const at = (u: number, h: number, d: number): V => [x + ux * u - uz * d, base + h, z + uz * u + ux * d]
  const box = (b: Batch, u: number, h: number, d: number, w: number, high: number, depth: number, tint: number) => {
    const [px, py, pz] = at(u, h, d)
    b.box(px, py, pz, w, high, depth, tint, ux, uz, true)
  }
  const pipe = steel()
  const sides = [-1, 1]
  const lift = 1.68,
    foot = 0.37,
    top = foot + 9 * lift
  box(shell, 0, 0.14, 0, 3.25, 0.29, 3.25, 0xaaa599)
  // Four anchored posts, alternating lacings and bolt collars joining
  // the three transportable sections. Interior ladder stops at the deck.
  for (const s of sides) {
    box(shell, 0, 0.33, s * 0.68, 2.92, 0.105, 0.29, slate)
    for (const e of sides) {
      box(shell, s * 0.68, foot + 4.5 * lift, e * 0.68, 0.13, 9 * lift, 0.13, ivory)
      for (const j of [0, 3, 6, 9])
        box(shell, s * 0.68, foot + lift * j + 0.024, e * 0.68, 0.174, 0.17, 0.174, j === 0 ? slate : galvanised)
    }
    for (let j = 0; j < 9; j++) {
      const y = foot + lift * j,
        u = (j % 2 ? 1 : -1) * 0.676
      const tint = j % 3 === 0 ? galvanised : ivory
      pipe(shell, at(u, y, s * 0.68), at(-u, y + lift, s * 0.68), 0.061, ivory)
      pipe(shell, at(s * 0.68, y, -u), at(s * 0.68, y + lift, u), 0.061, ivory)
      pipe(shell, at(-0.68, y, s * 0.68), at(0.68, y, s * 0.68), 0.039, tint)
      pipe(shell, at(s * 0.68, y, -0.68), at(s * 0.68, y, 0.68), 0.039, tint)
    }
    pipe(fine, at(s * 0.239, foot, 0.4), at(s * 0.239, top, 0.4), 0.028, slate)
  }
  for (let i = 1; i < 49; i++) {
    const h = foot + i * 0.31
    pipe(fine, at(-0.239, h, 0.4), at(0.239, h, 0.4), 0.022, galvanised)
  }
  // Turntable, motor housing, short service deck and glazed cab.
  box(shell, 0, top, 0, 1.69, 0.18, 1.69, galvanised)
  shell.cylinder(x, base + top + 0.086, z, 0.81, 0.81, 0.27, 12, slate)
  const track = top + 0.65
  box(shell, 0, track - 0.16, 0, 2.71, 0.275, 2.37, ivory)
  box(shell, 0.29, track - 0.19, -1.42, 2.08, 0.15, 1.29, slate)
  box(shell, 0.46, track + 0.196, -1.39, 1.62, 0.62, 1.134, ivory)
  box(shell, 0.46, track + 1.08, -1.39, 1.61, 1.17, 1.114, 0x394e55)
  for (const s of sides) {
    for (const u of [-0.322, 0.816, 1.235])
      box(fine, u, track + 1.08, -1.39 + s * 0.548, 0.059, 1.165, 0.048, ivory)
    box(fine, 1.281, track + 0.812, -1.39 + s * 0.31, 0.046, 0.033, 0.515, slate)
  }
  box(shell, 0.48, track + 1.701, -1.39, 1.81, 0.086, 1.221, ivory)
  // A triangular lattice tapers to the sheave at the far end. The rig
  // rests over the pour, with no suspended load above the pavement.
  const chord = (u: number) => at(u, track + 1.26 - 0.016 * u, 0)
  const rail = (u: number, s: number) => at(u, track, s * 0.52)
  const tip = 34.2
  pipe(shell, chord(0), chord(tip), 0.083, ivory)
  for (const s of sides) {
    pipe(shell, rail(-8.4, s), rail(tip, s), 0.091, ivory)
    for (let j = 0; j < 20; j++) {
      const u = j * 1.71
      pipe(
        shell,
        j % 2 ? chord(u) : rail(u, s),
        j % 2 ? rail(u + 1.71, s) : chord(u + 1.71),
        0.056,
        j >= 18 ? orange : ivory,
      )
      if (s === 1) pipe(shell, rail(u, j % 2 ? 1 : -1), rail(u + 1.71, j % 2 ? -1 : 1), 0.042, galvanised)
    }
    pipe(shell, rail(tip, s), chord(tip), 0.067, orange)
    const peak = at(-0.426, track + 4.81, s * 0.284)
    for (const u of [-1.5, 0.71]) pipe(shell, rail(u, s), peak, 0.109, ivory)
    pipe(shell, peak, rail(-7.82, s), 0.047, slate)
    pipe(shell, peak, chord(s === 1 ? 27.36 : 13.68), 0.048, slate)
  }
  box(shell, -0.426, track + 4.81, 0, 0.42, 0.27, 0.79, orange)
  box(shell, tip, track, 0, 0.31, 0.25, 1.27, orange)
  box(shell, -4.86, track + 0.095, 0, 7.21, 0.185, 1.37, galvanised)
  for (let j = 0; j < 5; j++) {
    const u = -8.12 + j * 0.342
    box(shell, u, track - 0.21, 0, 0.318, 1.53, 1.206, j % 2 ? 0xaca99d : 0xbebbb2)
  }
  box(shell, -4.25, track + 0.49, 0, 2.35, 0.66, 1.03, 0x536774)
  for (const s of sides) {
    for (const h of [0.68, 1.151])
      pipe(fine, at(-8.36, track + h, s * 0.658), at(-0.85, track + h, s * 0.658), 0.026, orange)
    for (let j = 0; j <= 5; j++) {
      const u = -8.36 + j * 1.5
      pipe(fine, at(u, track + 0.18, s * 0.658), at(u, track + 1.156, s * 0.658), 0.028, slate)
    }
  }
  const trolley = 12.13,
    hook = track - 4.61
  box(shell, trolley, track - 0.159, 0, 0.976, 0.27, 1.18, orange)
  for (const s of sides)
    pipe(shell, at(trolley, track - 0.271, s * 0.24), at(trolley, hook, s * 0.071), 0.026, slate)
  box(shell, trolley, hook, 0, 0.312, 0.393, 0.213, 0xc66b29)
  for (let j = 0; j < 6; j++) {
    const point = (i: number) =>
      at(trolley - 0.117 * Math.sin(i * 0.77), hook - 0.305 + 0.135 * Math.cos(i * 0.77), 0)
    pipe(fine, point(j), point(j + 1), 0.035, slate)
  }
}
