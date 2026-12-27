import assert from 'node:assert/strict'
import test from 'node:test'
import { wallBeds } from '../scripts/map/wall-gardens.ts'
import { gardenPlot } from '../src/azahar/site.ts'
import rows from '../src/estates/gardens.json' with { type: 'json' }
import { pools } from '../src/estates/pools.ts'
import { drivewayMask } from '../src/groundcover/driveways.ts'
import { distance } from '../src/math.ts'
import { nearPolygon } from '../src/trees/siting.ts'
import { loadStreets } from './fixture.ts'

test('short wall gardens follow the effective surveyed panels, including screens and returns', () => {
  const { edges } = wallBeds()
  const unique = new Set<string>()
  for (const row of rows) {
    const [x, z, a, b, h, clear, back, kind, tone] = row
    const length = Math.hypot(a - x, b - z)
    assert.ok(row.length === 9 && row.every(Number.isFinite) && length >= 1 && length <= 5)
    assert.ok([0, 1, 2].includes(kind) && [0, 1, 2, 3, 4, 5].includes(tone))
    assert.ok(clear >= 1 && clear <= 2.8 && (kind !== 1 || clear >= 2.1))
    assert.ok(kind === 2 || tone <= 2)
    assert.ok(kind !== 0 || !(back & 2), 'avoid doubling a clipped hedge')
    unique.add(row.slice(0, 4).join(','))
    assert.ok(
      edges.some((e) => {
        if (Math.abs(e.h - h) > 0.0051 || e.backing !== back) return false
        const span = distance(e.a, e.b),
          dx = (e.b.x - e.a.x) / span,
          dz = (e.b.z - e.a.z) / span
        const offset = (x - e.a.x) * dx + (z - e.a.z) * dz
        return (
          offset >= e.start - 0.01 &&
          offset + length <= span - 0.42 &&
          Math.abs((x - e.a.x) * dz - (z - e.a.z) * dx) < 0.01 &&
          Math.abs((a - e.a.x) * dz - (b - e.a.z) * dx) < 0.01 &&
          (a - x) * dx + (b - z) * dz > 0
        )
      }),
      row.join(','),
    )
  }
  assert.equal(unique.size, rows.length)
  // The overhanging pink cluster on the screened Calle 16 return and
  // the smaller green beds beside the tiled pier wall farther uphill.
  assert.ok(
    rows.some(
      ([x, z, , , , , back, kind, tone]) =>
        Math.hypot(x + 1273.3, z - 1117.5) < 2 && back === 3 && kind === 2 && tone === 3,
    ),
  )
  assert.ok(rows.some(([x, z, , , , , , kind]) => Math.hypot(x + 1383, z - 1022) < 2 && kind === 0))
})

test('garden footprints remain clear of paving, drives, pools, houses and the through plot', () => {
  const streets = loadStreets()
  const drive = drivewayMask(streets)
  const decks = pools(streets, []).map(({ x, z, ring, width }) => ({
    x,
    z,
    p: ring.flatMap((q) => [q.x + q.nx * width, q.z + q.nz * width]),
  }))
  const hit = { kind: 0 }
  for (const [x, z, a, b, , clear] of rows) {
    const length = Math.hypot(a - x, b - z),
      ux = (a - x) / length,
      uz = (b - z) / length
    const nearby = decks.filter((p) => Math.hypot(x - p.x, z - p.z) < 45)
    const along = Math.ceil(length / 0.25),
      across = Math.ceil(clear / 0.25)
    for (let i = 0; i <= along; i++)
      for (let j = 0; j <= across; j++) {
        const d = (clear * j) / across,
          u = (length * i) / along
        const px = x + ux * u + uz * d,
          pz = z + uz * u - ux * d
        const close = (poly: number[]) => nearPolygon(px, pz, poly, 0.35)
        if (
          gardenPlot(px, pz) ||
          drive(px, pz, 0.35) ||
          nearby.some((q) => close(q.p)) ||
          streets.lots.at(px, pz).some((q) => close(q.p))
        )
          assert.fail('Obstruction near ' + [px, pz])
        // Check the actual packed surface on each edge and 35 cm beyond.
        const edge = i === 0 || j === 0 || i === along || j === across
        for (let k = 0; k < (edge ? 9 : 1); k++) {
          const angle = (k * Math.PI) / 4,
            r = k ? 0.35 : 0
          streets.index!.sample(px + r * Math.cos(angle), pz + r * Math.sin(angle), hit)
          if (hit.kind > 0 && hit.kind <= 6) assert.fail('Paving near ' + [px, pz])
        }
      }
  }
})
