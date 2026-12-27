import assert from 'node:assert/strict'
import test from 'node:test'
import { Work } from '../src/estates/finishes.ts'
import { entrance } from '../src/estates/gates.ts'
import { at, layout, type Solid } from '../src/estates/layout.ts'
import { walls } from '../src/estates/walls.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const solids: Solid[] = []
const plots = layout(solids)
const covered = (x: number, z: number) => solids.some((s) => Math.hypot(x - s.x, z - s.z) <= s.r)

test('the north arch and eastern gate reach the same courtyard without blocking the street', () => {
  const drives = plots.filter((p) => p.style.court === 'arch' && p.gate)
  assert.equal(drives.length, 2)
  for (const plot of drives) {
    const g = plot.gate!
    const north = g.z < 1400
    const width = 2 * g.half - g.post
    assert.ok(Math.abs(width - (north ? 4 : 5)) < 0.01)
    for (const f of [-0.85, 0, 0.85]) {
      const [x, , z] = at(g, f * g.half, 0, -g.inset)
      assert.ok(covered(x, z))
    }
    const work = new Work()
    entrance(streets, g, plot.style, work, false)
    const mesh = work.build()
    const p = mesh.attributes.position
    let high = 0,
      onCourt = false
    const hit = { kind: 0 }
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      assert.ok(Number.isFinite(x + y + z))
      streets.index!.sample(x, z, hit)
      assert.notEqual(hit.kind, 1)
      assert.notEqual(hit.kind, 2)
      assert.ok(!streets.inBuilding(x, z))
      high = Math.max(high, y - streets.surface(x, z))
      if (Math.hypot(x + 849.4, z - 1431.25) < 5) onCourt = true
    }
    assert.equal(high > 4, north)
    assert.equal(onCourt, north)
    mesh.dispose()
  }
})

test('the pool wall and garden divider close the 4A corner without sealing the house frontage', () => {
  for (const [x, z, u, v] of [
    [-1280.48, 827.72, -1263.55, 857.01],
    [-1233.32, 826.56, -1263.46, 856.92],
  ]) {
    for (let step = 1; step < 200; step++) {
      const t = step / 200
      assert.ok(covered(x + (u - x) * t, z + (v - z) * t), 'Gap in the garden boundary')
    }
  }
  // The courtyard exposes its own front door and window directly on the footway.
  assert.ok(!covered(-1242.985, 796.345))
  const work = new Work()
  for (const plot of plots) if (plot.style.court === 'ochre') walls(streets, plot, work, false)
  const mesh = work.build()
  const p = mesh.attributes.position
  for (const [x, z] of [
    [-1232.074, 813.127],
    [-1233.088, 812.126],
    [-1241.426, 798.883],
    [-1244.546, 793.8],
  ]) {
    let nearest = Infinity
    for (let i = 0; i < p.count; i++) nearest = Math.min(nearest, Math.hypot(p.getX(i) - x, p.getZ(i) - z))
    assert.ok(nearest < 0.14, 'The pier return must meet the house')
  }
  mesh.dispose()
})

test('the timber and orchard gates interrupt the render and hedge but stay solid', () => {
  for (const [key, x, z, top] of [
    ['timber', -863.65, 1162.83, 2.8],
    ['orchard', -1129.99, 1378.51, 2.19],
  ] as const) {
    const work = new Work()
    for (const plot of plots) if (plot.style.court === key) walls(streets, plot, work, false)
    assert.ok(covered(x, z))
    const mesh = work.build()
    const p = mesh.attributes.position
    let height = 0
    for (let i = 0; i < p.count; i++) {
      if (Math.hypot(p.getX(i) - x, p.getZ(i) - z) < 0.97)
        height = Math.max(height, p.getY(i) - streets.height(x, z) - 0.135)
    }
    assert.ok(height > top, key + ' opening or arch is missing')
    mesh.dispose()
  }
})
