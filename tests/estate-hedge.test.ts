import assert from 'node:assert/strict'
import test from 'node:test'
import { Work } from '../src/estates/finishes.ts'
import { hedge } from '../src/estates/hedge.ts'
import { layout } from '../src/estates/layout.ts'

test('trimmed hedges share the crown across wall joints and keep new growth clear of the drive', () => {
  const path = [0, 5, 11, 17, 23].map((x) => ({ x, y: x * 0.04, z: 0, nx: 0, nz: 1 }))
  const style = { ...layout([])[0].style, frontage: undefined, height: 0.91, hedge: 0x48562e }
  for (const fine of [false, true]) {
    const work = new Work()
    hedge(work, path, style, style.height, fine)
    assert.ok(work.count > 0 && work.count <= 72)
    const geometry = work.build()
    const p = geometry.attributes.position
    const n = geometry.attributes.normal
    const ridge = []
    let low = false,
      high = false
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        d = p.getZ(i),
        h = p.getY(i) - x * 0.04
      assert.ok(x >= 0.339 && x <= 22.661)
      assert.ok(d >= -0.771 && d <= 0)
      if (fine) {
        if (h > 2.14) high = true
        if (d > -0.18 && h < 1.66) low = true
      } else if (x === 11 && h > 1.78) {
        ridge.push(h)
        if (Math.abs(d + 0.437) < 0.001) assert.ok(n.getY(i) > 0.85)
      }
    }
    if (fine) assert.ok(low && high)
    else {
      assert.equal(ridge.length, 3)
      assert.ok(ridge[1] > ridge[0] && ridge[1] > ridge[2])
    }
    geometry.dispose()
  }
})
