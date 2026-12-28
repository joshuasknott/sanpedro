import { apronRows, cornerLip, driveLip } from '../estates/apron.ts'
import { solariumSolids } from '../estates/solarium.ts'
import { fronts } from '../estates/fronts.ts'
import { galleryForecourt, galleryGate } from '../estates/galerias-site.ts'
import { at, frontage } from '../estates/layout.ts'
import { carriageway } from '../estates/round-drive.ts'
import { pistaRing } from '../recent/pista.ts'
import { Grid } from '../math.ts'
import type { Streets } from '../world/town.ts'
import { bounds, nearPolygon } from '../trees/siting.ts'

// The soil triangles predate the estate overlay. Retain the lawn inside
// the Calle 5 loop and the planting between the two arms of the drive.
export function drivewayMask(streets: Streets, terraces: number[][] = []) {
  const cells = new Grid<ReturnType<typeof bounds> & { p: number[] }>(12)
  function add(p: number[]) {
    const b = bounds(p)
    // Include neighbouring cells for the widest tussock. Short cover
    // reaches 0.63 m, tall scrub up to 1.22 * 1.03 * 1.26 * 0.72 + 0.025.
    cells.add(b.west, b.north, { ...b, p }, 1.2, b.east, b.south)
  }
  for (const p of terraces) add(p)
  // Two of the loungers and their feet are on the lawn beside the deck.
  for (const { x, z, r } of solariumSolids) add([x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r])
  if (streets.data.pitches.includes(pistaRing)) add(pistaRing)
  for (let i = 0; i < fronts.length; i++) {
    if (fronts[i][0] < 0) continue
    const plan = frontage(i)
    if (!plan?.gate) continue
    const { gate, style } = plan
    if (style.court === 'arch' && gate.z < 1400) {
      for (const rows of Object.values(carriageway(gate))) {
        for (let j = 1; j < rows.length; j++) {
          const [x, z, a, b] = rows[j - 1],
            [u, v, c, d] = rows[j]
          add([x, z, a, b, c, d, u, v])
        }
      }
      continue
    }
    // The Calle 8 apron ends at the sill. Follow the actual carport
    // paving, including the inside corner around the date palms.
    if (galleryGate(gate.x, gate.z)) add(galleryForecourt)
    const left: number[] = [],
      right: number[] = []
    const cross = (d: number, half: number) => {
      const [x, , z] = at(gate, -half, 0, d),
        [a, , b] = at(gate, half, 0, d)
      left.push(x, z)
      right.push(b, a)
    }
    const corner = style.frontage === 'ochre'
    cross(driveLip(streets, gate, style), gate.span - 0.15)
    apronRows(gate, cross)
    add([...left, ...right.reverse(), ...(corner ? cornerLip.flat() : [])])
  }
  return (x: number, z: number, r: number) => {
    for (const b of cells.at(x, z)) {
      if (x < b.west - r || x > b.east + r || z < b.north - r || z > b.south + r) continue
      if (nearPolygon(x, z, b.p, r)) return true
    }
    return false
  }
}
