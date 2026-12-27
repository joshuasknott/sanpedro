import { apronRows, cornerLip, driveLip } from '../estates/apron.ts'
import { fronts } from '../estates/fronts.ts'
import { at, frontage } from '../estates/layout.ts'
import { carriageway } from '../estates/round-drive.ts'
import { Grid } from '../math.ts'
import type { Streets } from '../world/town.ts'
import { bounds, nearPolygon } from '../trees/siting.ts'

// The soil triangles predate the estate overlay. Retain the lawn inside
// the Calle 5 loop and the planting between the two arms of the drive.
export function drivewayMask(streets: Streets) {
  const cells = new Grid<number[]>(12)
  function add(p: number[]) {
    const b = bounds(p)
    // Tuft and litter footprints extend by up to 0.63 m around the stem.
    cells.add(b.west, b.north, p, 0.64, b.east, b.south)
  }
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
    for (const p of cells.at(x, z)) if (nearPolygon(x, z, p, r)) return true
    return false
  }
}
