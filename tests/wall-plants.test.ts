import assert from 'node:assert/strict'
import test from 'node:test'
import { geometry } from '../src/trees/geometry.ts'
import { wallPlants } from '../src/trees/wall-plants.ts'
import rows from '../src/estates/gardens.json' with { type: 'json' }

test('the wall-garden batches cover every surveyed line without changing layout between visits', () => {
  const shrubs = wallPlants()
  const lines = rows.map((row) => wallPlants([row]))
  assert.ok(lines.every((line) => line.length > 0))
  assert.deepEqual(shrubs, lines.flat())
  assert.ok(
    shrubs.every(
      (p) =>
        p.depth > 0.05 && p.depth <= p.width + 1e-9 && p.lift >= 0 && p.height > 0 && Number.isFinite(p.height),
    ),
  )
  assert.ok(
    lines.every(
      (line, i) => rows[i][8] < 3 || line.some((p) => p.kind === 'bougainvillea' && p.bloom === rows[i][8]),
    ),
  )
})

test('both shrub meshes stay inside the measured line and garden depth with room for wind', () => {
  const kinds = ['hedge', 'oleander', 'bougainvillea'] as const
  const tiers = [0, 1] as const
  const shapes = new Map(kinds.map((k) => [k, tiers.map((t) => geometry(k, t).getAttribute('position'))] as const))
  const gust = 0.04
  for (const row of rows) {
    const [x, z, xx, zz, , clear] = row
    const length = Math.hypot(xx - x, zz - z)
    const dx = (xx - x) / length,
      dz = (zz - z) / length
    for (const p of wallPlants([row])) {
      const c = Math.cos(p.yaw),
        s = Math.sin(p.yaw)
      for (const pos of shapes.get(p.kind)!) {
        for (let i = 0; i < pos.count; i++) {
          const a = pos.getX(i) * p.width,
            b = pos.getZ(i) * p.depth
          const vx = p.x - x + c * a + s * b,
            vz = p.z - z - s * a + c * b
          const along = vx * dx + vz * dz,
            inward = vx * dz - vz * dx
          if (!(along >= gust && along <= length - gust && inward >= gust && inward <= clear - gust)) {
            assert.fail(JSON.stringify({ row, p, along, inward }))
          }
        }
      }
    }
  }
})
