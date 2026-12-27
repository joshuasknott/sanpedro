import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Texture, Vector3 } from 'three'
import { loadMap } from '../scripts/map/placements.ts'
import { contactHeight } from '../src/azahar/floor.ts'
import { SurfaceIndex } from '../src/world/surface.ts'
import { walk } from '../src/game/paths/index.ts'
import { clamp } from '../src/math.ts'
import { createClearing } from '../src/mouth/clearing.ts'
import { clearingCars } from '../src/mouth/parking.ts'
import { bounds, type Disc } from '../src/traffic/vehicles.ts'
import type { Assets } from '../src/world/assets.ts'

test('east bank parking leaves the approach and beach walk clear', () => {
  assert.equal(clearingCars.length, 7)
  const parked: Disc[] = []
  for (const car of clearingCars) {
    const { dx, dz } = car.pose
    assert.ok(Math.abs(Math.hypot(dx, dz) - 1) < 1e-6)
    const body: Disc[] = []
    bounds(body, 0, car)
    for (const p of body) {
      for (const q of parked) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > p.r + q.r + 0.35)
      for (let i = 1; i < walk.length; i++) {
        const a = walk[i - 1],
          b = walk[i]
        const u = b.x - a.x,
          v = b.z - a.z
        const t = clamp(((p.x - a.x) * u + (p.z - a.z) * v) / (u * u + v * v))
        assert.ok(Math.hypot(p.x - a.x - t * u, p.z - a.z - t * v) > p.r + 2.5)
      }
    }
    parked.push(...body)
  }
})

test('one local gravel mesh spans the asphalt cap and hugs the ground under parked cars', () => {
  const { streets, ground } = loadMap()
  const { root, solids, update } = createClearing({ streets, ground, textures: { sand: new Texture() } } as Assets)
  assert.equal(root.children.length, 1)
  assert.equal(solids.length, 0)
  const mesh = root.children[0]
  assert.ok(mesh instanceof Mesh)
  const ray = new Raycaster(new Vector3(0, 10, 0), new Vector3(0, -1, 0))
  function level(x: number, z: number) {
    ray.ray.origin.set(x, 10, z)
    const hit = ray.intersectObject(mesh)[0]
    assert.ok(hit)
    return hit.point.y
  }
  for (const {
    pose: { x, z },
  } of clearingCars) {
    assert.ok(Math.abs(level(x, z) - streets.surface(x, z)) < 0.006)
  }
  // The camera and feet use contactHeight, the tyres sample the index.
  // Span the cap from shoulder to shoulder including both wheel lines.
  const hit = { kind: 0 }
  for (const x of [-1528.45, -1527.96, -1527.2, -1526.44, -1525, -1523.7]) {
    let previous = streets.surface(x, 2048.95)
    for (let i = 0; i <= 80; i++) {
      const z = 2049 + i * 0.05
      const y = streets.index!.sample(x, z, hit)
      assert.equal(contactHeight(streets, x, z), y)
      assert.ok(Math.abs(level(x, z) - y - 0.004) < 0.0001)
      assert.ok(Math.abs(y - previous) < 0.006)
      previous = y
    }
  }
  // Remove survey relief to check the actual 135 mm rise. Preserve
  // asphalt before the ramp and the path on the far side of the lip.
  const flat = new SurfaceIndex(ground, () => 0)
  for (const [z, lift, kind] of [
    [2048.7, 0, 1],
    [2049.2, 0, 1],
    [2050, 0.0675, 1],
    [2050.9, 0.135, 1],
    [2052.6, 0.135, 5],
  ]) {
    assert.ok(Math.abs(flat.sample(-1527.2, z, hit) - lift) < 0.00001)
    assert.equal(hit.kind, kind)
  }
  update(-1510, 2090, 0, 350, false, 90)
  assert.equal(root.visible, true)
  update(0, 0, 0, 350, false, 90)
  assert.equal(root.visible, false)
})
