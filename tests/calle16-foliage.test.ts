import assert from 'node:assert/strict'
import test from 'node:test'
import { reserveEntrances } from '../src/estates/access.ts'
import { layout, type Solid } from '../src/estates/layout.ts'
import { distance } from '../src/math.ts'
import { plantings } from '../src/trees/planting.ts'
import { loadStreets } from './fixture.ts'

test('Calle 16 crowns stay behind the opposite wall and the next drive stays clear', () => {
  const streets = loadStreets()
  const { plants, solids } = plantings(streets)
  const walls: Solid[] = []
  layout(walls)
  reserveEntrances((x, z, r) => walls.push({ x, z, r }))
  const near = (x: number, z: number, radius: number) => plants.filter((p) => distance(p, { x, z }) < radius)
  // Low planting behind the trees varies with adjoining plots. Count the two
  // surveyed crowns separately and check clearance for the whole planting.
  const bank = near(-1416.6, 955.7, 3.1)
  const opposite = bank.filter((p) => p.kind !== 'hedge')
  const beside = near(-1401.8, 1000.8, 2.1)
  assert.equal(opposite.length, 2)
  assert.equal(beside.length, 2)
  for (const tree of opposite) {
    assert.equal(tree.kind, 'carob')
    assert.ok(tree.width <= 1.2)
    assert.equal(solids.filter((s) => distance(s, tree) < 1).length, 1)
  }
  for (const shrub of beside) {
    assert.equal(shrub.kind, 'hedge')
    assert.ok(shrub.width <= 1.1)
    assert.ok(solids.every((s) => distance(s, shrub) > s.r + 1.4 * shrub.width))
  }
  for (const p of [...bank, ...beside]) {
    // Signed offset from the first straight on Calle 16. Positive is the drive side.
    const offset = -(p.x + 1443.2) * 0.805 + (p.z - 932.11) * 0.593
    assert.ok(beside.includes(p) ? offset > 7 : offset < -6.5)
    const clearance = p.kind === 'hedge' ? 1.4 * p.width : 1
    assert.ok(walls.every((w) => distance(w, p) > w.r + clearance))
  }
})
