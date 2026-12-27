import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { SIZE, sprayTile, tiles } from '../src/trees/atlas.ts'
import { crowns, palms } from '../src/trees/crowns.ts'
import { addFlex, geometry } from '../src/trees/geometry.ts'

const broadleaf = ['pine', 'gum', 'carob', 'orange'] as const

test('broadleaf triangles sample a single spray and reserve the whole-tree image for distant views', () => {
  for (const kind of broadleaf) {
    const regions = [0, 1, 2, 3].map((i) => sprayTile(kind, i))
    for (const level of [0, 1, 2] as const) {
      const g = geometry(kind, level)
      if (level === 0) addFlex(g, kind)
      const { uv, treeShape, treeOverhead, treeFlex } = g.attributes
      const index = g.getIndex()!
      const used = new Set<number>()
      for (let i = 0; i < index.count; i += 3) {
        const first = index.getX(i)
        if (level === 2 ? first < 4 : !treeShape.getW(first)) continue
        const region = regions.findIndex(([x, y, w, h]) =>
          [0, 1, 2].every((offset) => {
            const k = index.getX(i + offset)
            const u = uv.getX(k) * SIZE,
              v = (1 - uv.getY(k)) * SIZE
            return u >= x && u <= x + w && v >= y && v <= y + h
          }),
        )
        used.add(region)
        if (level === 0) {
          const [, y, , h] = regions[region]
          for (let j = 0; j < 3; j++) {
            const k = index.getX(i + j)
            const top = (1 - uv.getY(k)) * SIZE < y + h / 2
            assert.equal(treeFlex.getX(k) > 0.4, top, 'wind should move the upper edge more on every spray')
          }
        }
      }
      assert.deepEqual(used, new Set(level === 2 ? [0] : [1, 2, 3]), kind)
      if (level === 2) assert.deepEqual(uv.array, treeOverhead.array)
      g.dispose()
    }
  }
})

test('the same fan petioles support the folded blades at both detail levels', () => {
  for (const level of [0, 1] as const) {
    const g = geometry('fan', level)
    addFlex(g, 'fan')
    const { position, treeFlex, treeShape } = g.attributes
    const expected = crowns.fan
      .filter((_, i) => !level || i % 4 !== 1)
      .map((leaf) => {
        const [x, y, z] = leaf.point(0, 0)
        return new Vector3(x + palms.fan.lean, y + palms.fan.height, z)
      })
    const roots: Vector3[] = []
    let tips = 0
    for (let i = 0; i < position.count; i++) {
      if (!treeShape.getW(i)) {
        assert.equal(treeFlex.getX(i), 0)
      } else if (!treeFlex.getX(i)) {
        assert.equal(Math.hypot(treeShape.getX(i), treeShape.getY(i), treeShape.getZ(i)), 0)
        roots.push(new Vector3().fromBufferAttribute(position, i))
      } else if (treeFlex.getX(i) === 1) tips++
    }
    assert.equal(roots.length, expected.length)
    for (const hub of expected) assert.ok(roots.some((r) => r.distanceTo(hub) < 1e-5))
    assert.ok(tips > roots.length)
    g.dispose()
  }
})

test('tree trunks have continuous light and position across the bark seam', () => {
  for (const kind of [...broadleaf, 'date', 'fan'] as const)
    for (const level of [0, 1] as const) {
      const g = geometry(kind, level)
      const { position, normal, uv } = g.attributes
      const [x, y, w, h] = tiles[kind === 'date' ? 'dateBark' : kind === 'fan' ? 'palm' : 'bark']
      let rows = 0
      for (let i = 0; i < position.count; i++) {
        if (uv.getX(i) * SIZE !== x || (1 - uv.getY(i)) * SIZE < y || (1 - uv.getY(i)) * SIZE > y + h) continue
        // The first trunk is laid out in horizontal rings. Branch triangles
        // can reuse the same tile after the last ring.
        if (rows && position.getY(i) <= position.getY(i - 1)) break
        let j = i + 1
        while (j < position.count && uv.getX(j) * SIZE !== x + w) j++
        assert.ok(j < position.count)
        for (const attr of [position, normal])
          assert.ok(
            new Vector3().fromBufferAttribute(attr, i).distanceTo(new Vector3().fromBufferAttribute(attr, j)) <
              1e-6,
          )
        rows++
        i = j
      }
      assert.ok(rows >= 3)
      g.dispose()
    }
})

test('shared crown meshes retain finite unit normals and stay within the previous triangle budgets', () => {
  const budgets = { pine: [284, 56], gum: [284, 56], carob: [284, 54], orange: [284, 54], fan: [1572, 244] }
  for (const kind of [...broadleaf, 'fan'] as const) {
    for (const level of [0, 1, 2] as const) {
      const g = geometry(kind, level)
      assert.ok(g.getIndex()!.count / 3 <= (level === 2 ? 4 : budgets[kind][level]), kind)
      assert.equal(g.groups.length, 0)
      const { normal, position } = g.attributes
      for (const attr of Object.values(g.attributes)) {
        assert.equal(attr.count, position.count)
        assert.ok(attr.array.every(Number.isFinite))
      }
      if (level !== 2) {
        const n = new Vector3()
        for (let i = 0; i < normal.count; i++)
          assert.ok(Math.abs(n.fromBufferAttribute(normal, i).length() - 1) < 1e-5, kind)
      }
      g.dispose()
    }
  }
})
