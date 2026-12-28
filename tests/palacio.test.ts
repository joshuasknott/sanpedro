import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Triangle, Vector3 } from 'three'
import { palacio } from '../src/estates/palacio.ts'
import { Collision } from '../src/game/collision.ts'
import { centroid, edges } from '../src/math.ts'
import { at, plan, type Side } from '../src/villas/plan.ts'
import { Batch, colorMaterial } from '../src/world/batch.ts'
import { addressRooms, lampUV } from '../src/world/windows.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const [floors, style, ...p] = streets.data.buildings.find((b) => b[2] === -1447.15 && b[3] === 1161.15)!
const grade: number[] = []
let area = 0
edges(p, (x, z, a, b) => {
  grade.push(streets.height(x, z))
  area += (z * a - x * b) / 2
})
const low = Math.min(...grade)
const v = plan(
  { ...centroid(p), p, area, floors, style, base: low + 0.43 * (Math.max(...grade) - low) + 0.12 },
  streets,
)
const stone = new Batch(),
  atlas = new Batch(),
  trim = new Batch()
const sides: Side[] = []
for (const tier of v.tiers!)
  for (const s of tier.sides) {
    if (palacio(v, s, stone, atlas)) sides.push(s)
  }
const near = v.tiers!.flatMap((t) => t.sides.filter((s) => palacio(v, s, trim)))
const material = colorMaterial()
const shell = new Mesh(stone.build(), material),
  glass = new Mesh(atlas.build(), material),
  fine = new Mesh(trim.build(), material)
addressRooms(glass.geometry)
const [east, garden] = sides
function aim(s: Side, u: number, h: number) {
  const origin = new Vector3(...at(s, u, v.base + h, 2))
  return new Raycaster(origin, new Vector3(s.uz, 0, -s.ux), 0, 3).intersectObjects([shell, glass, fine])[0]
}

test('only the two lower entrances change, with no upper or adjacent wall selected', () => {
  assert.equal(v.area.toFixed(2), '1196.13')
  assert.deepEqual(
    sides.map((s) => s.id),
    [26, 34],
  )
  assert.deepEqual(near, sides)
  assert.ok(sides.every((s) => v.sides.includes(s) && s !== v.entry))
  assert.equal(palacio({ ...v, p: [-1447.15, 1161.2] }, garden, new Batch()), false)
  assert.equal(v.entry.id, 14)
  assert.deepEqual(
    v.tiers!.map((t) => t.start),
    [0, 1, 1],
  )
})

test('both approaches meet recessed leaves and a pair of glazed sidelights with no holes', () => {
  for (const [s, u, back, rise] of [
    [east, 4.2, 0.59, 0.335],
    [garden, 3.35, 0.83, 0.58],
  ] as const) {
    for (const sign of [-1, 1]) {
      const leaf = aim(s, u + sign * 0.43, rise + 1)
      assert.ok(leaf.object === shell && Math.abs(leaf.distance - 2 - back + 0.035) < 0.001)
      const pull = aim(s, u + sign * 0.119, rise + 1)
      assert.ok(pull.object === fine && pull.distance < leaf.distance - 0.15)
      const pane = aim(s, u + sign * 1.36, rise + 1)
      assert.ok(pane.object === glass && Math.abs(pane.distance - 2 - back + 0.022) < 0.001)
    }
    const [x, , z] = at(s, u, 0, 0.19)
    const step = v.base + rise - streets.surface(x, z)
    assert.ok(step > 0.06 && step < 0.15)
    for (let k = 0; k < 75; k++) {
      for (const h of [0.15, 0.48, 1.62, 2.76, 3.08, 3.33]) assert.ok(aim(s, ((k + 0.5) * s.w) / 75, h))
    }
  }
})

test('the garden entrance faces the rill and leaves a crosswalk below the canopy', () => {
  const collision = new Collision(streets)
  const point = ([x, z]: number[]) => [
    (x - garden.x) * garden.ux + (z - garden.z) * garden.uz,
    (z - garden.z) * garden.ux - (x - garden.x) * garden.uz,
  ]
  const [a, b] = [
    [-1417.86, 1149.93],
    [-1414.21, 1150.36],
  ].map(point)
  assert.ok(Math.abs((a[0] + b[0]) / 2 - 3.35) < 0.01)
  const boundary = Math.min(a[1], b[1]) - 0.34
  for (const mesh of [shell, glass, fine]) {
    const pos = mesh.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const [u, d] = point([pos.getX(i), pos.getZ(i)])
      if (u < 0 || u > garden.w || pos.getY(i) > v.base + 2.7) continue
      assert.ok(boundary - d > 1.45)
    }
  }
  for (let i = 0; i <= 55; i++) {
    const [x, , z] = at(garden, 0.5 + i * 0.1, 0, 0.89)
    assert.ok(!collision.test(x, z, 0.31))
    const y = streets.surface(x, z)
    const ray = new Raycaster(new Vector3(x, y, z), new Vector3(0, 1, 0), 0, 2.2)
    assert.equal(ray.intersectObjects([shell, fine]).length, 0)
  }
})

test('both entrances share bounded villa batches, room addresses and the night lighting mask', () => {
  const triangles = (mesh: Mesh) => mesh.geometry.index!.count / 3
  assert.ok(triangles(shell) + triangles(glass) <= 260)
  assert.ok(triangles(fine) <= 520)
  const { roomAddress, wallRise, uv } = glass.geometry.attributes
  assert.equal(roomAddress.count, 32)
  let halls = 0
  for (let i = 0; i < uv.count; i += 4) {
    if (uv.getY(i) === 36 * 16) halls++
    assert.ok(wallRise.getX(i) > 0)
  }
  assert.equal(halls, 4)
  const lights = fine.geometry.attributes.uv
  assert.equal(
    Array.from({ length: lights.count }, (_, i) => lights.getX(i)).filter((x) => x === lampUV).length,
    32,
  )
  for (const mesh of [shell, glass, fine]) {
    const g = mesh.geometry,
      p = g.attributes.position,
      ix = g.index!
    const t = new Triangle()
    for (let i = 0; i < ix.count; i += 3) {
      t.setFromAttributeAndIndices(p, ix.getX(i), ix.getX(i + 1), ix.getX(i + 2))
      assert.ok(t.getArea() > 0.0001)
    }
  }
})
