import type { Batch, V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'

type Point = (u: number, y: number, d: number) => V

// Small glazed rosette in place of an address. The same pattern is picked
// out at a larger scale on the espadaña.
export function azulejo(batch: Batch, at: Point, size: number) {
  const cobalt = 0x294e73
  function square(r: number, d: number, color: number) {
    batch.quad(at(-r, -r, d), at(r, -r, d), at(r, r, d), at(-r, r, d), color)
  }
  for (const a of [-size, size]) {
    batch.quad(at(a, -size, -0.016), at(a, size, -0.016), at(a, size, 0), at(a, -size, 0), cobalt)
    batch.quad(at(-size, a, -0.016), at(size, a, -0.016), at(size, a, 0), at(-size, a, 0), cobalt)
  }
  square(size, 0, cobalt)
  square(size * 0.87, 0.004, 0xfff6db)
  const tip = (i: number, radius: number) =>
    at(size * radius * Math.cos((i * Math.PI) / 8), size * radius * Math.sin((i * Math.PI) / 8), 0.008)
  for (let i = 0; i < 16; i += 2) {
    batch.quad(tip(i - 1, 0.37), tip(i, 0.77), tip(i + 1, 0.37), tip(i, 0), i % 4 ? 0x347e77 : cobalt)
  }
  square(size * 0.19, 0.012, 0xe2ad4e)
}

// Selected wall endpoints from town.json in the same order as the townhouse
// bays in villas/facades. All depths are measured outwards from the limewash.
export function entries(
  streets: Streets,
  wall: Batch,
  lane: Batch,
  leaves: Batch,
  solids: { x: number; z: number; r: number }[],
) {
  function frontage(x: number, z: number, endX: number, endZ: number, bays: number, bay: number) {
    const length = Math.hypot(endX - x, endZ - z),
      span = length / bays
    const ux = (endX - x) / length,
      uz = (endZ - z) / length
    const center = span * (bay + 0.5)
    const at: Point = (u, y, d) => [x + (center + u) * ux - d * uz, y, z + (center + u) * uz + d * ux]
    const ground = (u: number, d: number) => {
      const [a, , b] = at(u, 0, d)
      return streets.surface(a, b)
    }
    const half = span * 0.235 + 0.145

    // A lime render dado and narrow tile cap. Break at the stone jambs and
    // follow the fall of the plot instead of stepping through the threshold.
    function dado(a: number, b: number, color: number) {
      const n = Math.ceil((b - a) / 2)
      for (let i = 0; i < n; i++) {
        const l = a + ((b - a) * i) / n,
          r = a + ((b - a) * (i + 1)) / n
        const p = ground(l, 0.015),
          q = ground(r, 0.015)
        wall.quad(
          at(l, p - 0.035, 0.015),
          at(r, q - 0.035, 0.015),
          at(r, q + 0.28, 0.015),
          at(l, p + 0.28, 0.015),
          color,
          1,
          1,
          0,
          0,
          0.55,
          1,
        )
        wall.quad(
          at(l, p + 0.28, 0.015),
          at(r, q + 0.28, 0.015),
          at(r, q + 0.32, 0.015),
          at(l, p + 0.32, 0.015),
          0xb49272,
        )
        wall.quad(
          at(l, p + 0.32, 0.015),
          at(r, q + 0.32, 0.015),
          at(r, q + 0.32, 0.001),
          at(l, p + 0.32, 0.001),
          color,
        )
      }
    }

    // The public pavement runs obliquely across these plots. Cut the last
    // course to its surveyed back edge. Enclosed patios get only a landing.
    function entry(depth: number, skew: number, clay: boolean, side: number) {
      const tint = clay ? 0xdbac90 : 0xdfc9b0
      dado(0.01 - center, -half, tint)
      dado(half, length - center - 0.01, tint)
      const height = ground(0, 0.16)
      azulejo(wall, (u, y, d) => at(side * (half + 0.285) + u, height + 1.53 + y, 0.017 + d), 0.139)
      if (depth) paving(-half, half, 0.055, depth, skew, clay)
    }
    function paving(start: number, end: number, from: number, depth: number, skew: number, clay: boolean) {
      const rows = Math.ceil((depth - from) / 0.41)
      const edge = [start, start + 0.13, (start + end) / 2, end - 0.13, end]
      const tile = (u: number, row: number) => {
        const d = from + ((depth + u * skew - from) * row) / rows
        return at(u, ground(u, d) + 0.014, d)
      }
      const step = ((depth - from) / rows) * 0.85
      for (let i = 0; i < rows; i++) {
        for (let k = 1; k < edge.length; k++) {
          const l = edge[k - 1],
            r = edge[k]
          const border = k === 1 || k === 4
          const color = border ? 0xc07e5c : clay ? 0xffbc92 : 0xffe7c9
          const tone = (i + k) % 3 === 0 ? 1.83 : 1.67
          lane.quad(
            tile(l, i),
            tile(l, i + 1),
            tile(r, i + 1),
            tile(r, i),
            color,
            step,
            (r - l) * 0.85,
            from * 0.85 + step * i,
            l * 0.85,
            tone,
            tone,
          )
        }
      }
    }

    // Two angled sprays give the foliage depth even when passing along
    // the wall. Only use the lower two cells of the shared nature atlas.
    function spray(u: number, y: number, d: number, w: number, h: number, flower: boolean) {
      for (const sign of [-1, 1]) {
        const a = sign * Math.min(0.16, w * 0.22)
        leaves.quad(
          at(u - w / 2, y, d - a),
          at(u + w / 2, y, d + a),
          at(u + w / 2, y + h, d + a + 0.045),
          at(u - w / 2, y + h, d - a + 0.045),
          0xffffff,
          0.49 * sign,
          0.49,
          (flower ? 0.5 : 0) + (sign > 0 ? 0.005 : 0.495),
          0.005,
          0.57,
          1,
        )
      }
    }
    function pot(u: number, flower: boolean, raised = false) {
      const d = 0.285,
        y = ground(u, d) + (raised ? 0.079 : 0),
        [a, , b] = at(u, y, d)
      if (raised) solids.push({ x: a, z: b, r: 0.208 })
      wall.cylinder(a, y - 0.03, b, 0.145, 0.226, 0.4, 10, 0xad5d3e, false)
      wall.cylinder(a, y + 0.35, b, 0.245, 0.245, 0.072, 10, 0xd38b60)
      wall.cylinder(a, y + 0.422, b, 0.207, 0.207, 0.006, 10, 0x543523)
      spray(u, y + 0.34, d, 0.67, flower ? 0.61 : 0.79, flower)
    }
    // Tapered clipped crown beneath the leaf cards keeps its volume at
    // grazing angles, especially through the gate from across Calle 8.
    function shrub(u: number, r: number, h: number, flower: boolean) {
      const d = r + 0.09,
        y = ground(u, d) + 0.075,
        [x, , z] = at(u, y, d)
      solids.push({ x, z, r: r * 0.87 })
      wall.cylinder(x, y - 0.045, z, r * 0.81, r * 0.89, 0.19, 8, 0xba7954)
      wall.cylinder(x, y + 0.14, z, r * 0.54, r, h * 0.3, 8, 0x344825, false)
      wall.cylinder(x, y + 0.14 + h * 0.3, z, r, r * 0.91, h * 0.48, 8, 0x47612f, false)
      wall.cylinder(x, y + 0.14 + h * 0.78, z, r * 0.91, r * 0.48, h * 0.22, 8, 0x617b3b)
      spray(u, y + 0.09, d + r * 0.78, 2.22 * r, h * 1.13, flower)
      for (const side of [-1, 1]) {
        const a = u + side * r * 0.86
        leaves.quad(
          at(a, y + 0.13, d - r * 0.83),
          at(a, y + 0.13, d + r * 0.83),
          at(a - side * 0.07, y + h + 0.23, d + r * 0.83),
          at(a - side * 0.11, y + h + 0.23, d - r * 0.83),
          0xffffff,
          0.49,
          0.49,
          0.005,
          0.005,
          0.47,
          1,
        )
      }
    }
    function vine(u: number, lean: number) {
      const y = ground(u, 0.19)
      spray(u, y - 0.135, 0.205, 0.81, 1.24, false)
      spray(u + lean * 0.12, y + 0.68, 0.226, 0.72, 1.28, true)
      spray(u, y + 1.5, 0.219, 0.78, 1.28, false)
      spray(u + lean * 0.28, y + 2.3, 0.206, 1.38, 0.94, true)
      spray(u + lean * 0.93, y + 2.69, 0.237, 1.1, 0.59, true)
    }
    return { entry, paving, pot, shrub, vine, dado, center }
  }

  // Calle 9 and its turn onto Calle 10. Leave the sign and lamp on the
  // outside of the bend clear. The northernmost door faces a wall return.
  const north = frontage(-1402.93, 1625.02, -1405.75, 1629.3, 1, 0)
  north.entry(1.06, 0, false, 1)
  north.paving(0.06, 1.3, 1.06, 2.613, -0.44, false)
  north.pot(1.78, true)
  const villa = frontage(-1401.79, 1664.4, -1402.15, 1672.49, 2, 0)
  villa.entry(2.671, 0.05, true, -1)
  villa.pot(-1.51, false)
  villa.vine(2.04, 1)
  const bend = frontage(-1396.36, 1686.51, -1384.35, 1692.94, 3, 1)
  bend.entry(2.272, -0.081, false, 1)
  bend.pot(1.64, true)
  bend.pot(-1.72, false)
  bend.vine(-6.42, 1)
  const flank = frontage(-1399.83, 1682.82, -1396.36, 1686.51, 1, 0)
  flank.dado(-flank.center, flank.center, 0xdfc9b0)
  flank.pot(-1.87, true)
  const west = frontage(-1396.5, 1676.58, -1399.83, 1682.82, 1, 0)
  west.dado(-west.center, west.center, 0xdfc9b0)
  west.vine(0.08, -1)
  const south = frontage(-1343.68, 1713.31, -1338.43, 1718.94, 2, 0)
  south.entry(2.328, -0.14, true, 1)
  south.pot(1.49, false)

  // Calle 8. Plant behind the splayed returns, keeping both pedestrian
  // arches and the entire width of the private lane open.
  const east = frontage(-1336.52, 1582.22, -1344.93, 1587.43, 3, 1)
  east.entry(1.21, 0, false, -1)
  east.vine(1.57, -1)
  const garden = frontage(-1352.32, 1591.67, -1362.19, 1597.98, 3, 1)
  garden.entry(1.38, 0, true, 1)
  garden.vine(-2.04, 1)
  const corner = frontage(-1349.11, 1597.26, -1352.32, 1591.67, 2, 0)
  corner.shrub(0.08, 0.49, 1.78, false)
  corner.vine(1.57, -1)
  corner.pot(-0.89, true, true)
  const right = frontage(-1344.93, 1587.43, -1333.87, 1604.38, 5, 2)
  right.entry(0, 0, false, -1)
  right.vine(-7.02, 1)
  right.shrub(-6.27, 0.53, 1.44, true)
  right.shrub(-3.34, 0.57, 1.05, false)
  right.pot(2.21, true, true)
  right.vine(5.74, -1)
  right.shrub(6.14, 0.45, 1.71, false)
  const left = frontage(-1340.39, 1611.18, -1347.3, 1599.8, 4, 1)
  left.entry(0, 0, true, 1)
  left.pot(-1.36, true, true)
  left.pot(1.48, false, true)
  left.shrub(3.72, 0.52, 1.36, true)
  left.vine(5.14, 1)
  const turn = frontage(-1333.87, 1604.38, -1328.29, 1614.78, 3, 1)
  turn.shrub(-3.04, 0.52, 1.18, false)
  turn.pot(1.25, false, true)
  turn.pot(2.07, true, true)
}
