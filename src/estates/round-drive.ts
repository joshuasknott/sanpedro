import { mix } from '../math.ts'
import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { finish, type Work } from './finishes.ts'
import type { Gate, Palette } from './layout.ts'

// Paired edges in local metres. The IGN orthophoto shows the oval lawn,
// two approaches and pale edging. The bend beneath the trees is inferred.
type Section = [number, number, number, number]
const court: Section[] = [
  [-849.5, 1417.42, -849.25, 1411],
  [-846.72, 1417.58, -844.35, 1411.5],
  [-844.8, 1418.65, -841.2, 1413.75],
  [-843.55, 1420.36, -838.95, 1417.3],
  [-843.06, 1422.45, -837.95, 1421.45],
  [-843.17, 1426.05, -838.12, 1426.3],
  [-843.62, 1430.55, -838.56, 1430.7],
  [-844.73, 1442.12, -839.67, 1442.6],
  [-845.47, 1443.21, -840.35, 1445.62],
  [-847.36, 1444.58, -842.65, 1448.18],
  [-849.1, 1444.84, -846.13, 1450.14],
  [-853.18, 1444.48, -853.85, 1449.6],
  [-854.82, 1443.24, -858.32, 1448.16],
  [-856.02, 1442.19, -860.44, 1445.85],
  [-856.18, 1440.78, -861.12, 1442.52],
  [-854.31, 1421.66, -859.22, 1420.95],
  [-853.53, 1419.91, -858.15, 1417.14],
  [-851.78, 1418.2, -855.37, 1413.86],
]

export function carriageway(g: Gate) {
  function gate(depth: number, half: number): Section {
    const x = g.x + g.uz * depth,
      z = g.z - g.ux * depth
    return [x + g.ux * half, z + g.uz * half, x - g.ux * half, z - g.uz * half]
  }

  const apron: Section[] = [
    // Back of the footway, oblique to the gate. Keep the paving off the kerb.
    [-859.2, 1367.13, -852.2, 1368.88],
    gate(0, g.span - 0.15),
    gate(g.inset, g.half - 0.07),
    gate(4.6, 2.1),
    [-849, 1383.68, -844.92, 1382.08],
    [-848.13, 1387.72, -843.59, 1387.16],
    [-847.93, 1391.83, -843.24, 1391.78],
    [-848.21, 1397.2, -843.35, 1397.68],
    [court[0][2], court[0][3], court[1][2], court[1][3]],
  ]
  // From the existing side gate's 9 m apron back into the eastern bend.
  const side: Section[] = [
    [-825.930775, 1434.810091, -825.313951, 1437.86851],
    [-828.18, 1434.55, -829.15, 1437.7],
    [-830.37, 1432.9, -832.53, 1435.8],
    [-833.84, 1428.36, -836.27, 1431.58],
    [court[5][2], court[5][3], court[6][2], court[6][3]],
  ]
  // The pale stone ring within the lawn is separate from the carriageway.
  const ring: Section[] = []
  for (let i = 0; i <= 24; i++) {
    const angle = (i * Math.PI) / 12
    const dx = Math.cos(angle),
      dz = Math.sin(angle)
    ring.push([-849.4 + 3.95 * dx, 1431.25 + 3.95 * dz, -849.4 + 4.48 * dx, 1431.25 + 4.48 * dz])
  }
  return { apron, loop: [...court, court[0]], side, ring }
}

export function roundDrive(m: Work, streets: Streets, g: Gate, style: Palette): void {
  const stone = 0xeee7d8
  function point(x: number, z: number, lift: number): V {
    const y = streets.index ? streets.surface(x, z) : streets.height(x, z) + 0.135
    return [x, y + lift, z]
  }
  function skirt(a: V, b: V) {
    const foot = ([x, y, z]: V): V => [x, y - 0.13, z]
    m.quad(foot(a), foot(b), b, a, 0xada28f)
  }

  // One continuous strip of setts between limestone borders. Sample the
  // rendered ground down the centre too, across the change in grade.
  function row([x, z, a, b]: Section, lift = 0.044) {
    const border = 0.12 / Math.hypot(a - x, b - z)
    return [0, border, 0.5, 1 - border, 1].map((t) => point(mix(x, a, t), mix(z, b, t), lift))
  }
  function lay(sections: Section[], part: 'apron' | 'court' | 'side') {
    let last = row(sections[0], part === 'apron' ? 0.009 : 0.044)
    if (part === 'apron') {
      skirt(last[2], last[0])
      skirt(last[4], last[2])
    }
    for (let i = 1; i < sections.length; i++) {
      const a = sections[i - 1],
        b = sections[i]
      // Share the two open outer edges of the court with the approaches.
      const join = part === 'court' && (i === 1 || i === 6)
      const n = join
        ? 2
        : Math.ceil(Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]), Math.hypot(a[2] - b[2], a[3] - b[3])) / 2.85)
      for (let j = 1; j <= n; j++) {
        const t = j / n
        const next = row([mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3], b[3], t)])
        skirt(last[0], next[0])
        if (!join) skirt(next[4], last[4])
        m.quad(last[0], next[0], next[1], last[1], stone)
        m.quad(last[3], next[3], next[4], last[4], stone)
        for (let k = 1; k <= 2; k++)
          m.face(
            last[k + 1],
            last[k],
            next[k],
            next[k + 1],
            style.drive,
            finish.pavers,
            0.75,
            (2 - k) * 0.75,
            0.96,
            1,
          )
        last = next
      }
    }
  }

  const { apron, loop, side, ring } = carriageway(g)
  lay(apron, 'apron')
  lay(loop, 'court')
  for (let i = 1; i < ring.length; i++) {
    const [x, z, a1, b1] = ring[i - 1],
      [u, v, c1, d1] = ring[i]
    const a = point(x, z, 0.035),
      b = point(u, v, 0.035)
    const c = point(c1, d1, 0.035),
      d = point(a1, b1, 0.035)
    m.quad(a, b, c, d, stone)
    skirt(a, b)
    skirt(c, d)
  }
  lay(side, 'side')
}
