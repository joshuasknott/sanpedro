import assert from 'node:assert/strict'
import test from 'node:test'
import { loadMap } from '../scripts/map/placements.ts'
import { reserveEntrances } from '../src/estates/access.ts'
import { layout, type Solid } from '../src/estates/layout.ts'
import { distance } from '../src/math.ts'
import { geometry } from '../src/trees/geometry.ts'
import { plantings } from '../src/trees/planting.ts'

test('Calle 8 and 10 shade stays clear of the drives, walls and service yard', () => {
  const { streets } = loadMap()
  const { plants, solids } = plantings(streets)
  const walls: Solid[] = [],
    drives: Solid[] = []
  layout(walls)
  reserveEntrances((x, z, r) => drives.push({ x, z, r }))
  const hit = { kind: 0 }
  // Two groups straddle the Calle 8 gate, then a high pine beyond the next drive.
  // On Calle 10 the planted wedge ends at the white wall and asphalt apron.
  for (const [x, z, r, crown, shrubs] of [
    [-1582.1, 1186.38, 2.8, 'carob', 2],
    [-1580.62, 1198.19, 1.3, 'carob', 0],
    [-1576.31, 1213.78, 1.5, 'pine', 0],
    [-1364.72, 1757.2, 3, 'carob', 4],
  ] as const) {
    const group = plants.filter((p) => distance(p, { x, z }) < r)
    assert.equal(group.filter((p) => p.kind === crown).length, 1)
    assert.equal(group.filter((p) => p.kind === 'hedge' || p.kind === 'oleander').length, shrubs)
    const nearby = (o: Solid) => distance(o, { x, z }) < 15
    const entries = drives.filter(nearby),
      boundary = walls.filter(nearby)
    for (const tree of group) {
      const trunk = tree.kind === crown
      assert.equal(solids.filter((p) => distance(p, tree) < 0.5).length, trunk ? 1 : 0)
      const c = tree.width * Math.cos(tree.yaw),
        s = tree.width * Math.sin(tree.yaw)
      const base = streets.surface(tree.x, tree.z)
      // Inspect both shadow-casting meshes at the limits of crown growth.
      for (const level of [0, 1] as const) {
        const g = geometry(tree.kind, level)
        const { position, treeShape } = g.attributes
        for (const t of [-1, 1]) {
          for (let i = 0; i < position.count; i++) {
            const u = position.getX(i) + t * treeShape.getX(i)
            const v = position.getZ(i) + t * treeShape.getZ(i)
            const p = { x: tree.x + c * u + s * v, z: tree.z - s * u + c * v }
            const y = base + tree.height * (position.getY(i) + t * treeShape.getY(i)) - streets.surface(p.x, p.z)
            assert.ok(!streets.inBuilding(p.x, p.z))
            assert.ok(entries.every((d) => distance(d, p) > d.r + 0.15))
            const edge = streets.nearest(p.x, p.z)?.edge ?? Infinity
            assert.ok(edge > 1.4)
            if (y >= 3) continue
            assert.ok(edge > 3.2)
            assert.ok(boundary.every((w) => distance(w, p) > w.r + 0.5))
            streets.index!.sample(p.x, p.z, hit)
            assert.equal(hit.kind, 0)
          }
        }
        g.dispose()
      }
    }
  }
})
