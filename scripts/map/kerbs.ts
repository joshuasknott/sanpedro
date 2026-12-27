// Run after updating the fitted fronts or surface.bin:
// node --experimental-strip-types scripts/map/kerbs.ts
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { world } from '../../src/azahar/site.ts'
import { layout } from '../../src/estates/layout.ts'
import type { Point } from '../../src/math.ts'
import { foot, tables } from '../../src/roads/tables.ts'
import { kerbWing } from '../../src/world/kerbs.ts'
import { pavingStyle } from '../../src/world/pavers.ts'
import type { Streets } from '../../src/world/town.ts'
import { loadMap } from './placements.ts'

function apron(a: Point, b: Point) {
  const w = Math.hypot(b.x - a.x, b.z - a.z)
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, ux: (b.x - a.x) / w, uz: (b.z - a.z) / w, half: w / 2 }
}

// At paired entrances on a straight frontage (Calle 14), the two
// triangular returns would overlap and lower the same paving twice.
// Form one dropped kerb and validate the full span against the asphalt.
function joinAprons(mouths: ReturnType<typeof apron>[]) {
  const runs: typeof mouths = []
  for (const m of mouths) {
    const i = runs.findIndex((p) => {
      const dx = p.x - m.x,
        dz = p.z - m.z
      return (
        Math.abs(dx * m.uz - dz * m.ux) < 0.035 &&
        p.ux * m.ux + p.uz * m.uz > 0.99999 &&
        Math.abs(dx * m.ux + dz * m.uz) < p.half + m.half + 2 * kerbWing
      )
    })
    if (i < 0) {
      runs.push(m)
      continue
    }
    const p = runs[i]
    const d = (p.x - m.x) * m.ux + (p.z - m.z) * m.uz
    const start = Math.min(-m.half, d - p.half)
    const end = Math.max(m.half, d + p.half)
    const at = (u: number) => ({ x: m.x + m.ux * u, z: m.z + m.uz * u })
    runs[i] = apron(at(start), at(end))
  }
  return runs
}

export function fitKerbs(streets: Streets) {
  // Ordered so (-uz,ux) points out towards the street. The through plot
  // replaces two ordinary fronts and has a wider apron at the Calle 16 end.
  const mouths = [apron(world(6.245, -1.93), world(6.17, -9.75)), apron(world(-41.69, -9.77), world(-42.31, -4.06))]
  for (const { gate } of layout([])) if (gate) mouths.push({ ...gate, half: gate.span - 0.15 })
  const result: number[][] = []
  const hit = { kind: 0 }
  for (const { x, z, ux, uz, half } of joinAprons(mouths)) {
    const snap = streets.nearest(x, z)
    if (!snap || !pavingStyle(snap.segment)) continue
    // Fit the lip to the actual asphalt boundary, including its 5 cm
    // quantisation and simplification. Reject bends, junctions, narrow
    // footways and sites next to raised crossings across the entire splay.
    const offsets: number[] = []
    const samples = half > 4 ? Math.ceil((half + kerbWing) * 2) : 8
    for (let i = -samples; i <= samples; i++) {
      const u = ((half + kerbWing) * i) / samples
      const a = x + ux * u,
        b = z + uz * u
      const kind = (d: number) => {
        streets.index!.sample(a - uz * d, b + ux * d, hit)
        return hit.kind
      }
      let lo = snap.edge - 0.18,
        hi = snap.edge + 0.18
      for (let j = 0; j < 10; j++) {
        const d = (lo + hi) / 2
        if (kind(d) === 1) hi = d
        else lo = d
      }
      if (kind(lo + 0.035) !== 1 || kind(lo - 0.12) !== 2 || kind(lo - 0.39) !== 5 || kind(lo - 1.36) !== 5) break
      if (
        tables.some((t) => Math.hypot(a - uz * lo - t.x, b + ux * lo - t.z) < Math.hypot(foot, t.halfWidth) + 0.2)
      )
        break
      offsets.push(lo)
    }
    if (offsets.length !== 2 * samples + 1) continue
    const left = Math.min(...offsets),
      right = Math.max(...offsets)
    if (right - left > 0.065) continue
    const d = (left + right) / 2
    result.push([
      +(x - uz * d).toFixed(3),
      +(z + ux * d).toFixed(3),
      +ux.toFixed(7),
      +uz.toFixed(7),
      +half.toFixed(3),
    ])
  }
  return result
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rows = fitKerbs(loadMap().streets)
  writeFileSync('src/world/kerbs.json', '[\n' + rows.map((r) => '  [' + r.join(', ') + ']').join(',\n') + '\n]\n')
  console.log(rows.length, 'fitted driveway mouths')
}
