import { finish, type Work } from '../estates/finishes.ts'
import type { Solid } from '../heritage/site.ts'
import { mix } from '../math.ts'
import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { hut } from './sites.ts'

// Catastro records one storey. PNOA shows a pale clay roof. The pitch,
// vents and service doors facing the paved court are inferred.
export function poolHouse(streets: Streets, body: Work, trim: Work, solids: Solid[]) {
  const y = streets.surface(-1302.88, 894.03)
  // U runs along the ridge, V from the pool to the turning head. Use
  // all four corners as the building narrows at the north end.
  function at(u: number, v: number, h: number): V {
    const axis = (i: number) => mix(mix(hut[i], hut[i + 6], u), mix(hut[i + 2], hut[i + 4], u), v)
    return [axis(0), y + h, axis(1)]
  }
  const wall = 0xfff4df,
    base = 0xd0af8f,
    timber = 0x6e4432
  for (const side of [0, 1]) {
    const edge = (u: number, h: number) => at(u, side, h)
    const end = (v: number, h: number) => at(side, v, h)
    for (const p of [edge, end]) {
      const length = p === edge ? 3.84 : 2.35
      body.course(p(0, -0.2), p(1, -0.2), p(1, 0.32), p(0, 0.32), base, finish.stone, length / 3, 0, 12, 31, 0.55)
      body.face(p(0, 0.32), p(1, 0.32), p(1, 2.42), p(0, 2.42), wall, finish.lime, length / 3, 0, 0.84)
    }
    const gable = [end(0, 2.42), end(1, 2.42), end(0.5, 2.78)]
    const vertex = (p: V) => body.vertex(p, wall, 0, 0.015)
    body.triangle(vertex(gable[0]), vertex(gable[1]), vertex(gable[2]))
    const eave = side === 0 ? -0.065 : 1.065
    const roof = (u: number, v: number, h = 0) => at(u, v, 2.8 - 0.76 * Math.abs(v - 0.5) + h)
    for (let j = 0; j < 4; j++) {
      const a = mix(eave, 0.5, j / 4),
        b = mix(eave, 0.5, (j + 1) / 4)
      body.tile(roof(-0.04, a), roof(1.04, a), roof(1.04, b), roof(-0.04, b), 1.85)
    }
    body.quad(roof(-0.04, eave, -0.1), roof(1.04, eave, -0.1), roof(1.04, eave), roof(-0.04, eave), timber)
    body.quad(
      roof(-0.04, eave, -0.1),
      roof(1.04, eave, -0.1),
      roof(1.04, 0.5, -0.1),
      roof(-0.04, 0.5, -0.1),
      0x99694a,
    )
    for (const u of [-0.04, 1.04]) {
      body.quad(roof(u, eave, -0.1), roof(u, 0.5, -0.1), roof(u, 0.5), roof(u, eave), 0xc08865)
    }
    const vent = (v: number, h: number) => at(side ? 1.006 : -0.006, v, h)
    trim.face(vent(0.31, 1.82), vent(0.69, 1.82), vent(0.69, 2.17), vent(0.31, 2.17), 0x59675f, finish.louvre, 0.27)
  }

  const dx = hut[4] - hut[2],
    dz = hut[5] - hut[3],
    len = Math.hypot(dx, dz)
  const beam = (u: number, h: number, w: number, height: number, d: number, tint: number) => {
    const [x, y, z] = at(u, 1, h)
    trim.box(x, y, z, w, height, d, tint, dx / len, dz / len, true)
  }
  const door = (u: number, h: number) => at(u, 1.008, h)
  body.face(door(0.3, 0.04), door(0.7, 0.04), door(0.7, 2.1), door(0.3, 2.1), 0x537365, finish.louvre, 0.6)
  for (const u of [0.3, 0.5, 0.7]) beam(u, 1.06, 0.075, 2.12, 0.12, 0x30473e)
  beam(0.5, 2.14, 1.74, 0.11, 0.19, base)
  beam(0.5, 0.035, 1.68, 0.15, 0.34, base)
  beam(0.47, 1.03, 0.145, 0.035, 0.18, 0xc3ad74)

  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 3; j++) {
      const [x, , z] = at((i + 0.5) / 5, (j + 0.5) / 3, 0)
      solids.push({ x, z, r: 0.48 })
    }
  }
}
