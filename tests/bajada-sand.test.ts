import assert from 'node:assert/strict'
import test from 'node:test'
import { loadMap } from '../scripts/map/placements.ts'
import { groundTile } from '../src/world/ground.ts'
import { TILE } from '../src/world/surface.ts'

const { streets, ground } = loadMap()
const path = streets.data.paths.find((p) => p[1] === -1610.52 && p[2] === 2251)!
const tiles = new Map<number, ReturnType<typeof groundTile>>()

// Sample the interpolated UVs on the streamed triangles, including the
// 10 m cell cuts, rather than projecting onto the survey a second time.
function sample(x: number, z: number) {
  const east = Math.floor(x / TILE) * TILE,
    south = Math.floor(z / TILE) * TILE
  let h = 0
  while (h < ground.length && (ground[h] !== east || ground[h + 1] !== south))
    h += 4 + 3 * (ground[h + 2] + ground[h + 3])
  assert.ok(h < ground.length)
  if (!tiles.has(h)) tiles.set(h, groundTile(streets, ground, h))
  const { position: p, kind, coords, elements: e } = tiles.get(h)!
  for (let i = 0; i < e.length; i += 3) {
    const a = e[i],
      b = e[i + 1],
      c = e[i + 2]
    const px = x - p[a * 3],
      pz = z - p[a * 3 + 2]
    if (Math.abs(px) > 10.01 || Math.abs(pz) > 10.01) continue
    const dx = p[b * 3] - p[a * 3],
      dz = p[b * 3 + 2] - p[a * 3 + 2]
    const ex = p[c * 3] - p[a * 3],
      ez = p[c * 3 + 2] - p[a * 3 + 2]
    const det = dx * ez - dz * ex
    if (!det) continue
    const u = (px * ez - pz * ex) / det,
      v = (pz * dx - px * dz) / det
    if (u < -0.00001 || v < -0.00001 || u + v > 1.00001) continue
    const uv = (j: number) => (coords[2 * a + j] * (1 - u - v) + coords[2 * b + j] * u + coords[2 * c + j] * v) / 64
    return { kind: kind[a], offset: uv(0), weight: uv(1) }
  }
  assert.fail(`Missing ground at ${x},${z}`)
}

test('Guadalmina sand tread follows the beach through the Calle 12, 13 and 6A forks', () => {
  let walked = 0
  for (let i = 1; i + 3 < path.length; i += 2) {
    const x = path[i],
      z = path[i + 1]
    const dx = path[i + 2] - x,
      dz = path[i + 3] - z
    const length = Math.hypot(dx, dz)
    for (let d = 0; d < length; d += 2) {
      const px = x + (dx * d) / length,
        pz = z + (dz * d) / length
      if (px < -1598 || pz < 882 || Math.hypot(px + 42.5, pz - 980.94) < 14) continue
      const { kind, offset, weight } = sample(px, pz)
      assert.equal(kind, 5)
      // Even at sharp bends the survey line stays inside the compacted 28 cm core.
      assert.ok(Math.abs(offset) < 0.28 && weight > 0.999, `Break in tread at ${px},${pz}`)
      walked++
    }
  }
  assert.ok(walked > 1000)
  // Opposite shoulders, 75 cm either side of the line east of the 6A fork.
  const x = -560.46 + (-513.59 + 560.46) / 10,
    z = 1416.85 + (1387.25 - 1416.85) / 10
  const a = sample(x - 0.4, z - 0.64),
    b = sample(x + 0.4, z + 0.64)
  assert.ok(Math.abs(a.offset + 0.75) < 0.06 && Math.abs(b.offset - 0.75) < 0.06)
})

test('Calle 6A landing fades to loose sand on the diagonal without a second compacted tread', () => {
  const spur = streets.data.paths.find((p) => p[1] === -560.46 && p[2] === 1416.85 && p.at(-2) === -537.76)!
  for (let i = 1; i + 3 < spur.length; i += 2) {
    const x = spur[i],
      z = spur[i + 1]
    const dx = spur[i + 2] - x,
      dz = spur[i + 3] - z
    const length = Math.hypot(dx, dz)
    for (let d = 0; d < length; d += 0.25) {
      for (const across of [-0.9, 0, 0.9]) {
        const px = x + (d * dx - across * dz) / length
        const pz = z + (d * dz + across * dx) / length
        if (pz < 1399.5) continue
        const { kind, offset, weight } = sample(px, pz)
        assert.equal(kind, 5)
        assert.ok(weight >= 0.999 && Math.abs(offset) <= 1.17 * weight, 'no slivers of paving on the beach')
        if (pz < 1413) assert.ok(Math.abs(offset) > 1.02, 'only the through path is compacted')
      }
    }
  }
  const blend = sample(-543.25, 1398.07)
  assert.ok(Math.abs(blend.offset) > 1.17 * blend.weight && Math.abs(blend.offset) < 1.9 * blend.weight)
})

test('sand stays off connecting pavements, the service road and the urban promenade', () => {
  for (const [x, z] of [
    [-542.3, 1397.25],
    [-1119.8, 1778],
    [-1023, 1702],
    [-40.6, 978.9],
  ]) {
    const { kind, offset, weight } = sample(x, z)
    assert.equal(kind, 5)
    assert.ok(Math.abs(offset) >= 1.9 * weight)
  }
  assert.equal(sample(-42.5, 980.94).kind, 1)
  assert.equal(sample(53.15, 873.71).kind, 4)
})
