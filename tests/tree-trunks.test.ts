import assert from 'node:assert/strict'
import test from 'node:test'
import { SIZE, tiles } from '../src/trees/atlas.ts'
import { geometry } from '../src/trees/geometry.ts'

test('the leader and four main forks form one continuous skin at every growth setting', () => {
  for (const kind of ['pine', 'gum', 'carob', 'orange'] as const) {
    const g = geometry(kind, 0)
    const { position, treeShape, uv } = g.attributes
    const index = g.index!
    // Weld the UV seams only when both the position and growth vector
    // coincide. An incorrectly pinned joint would otherwise pass at rest.
    const same = new Map<string, number>()
    const ids = Array.from({ length: position.count }, (_, i) => {
      const key = [position, treeShape].flatMap((a) => [a.getX(i), a.getY(i), a.getZ(i)]).join(',')
      if (!same.has(key)) same.set(key, i)
      return same.get(key)!
    })
    const edges = new Map<number, Set<number>>()
    for (let i = 0; i < index.count; i += 3) {
      if (treeShape.getW(index.getX(i))) continue
      for (let j = 0; j < 3; j++) {
        const a = ids[index.getX(i + j)]
        const b = ids[index.getX(i + ((j + 1) % 3))]
        if (!edges.has(a)) edges.set(a, new Set())
        const next = edges.get(a)!
        assert.ok(a !== b && !next.has(b), kind)
        next.add(b)
      }
    }
    // Follow just the trunk, leaving the finer twigs out of this check.
    const stem = new Set([ids[0]])
    const [x, y, width] = tiles.bark
    let tips = 0
    for (const i of stem) {
      if (uv.getX(i) * SIZE === x + width / 2 && (1 - uv.getY(i)) * SIZE === y) tips++
      for (const j of edges.get(i)!) {
        if (position.getY(i) >= 0 || position.getY(j) >= 0) assert.ok(edges.get(j)?.has(i), kind + ' open fork')
        stem.add(j)
      }
    }
    assert.equal(tips, 5, kind)
    g.dispose()
  }
})
