import assert from 'node:assert/strict'
import test from 'node:test'
import { reserveEntrances } from '../src/estates/access.ts'
import { solarCanopy } from '../src/estates/solar.ts'
import { distance } from '../src/math.ts'
import { geometry } from '../src/trees/geometry.ts'
import { plantings, type Planting } from '../src/trees/planting.ts'
import { loadStreets } from './fixture.ts'

// Enclose the near and middle meshes at both limits of the growth shader.
function vertices(p: Planting) {
  const c = Math.cos(p.yaw) * p.width,
    s = Math.sin(p.yaw) * p.width
  const points = []
  for (const level of [0, 1] as const) {
    const mesh = geometry(p.kind, level)
    const { position, treeShape } = mesh.attributes
    for (const t of [-1, 1]) {
      for (let i = 0; i < position.count; i++) {
        const dx = position.getX(i) + t * treeShape.getX(i)
        const dz = position.getZ(i) + t * treeShape.getZ(i)
        const y = p.height * (position.getY(i) + t * treeShape.getY(i))
        points.push({ x: p.x + c * dx + s * dz, y, z: p.z - s * dx + c * dz })
      }
    }
    mesh.dispose()
  }
  return points
}

test('opposite 135B the two broadleaf groups overlap above the wall and clear the drive and solar frame', () => {
  const streets = loadStreets()
  const { plants, solids } = plantings(streets)
  for (const target of [
    { x: -1408.5, z: 965.6 },
    { x: -1399.7, z: 978 },
  ]) {
    const group = plants.filter((p) => p.kind === 'carob' && distance(p, target) < 6)
    assert.equal(group.length, 2)
    assert.ok(group.some((p) => distance(p, target) < 0.8))
    const [a, b] = group
    const span = distance(a, b)
    const reach = group.map((p, i) => {
      assert.equal(solids.filter((s) => distance(s, p) < 1).length, 1)
      return Math.max(
        ...vertices(p).map(({ x, y, z }) => {
          // High tips can hang over the wall. Keep low branches behind it.
          assert.ok((streets.nearest(x, z)?.edge ?? Infinity) > (y < 2.5 ? 3.9 : 1.4))
          assert.ok(!streets.inBuilding(x, z))
          return (((x - p.x) * (b.x - a.x) + (z - p.z) * (b.z - a.z)) * (i ? -1 : 1)) / span
        }),
      )
    })
    assert.ok(reach[0] + reach[1] > span + 0.5)
  }

  const gate = { x: -1391.37, z: 993.17 }
  reserveEntrances((x, z, r) => {
    if (distance({ x, z }, gate) > 9) return
    assert.ok(solids.every((s) => distance(s, { x, z }) > r + s.r))
    assert.ok(plants.every((p) => distance(p, { x, z }) > r + 1.4 * p.width))
  })

  // A single separating plane per tree keeps even the triangles between
  // vertices off the 11.2 × 5 m frame, with room for wind at the tips.
  const nearShade = plants.filter((p) => distance(p, solarCanopy) < 14)
  const orange = nearShade.filter((p) => p.kind === 'orange' && distance(p, { x: -1381.25, z: 978.75 }) < 1)
  assert.equal(orange.length, 1)
  assert.equal(solids.filter((s) => distance(s, orange[0]) < 1).length, 1)
  for (const p of nearShade) {
    const points = vertices(p)
    assert.ok(
      [
        [0.67, -0.74236, 5.6],
        [0.74236, 0.67, 2.5],
      ].some(([ux, uz, half]) =>
        [-1, 1].some((sign) =>
          points.every(({ x, z }) => sign * ((x - solarCanopy.x) * ux + (z - solarCanopy.z) * uz) > half + 0.06),
        ),
      ),
      p.kind + ' at ' + p.x + ', ' + p.z,
    )
  }
  for (const post of solarCanopy.posts) assert.ok(solids.every((s) => distance(s, post) > post.r + s.r))
})
