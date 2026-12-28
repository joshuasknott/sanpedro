import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { centroid, edges } from '../src/math.ts'
import { at, plan, roofPitch } from '../src/villas/plan.ts'
import { roof } from '../src/villas/roof.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const [floors, style, ...p] = streets.data.buildings.find((b) => b[2] === -1634.25 && b[3] === 1183.15)!
let area = 0
edges(p, (x, z, u, w) => (area += (z * u - x * w) * 0.5))
const v = plan({ ...centroid(p), p, floors, style, area, base: streets.height(p[0], p[1]) }, streets)
const original = structuredClone(v.tiers)
const solid = new Batch(),
  tiles = new Batch()
roof(v, solid, tiles)
const shell = new Mesh(solid.build()),
  clay = new Mesh(tiles.build())

function height(mesh: Mesh, x: number, z: number) {
  const ray = new Raycaster(new Vector3(x, v.top + 5, z), new Vector3(0, -1, 0))
  return ray.intersectObject(mesh)[0]?.point.y ?? -Infinity
}

test('the two Calle 4C wings have shallow hips, retaining the two lower pool terraces and upper east eave', () => {
  assert.deepEqual(v.tiers, original)
  const ledge = v.base + v.floor
  // Both western ends, both inner slivers along the pool, and both street ends.
  for (const [x, z] of [
    [-1630.59, 1185.25],
    [-1621.96, 1207.22],
    [-1625.51, 1187.24],
    [-1618.55, 1202.23],
    [-1613.47, 1179.6],
    [-1605.42, 1200.08],
  ]) {
    const rise = height(clay, x, z) - ledge
    assert.ok(rise > 0.1 && rise < 0.9, 'wing at ' + [x, z])
  }
  for (const [x, z] of [
    [-1620.22, 1189.78],
    [-1617.29, 1197.22],
  ]) {
    assert.equal(height(clay, x, z), -Infinity)
    assert.ok(Math.abs(height(shell, x, z) - ledge) < 0.001)
  }
  // No notch in the east hip. The entrance also needs a closed underside.
  const x = -1606.65,
    z = 1188.75
  assert.ok(height(clay, x, z) > v.top + 0.5)
  const up = new Raycaster(new Vector3(x, ledge + 1, z), new Vector3(0, 1, 0))
  assert.ok(up.intersectObject(shell)[0]?.point.y > v.top - 0.5)
  const triangles = (shell.geometry.index!.count + clay.geometry.index!.count) / 3
  assert.ok(triangles < 1100)
})

test('six collectors share the southern tile pitch and all three pale vents rise above the tiles', () => {
  const edge = v.tiers![1].sides[8]
  // Read the panels from the finished mesh rather than the fitting table.
  const { position, color } = shell.geometry.attributes
  const glass: number[] = []
  for (let i = 0; i < position.count; i++) {
    if (color.getZ(i) > color.getY(i) && color.getY(i) > color.getX(i) && color.getZ(i) < 0.12) glass.push(i)
  }
  assert.equal(glass.length, 6 * 4)
  for (const i of glass) {
    const x = position.getX(i),
      z = position.getZ(i)
    const tile = height(clay, x, z)
    const run = (x - edge.x) * edge.uz - (z - edge.z) * edge.ux
    assert.ok(Math.abs(tile - v.top - roofPitch(v) * run) < 0.001)
    assert.ok(Math.abs(position.getY(i) - tile - 0.105) < 0.001)
  }
  for (let i = 0; i < 6; i++) {
    const [x, , z] = at(edge, 2.755 + i * 1.05, 0, -1.085)
    assert.ok(Math.abs(height(shell, x, z) - height(clay, x, z) - 0.105) < 0.001)
  }
  for (const [x, z] of [
    [-1617.39, 1182.88],
    [-1610.09, 1193.78],
    [-1609.67, 1194.98],
  ]) {
    const tile = height(clay, x, z)
    assert.ok(tile > v.top && height(shell, x, z) - tile > 0.45)
  }
})
