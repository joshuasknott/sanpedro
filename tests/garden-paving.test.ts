import assert from 'node:assert/strict'
import test from 'node:test'
import { loadMap } from '../scripts/map/placements.ts'
import { edges, inside } from '../src/math.ts'
import { pavedGarden, stoneTerraces, terraces } from '../src/estates/paths.ts'
import { groundTile } from '../src/world/ground.ts'
import { TILE } from '../src/world/surface.ts'

test('the six garden surfaces follow the actual ground mesh through all tile seams', () => {
  const { streets, ground } = loadMap()
  const areas = terraces.map(() => 0)
  for (let h = 0; h < ground.length; h += 4 + 3 * (ground[h + 2] + ground[h + 3])) {
    const x0 = ground[h],
      z0 = ground[h + 1]
    if (x0 + TILE < -1447 || x0 > -1279 || z0 + TILE < 791 || z0 > 1233) continue
    const { position: p, kind, coords, elements: e, normals } = groundTile(streets, ground, h)
    assert.ok(kind.length <= 65536)
    assert.equal(p.length, kind.length * 3)
    assert.equal(normals.length, p.length)
    assert.equal(coords.length, kind.length * 2)
    for (let i = 0; i < e.length; i += 3) {
      const a = e[i],
        b = e[i + 1],
        c = e[i + 2]
      if (kind[a] !== 10 || coords[2 * a + 1] === 0) continue
      const x = (p[3 * a] + p[3 * b] + p[3 * c]) / 3,
        z = (p[3 * a + 2] + p[3 * b + 2] + p[3 * c + 2]) / 3
      const area =
        ((p[3 * b + 2] - p[3 * a + 2]) * (p[3 * c] - p[3 * a]) -
          (p[3 * b] - p[3 * a]) * (p[3 * c + 2] - p[3 * a + 2])) /
        2
      assert.ok(area > 0, 'inverted or collapsed garden panel')
      const id = terraces.findIndex((v) => inside(x, z, v))
      assert.ok(id >= 0, 'paving crosses a measured outline')
      const stone = id < stoneTerraces.length
      for (const j of [a, b, c]) {
        assert.equal(kind[j], 10)
        assert.equal(coords[2 * j + 1], stone ? 64 : 128)
        assert.ok(Math.abs(normals[3 * j + 1] - 1) < 0.001)
      }
      const height = (p[3 * a + 1] + p[3 * b + 1] + p[3 * c + 1]) / 3
      assert.ok(Math.abs(height - streets.surface(x, z) - (stone ? 0.013 : 0.008)) < 0.0001)
      assert.equal(pavedGarden(x, z), stone)
      areas[id] += area
    }
  }
  assert.equal(areas.length, 6)
  terraces.forEach((ring, i) => {
    let surveyed = 0
    edges(ring, (x, z, a, b) => (surveyed += (x * b - z * a) / 2))
    assert.ok(Math.abs(Math.abs(surveyed) - areas[i]) < 0.01, 'gap or overlap in terrace ' + i)
  })
})

test('a continuous stone strip joins both rill flanks to the forecourt', () => {
  const length = Math.hypot(18.84, 2.14)
  for (const u of [-2.69, 2.69]) {
    for (let v = -2.25; v < 20.2; v += 0.035) {
      const x = -1413.895 + (18.84 * u - 2.14 * v) / length
      const z = 1131.295 + (2.14 * u + 18.84 * v) / length
      assert.ok(pavedGarden(x, z), 'break at ' + u + ' / ' + v)
    }
  }
  for (let i = 0; i <= 120; i++) {
    const t = i / 120
    assert.ok(pavedGarden(-1398.1 + 0.3 * t, 1153.05 + 2.95 * t))
  }
  // Keep the fitted entrance wall and window reveals free of turf.
  for (let i = 0; i <= 160; i++) {
    const t = i / 160
    assert.ok(pavedGarden(-1400.29 + 1.25 * t, 1161.25 - 8 * t), 'gap along the sill at ' + t)
  }
  assert.equal(pavedGarden(-1422.4, 1142.22), false, 'do not turn the gravel beds into stone')
})
