import { Grid } from '../math.ts'
import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { alamedaPaving } from './alameda.ts'
import { apronCourses } from './apron.ts'
import { azulejosCourses } from './azulejos.ts'
import { fronts } from './fronts.ts'
import { frontage } from './layout.ts'

type Facet = { a: V; b: V; c: V; inverse: number }
const alameda = new WeakMap<Streets, Grid<Facet>>()
const azulejos = new WeakMap<Streets, Grid<Facet>>()

// Build only the horizontal courses, once per site. The pavement crown
// can make the gate lip several centimetres higher than the base survey.
function paving(streets: Streets, site: WeakMap<Streets, Grid<Facet>>) {
  const cells = new Grid<Facet>(2)
  function triangle(a: V, b: V, c: V) {
    const det = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])
    if (Math.abs(det) < 1e-9) return
    cells.add(
      Math.min(a[0], b[0], c[0]),
      Math.min(a[2], b[2], c[2]),
      { a, b, c, inverse: 1 / det },
      0.0001,
      Math.max(a[0], b[0], c[0]),
      Math.max(a[2], b[2], c[2]),
    )
  }
  function courses(rows: V[][]) {
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1],
        b = rows[i]
      for (let j = 1; j < a.length; j++) {
        // Same diagonal as Work.quad, including the two narrow border strips.
        triangle(a[j - 1], a[j], b[j])
        triangle(a[j - 1], b[j], b[j - 1])
      }
    }
  }
  // Identify the wall runs by their first survey point. The generated
  // gates supply all dimensions, including the recessed jambs on Calle 16.
  function gate(x: number, z: number) {
    const i = fronts.findIndex((r) => r[2] === x && r[3] === z)
    const plan = i >= 0 ? frontage(i) : undefined
    if (plan?.gate) courses(apronCourses(streets, plan.gate, plan.style))
  }
  if (site === alameda) {
    gate(-1042.29, 1491.66)
    alamedaPaving(streets, (face) => {
      for (let i = 2; i < face.length; i++) triangle(face[0], face[i - 1], face[i])
    })
  } else {
    gate(-1386.92, 1017.18)
    gate(-1375.85, 1032.2)
    courses(azulejosCourses(streets))
  }
  site.set(streets, cells)
  return cells
}

export function approachHeight(streets: Streets, x: number, z: number) {
  let site: WeakMap<Streets, Grid<Facet>>
  if (x >= -1045 && x <= -997 && z >= 1494 && z <= 1543) site = alameda
  else if (x >= -1400 && x <= -1375 && z >= 1002 && z <= 1038) site = azulejos
  else return
  const cells = site.get(streets) ?? paving(streets, site)
  for (const { a, b, c, inverse } of cells.at(x, z)) {
    const dx = x - a[0],
      dz = z - a[2]
    const u = (dx * (c[2] - a[2]) - dz * (c[0] - a[0])) * inverse
    const v = (dz * (b[0] - a[0]) - dx * (b[2] - a[2])) * inverse
    // The surveyed ends of the two drives are rounded to micrometres.
    if (u >= -1e-5 && v >= -1e-5 && u + v <= 1.00001) return a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1])
  }
}
