import type { Solid } from '../heritage/site.ts'
import { finish, type Work } from '../estates/finishes.ts'
import { mix } from '../math.ts'
import type { Streets } from '../world/town.ts'
import type { V } from '../world/batch.ts'
import { padel } from './sites.ts'

// Catastro's long edge follows Calle 5. Interpolate all four corners to
// keep both the net and the white service lines on the same slight grade.
export function padelCourt(streets: Streets, body: Work, trim: Work, solids: Solid[]) {
  const green = 0x31554b,
    chalk = 0xf4f1df
  const point = (u: number, v: number, h = 0): V => {
    const coord = (i: number) =>
      mix(mix(padel[i], padel[i + 2], u / 20), mix(padel[i + 6], padel[i + 4], u / 20), v / 10)
    const x = coord(0),
      z = coord(1)
    return [x, streets.surface(x, z) + 0.065 + h, z]
  }
  const ux = (padel[2] - padel[0]) / 20.7,
    uz = (padel[3] - padel[1]) / 20.7
  function post(u: number, v: number, h: number, w = 0.075) {
    const [x, y, z] = point(u, v)
    body.box(x, y + h / 2, z, w, h, w, green, ux, uz)
  }
  function fence(u: number, v: number, a: number, b: number, wall: number, h: number) {
    const length = Math.hypot(u - a, v - b)
    const p = (y: number) => point(u, v, y),
      q = (y: number) => point(a, b, y)
    if (wall) {
      body.face(p(-0.15), q(-0.15), q(wall), p(wall), 0x7f9572, finish.lime, length / 4, 0, 0.64)
    }
    body.face(p(wall), q(wall), q(h), p(h), green, finish.mesh, length / 3)
    body.quad(p(h), q(h), q(h + 0.055), p(h + 0.055), green)
    if (v !== b || (u !== 0 && u !== 20)) post(u, v, h + 0.065)
    const n = Math.ceil(length / 0.36)
    for (let i = 0; i <= n; i++) {
      const [x, , z] = point(mix(u, a, i / n), mix(v, b, i / n))
      solids.push({ x, z, r: 0.22 })
    }
  }
  for (let u = 0; u < 20; u += 2) {
    for (let v = 0; v < 10; v += 2) {
      const tone = (u + v) % 6 === 0 ? 0x96a979 : 0x93a578
      body.face(point(u, v), point(u, v + 2), point(u + 2, v + 2), point(u + 2, v), tone, finish.lime, 0.6)
    }
  }
  for (const end of [0, 20]) {
    for (let i = 0; i < 10; i += 2) fence(end, i, end, i + 2, 3, 4)
    post(end, 10, 4.065)
    const line = end === 0 ? 3.05 : 16.95
    for (let v = 0; v < 10; v += 2) {
      trim.quad(
        point(line, v, 0.015),
        point(line, v + 2, 0.015),
        point(line + 0.05, v + 2, 0.015),
        point(line + 0.05, v, 0.015),
        chalk,
      )
    }
  }
  for (const v of [0, 10]) {
    // Mesh above the stepped returns. Leave the side doors by the net.
    for (const end of [0, 20]) {
      const u = (d: number) => (end === 0 ? d : 20 - d)
      for (let i = 0; i < 8; i += 2) fence(u(i), v, u(i + 2), v, i === 0 ? 3 : i === 2 ? 2 : 0, i < 2 ? 4 : 3)
      fence(u(8), v, u(8.85), v, 0, 3)
      post(u(8.85), v, 3.06)
    }
    trim.quad(point(8.85, v, 3), point(11.15, v, 3), point(11.15, v, 3.055), point(8.85, v, 3.055), green)
    post(10, v, 1.03, 0.1)
  }
  for (let u = 2.9; u < 17; u += 2.03) {
    trim.quad(
      point(u, 4.975, 0.016),
      point(u, 5.025, 0.016),
      point(u + 2.03, 5.025, 0.016),
      point(u + 2.03, 4.975, 0.016),
      chalk,
    )
  }
  const tape = (v: number, y: number) => point(10, v, 0.88 + 0.04 * ((v - 5) / 5) ** 2 + y)
  for (let v = 0; v < 10; v++) {
    body.face(point(10, v), point(10, v + 1), tape(v + 1, -0.05), tape(v, -0.05), 0x26383b, finish.mesh, 0.6)
    body.quad(tape(v, -0.05), tape(v + 1, -0.05), tape(v + 1, 0), tape(v, 0), chalk)
  }
  for (let i = 0; i <= 30; i++) {
    const [x, , z] = point(10, i / 3)
    solids.push({ x, z, r: 0.2 })
  }
}
