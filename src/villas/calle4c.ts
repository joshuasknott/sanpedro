import type { Batch, V } from '../world/batch.ts'
import { at, overhang, roofPitch, walls, type Side, type Tier, type Villa } from './plan.ts'

// Calle 4C, DGC lot 221. IGN PNOA MA, July 2025, CC BY 4.0 scne.es.
// Match the two cadastral plates before taking any of the fitted cuts.
export function isCalle4C(v: Villa) {
  if (v.p[0] !== -1634.25 || v.p[1] !== 1183.15 || v.p.length !== 68 || v.tiers?.length !== 2) return false
  const [ground, upper] = v.tiers
  return ground.rim?.length === 25 && upper.p.length === 64 && upper.p[0] === -1617.15 && upper.p[1] === 1190.7
}

// Cut the two low hips away from the flat centre, retaining the exact
// exposed edges of each storey. These are roof plates only. The wall
// returns and upper windows still follow the original DGC outlines.
export function calle4cRoofs([ground, upper]: Tier[]): Tier[] {
  const p = ground.p,
    rim = ground.rim!
  const low = (outline: number[], exposed: Side[], tiled: boolean) => ({
    ...ground,
    p: outline,
    sides: walls(outline, 4),
    rim: exposed,
    tiled,
  })
  // Bridge the entrance with one continuous east eave. The surveyed
  // return at corners 16–19 sits just inside the overhang.
  const high = [...upper.p.slice(0, 32), ...upper.p.slice(40)]
  return [
    low([...p.slice(0, 12), ...p.slice(56)], [...rim.slice(0, 4), ...rim.slice(18)], true),
    low(p.slice(20, 44), rim.slice(8, 17), true),
    low([...p.slice(10, 22), ...p.slice(42, 58)], [...rim.slice(4, 8), rim[17]], false),
    { ...upper, p: high, sides: walls(high, 4) },
  ]
}

function collectors(v: Villa, solid: Batch, upper: Tier) {
  // A 6.3 x 1.55 m bank centred near (-1614, 1205.6). Use the wall
  // tangent and horizontal run so all four corners sit on the same hip.
  const edge = upper.sides[8],
    pitch = roofPitch(v)
  const left = 2.23,
    right = left + 6 * 1.05,
    toe = 0.31,
    head = 1.86
  const point = (u: number, run: number, height = 0.105) => at(edge, u, v.top + pitch * run + height, -run)
  const rim = [
    [left, toe],
    [right, toe],
    [right, head],
    [left, head],
  ]
  for (const [i, [a, b]] of rim.entries()) {
    const [c, d] = rim[(i + 1) % 4]
    solid.quad(point(a, b, -0.01), point(c, d, -0.01), point(c, d), point(a, b), 0x575b5b)
  }
  // Lay the alloy dividers and glass edge to edge to avoid coplanar faces.
  const strip = (a: number, b: number, low: number, high: number, color = 0xb4b9b5) =>
    solid.quad(point(a, low), point(b, low), point(b, high), point(a, high), color)
  const a = toe + 0.042,
    b = head - 0.042
  strip(left, right, toe, a)
  strip(left, right, b, head)
  const glass = (right - left - 7 * 0.048) / 6
  for (let i = 0; i < 6; i++) {
    const x = left + i * (glass + 0.048)
    strip(x, x + 0.048, a, b)
    strip(x + 0.048, x + 0.048 + glass, a, b, i % 3 === 1 ? 0x394d59 : 0x324450)
  }
  strip(right - 0.048, right, a, b)
}

export function calle4cDetails(v: Villa, solid: Batch) {
  const upper = v.tiers![1]
  const soffit = (i: number): V => {
    const { x, z } = upper.sides[i]
    return [x, v.top - 0.17 - overhang(v) * roofPitch(v), z]
  }
  solid.quad(soffit(15), soffit(17), soffit(18), soffit(20), v.stone)
  collectors(v, solid, upper)

  // Small pale terminal over the north return and two caps either side
  // of the eastern flue shadow. Cap heights and louvres are inferred.
  function vent(x: number, z: number, w: number, h: number, ux: number) {
    const uz = -Math.sqrt(1 - ux * ux)
    solid.box(x, v.top + h / 2, z, w, h, 0.5, v.lime, ux, uz)
    solid.box(x, v.top + h + 0.075, z, w - 0.12, 0.15, 0.37, 0x4c4139, ux, uz)
    solid.box(x, v.top + h + 0.205, z, w + 0.09, 0.11, 0.59, 0xfaf5e9, ux, uz, true)
  }
  vent(-1617.31, 1182.78, 0.55, 0.86, 0.93)
  vent(-1610.09, 1193.78, 0.56, 1.39, 0.72)
  vent(-1609.65, 1194.86, 1.49, 1.62, 0.72)
}
