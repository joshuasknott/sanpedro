import assert from 'node:assert/strict'
import test from 'node:test'
import { finish, Work } from '../src/estates/finishes.ts'
import { entrance } from '../src/estates/gates.ts'
import { layout } from '../src/estates/layout.ts'
import { loadStreets } from './fixture.ts'

test('Calle 16 aprons taper to the footway and clear crests on steeper streets', () => {
  const streets = loadStreets()
  let local = 0
  for (const { gate, style } of layout([])) {
    if (!gate) continue
    const calle16 = streets.nearest(gate.x, gate.z)?.segment.road.name === 'Calle 16'
    const work = new Work()
    let halves = 0
    // The segmented apron uses rows of a single paver strip, while
    // the rounded forecourt still draws full faces.
    const panels = gate.x === -1042.42 && gate.z === 1497.05 ? 8 : 2
    work.course = work.face = (a, b, c, d, _color, strip) => {
      if (strip !== finish.pavers || halves >= panels) return
      halves++
      for (let i = 0; i <= 16; i++) {
        const t = i / 16
        const x = a[0] + (b[0] - a[0]) * t
        const z = a[2] + (b[2] - a[2]) * t
        const lift = a[1] + (b[1] - a[1]) * t - streets.surface(x, z)
        assert.ok(lift > 0.002, `pavement breaks through at ${x}, ${z}`)
        if (calle16) assert.ok(lift < 0.012, `raised lip at ${x}, ${z}`)
      }
      if (calle16) {
        for (const [x, y, z] of [c, d]) assert.ok(y - streets.surface(x, z) > 0.035)
      }
    }
    entrance(streets, gate, style, work, false)
    assert.equal(halves, panels)
    if (calle16) local++
  }
  assert.ok(local >= 4)
})
