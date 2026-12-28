import assert from 'node:assert/strict'
import test from 'node:test'
import { layout, type Solid } from '../src/estates/layout.ts'
import { inside } from '../src/math.ts'
import { geometry } from '../src/trees/geometry.ts'
import { inParterre, parterreCourts, parterreGardens, parterreOutline } from '../src/trees/parterre.ts'
import { plantings } from '../src/trees/planting.ts'
import { nearPolygon } from '../src/trees/siting.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const pool = streets.data.pools.find((p) => p[0] === -1415.72 && p[1] === 1131.09)!
const dx = pool[2] - pool[0],
  dz = pool[3] - pool[1]
const length = Math.hypot(dx, dz)
function across(x: number, z: number) {
  return ((x - (pool[0] + pool[6]) / 2) * dz - (z - (pool[1] + pool[7]) / 2) * dx) / length
}

test('Calle 14 keeps the two ranks of standards on each side of the rill and the gravel aisles open', () => {
  const rows: number[][] = [[], []]
  for (const [kind, x, z, width] of parterreGardens) {
    assert.ok(inside(x, z, parterreOutline))
    const a = x - (pool[0] + pool[6]) / 2,
      b = z - (pool[1] + pool[7]) / 2
    const u = across(x, z),
      v = (a * dx + b * dz) / length
    const radius = (kind === 'orange' ? 2.25 : 1.34) * width
    // The walk between the ranks and a longitudinal aisle through each court.
    if (Math.abs(u) < 15.5 && Math.abs(u) > 3.8) assert.ok(Math.abs(v - 9.55) > radius + 0.85)
    if (v > 3 && v < 15) assert.ok(Math.abs(Math.abs(u) - 6.5) > radius + 0.85)
    if (kind !== 'orange') continue
    assert.ok(inside(x, z, parterreCourts[u < 0 ? 0 : 1]))
    const row = v < 9.55 ? 0 : 1
    assert.ok(Math.abs(v - (row ? 11.78 : 7.32)) < 0.02)
    rows[row].push(+u.toFixed(2))
  }
  assert.deepEqual(
    rows.map((row) => row.sort((a, b) => a - b)),
    [
      [-13.25, -8.75, -4.25, 4.25, 8.75, 13.25],
      [-17.75, -13.25, -8.75, -4.25, 4.25, 8.75, 13.25, 17.75],
    ],
  )
})

test('the clipped borders and crowns clear both rill walks, water, villa and walls at both shadow levels', (t) => {
  const walls: Solid[] = []
  layout(walls)
  const local = walls.filter((p) => nearPolygon(p.x, p.z, parterreOutline, p.r + 3))
  let triangles = 0,
    clearance = Infinity
  for (const kind of ['orange', 'hedge'] as const)
    for (const level of [0, 1] as const) {
      const mesh = geometry(kind, level)
      const { position, treeShape } = mesh.attributes
      for (const [species, x, z, width, , yaw] of parterreGardens) {
        if (species !== kind) continue
        if (!level) triangles += mesh.index!.count / 3
        const center = across(x, z)
        const c = width * Math.cos(yaw),
          s = width * Math.sin(yaw)
        for (let i = 0; i < position.count; i++)
          for (const t of [-1, 1]) {
            const u = position.getX(i) + t * treeShape.getX(i),
              v = position.getZ(i) + t * treeShape.getZ(i)
            const a = x + c * u + s * v,
              b = z - s * u + c * v
            // Signed projection keeps every triangle on the same side of each
            // walk as its centre, continuously along the full length of the rill.
            const vertex = across(a, b)
            for (const lane of [-2.69, 2.69])
              clearance = Math.min(clearance, Math.sign(center - lane) * (vertex - lane))
            assert.ok(nearPolygon(a, b, parterreOutline, 0.05))
            assert.ok(!nearPolygon(a, b, pool, 0.7))
            assert.ok(!streets.inBuilding(a, b))
            assert.ok(local.every((w) => Math.hypot(w.x - a, w.z - b) > w.r + 0.3))
          }
      }
      mesh.dispose()
    }
  t.diagnostic(parterreGardens.length + ' plants, ' + triangles + ' near triangles')
  // Session.stepOnFoot uses 31 cm. Allow another 35 mm for the largest
  // combined gust and ripple in the near foliage shader.
  t.diagnostic('Minimum lateral clearance from path centre ' + clearance.toFixed(3) + ' m')
  assert.ok(clearance > 0.31 + 0.035)
  assert.ok(triangles < 9000)
})

test('the fitted rows replace scatter and its collision discs only in the front garden', () => {
  const { plants, solids } = plantings(streets)
  const rows = plants.filter((p) => inParterre(p.x, p.z))
  const trunks = solids.filter((p) => inParterre(p.x, p.z))
  assert.equal(rows.length, parterreGardens.length)
  assert.equal(trunks.length, 14)
  for (const [kind, x, z] of parterreGardens) {
    assert.equal(rows.filter((p) => p.kind === kind && p.x === x && p.z === z).length, 1)
    assert.equal(trunks.filter((p) => p.x === x && p.z === z).length, kind === 'orange' ? 1 : 0)
  }
  assert.ok(!inParterre(-1386.29, 1139.35))
  assert.ok(!inParterre(-1419, 1168))
})
