import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { adelfasEntry } from '../src/arcada/entry.ts'
import { Collision, type Disc } from '../src/game/collision.ts'
import { adelfasSolids } from '../src/trees/adelfas.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const model = { shell: new Batch(), glass: new Batch(), fine: new Batch() }
const solids: Disc[] = []
adelfasEntry(model, streets, solids)

test('the Calle 17 gate closes both gaps to the hedge while keeping the opening and pavement clear', () => {
  assert.equal(solids.length, 70)
  const collision = new Collision(streets)
  collision.add(solids)
  collision.add(adelfasSolids())
  function blocked(x: number, z: number) {
    return !!collision.test(x, z, 0.31, false)
  }
  for (let i = 0; i <= 100; i++) {
    const t = i / 100
    for (const z of [782, 782.62, 783.4]) assert.ok(!blocked(-1424 - 10 * t, z))
    assert.ok(!blocked(-1425.65, 775 + 13 * t))
    for (const [a, b] of [
      [775.42, 781.11],
      [784.19, 787.62],
    ]) {
      assert.ok(blocked(-1426.42, a + (b - a) * t))
      assert.ok(blocked(-1426.42 - 1.5 * t, a < 780 ? a : b))
    }
    for (const side of [-1, 1]) assert.ok(blocked(-1426.6 - 1.15 * t, 782.65 + side * (1.35 + 0.45 * t)))
  }
  for (const p of solids) assert.ok(Math.hypot(p.x + 1425.098, p.z - 783.393) > p.r + 0.6)
})

test('the gate uses the shared batches and stays on the private side of the pavement', () => {
  assert.equal(model.glass.count, 0)
  // Initial frame used 248 shell and 128 trim triangles, before the fittings.
  assert.ok(model.shell.count > 0 && model.shell.count <= 248 + 140)
  assert.ok(model.fine.count > 0 && model.fine.count <= 128 + 175)
  const hit = { kind: 0 }
  for (const batch of [model.shell, model.fine]) {
    const geom = batch.build()
    const pos = geom.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i)
      const rise = pos.getY(i) - streets.index!.sample(x, z, hit)
      assert.equal(hit.kind, 0)
      // Preserve the extents of the original cap, rails and intercom.
      assert.ok(x <= -1426.1269 && x >= -1427.8501)
      assert.ok(z >= 775.2699 && z <= 787.7701 && (z < 781.5 || z > 783.8))
      assert.ok(rise > -0.25 && rise < 2.1)
    }
  }
})

test('the pier caps slope to the drip and the street fittings sit outside the render', () => {
  const m = { shell: new Batch(), glass: new Batch(), fine: new Batch() }
  adelfasEntry(m, streets, [])
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const wall = new Mesh(m.shell.build(), material)
  const trim = new Mesh(m.fine.build(), material)
  const x = -1426.42,
    y = streets.surface(x, 782.65)
  for (const z of [781.11, 784.19]) {
    const top = (d: number) =>
      new Raycaster(new Vector3(x + d, y + 3, z), new Vector3(0, -1, 0)).intersectObject(wall)[0].point.y - y
    assert.ok(Math.abs(top(0) - 2.025) < 0.001)
    assert.ok(top(0.25) < top(0) - 0.02 && top(0.25) > 1.977)
  }
  const front = (z: number, h: number) =>
    new Raycaster(new Vector3(x + 1, y + h, z), new Vector3(-1, 0, 0), 0, 1).intersectObjects([wall, trim])[0]
  // Probe the folded flap and slot, meter door and intercom rain hood.
  const flap = front(779.2925, 0.81)
  assert.equal(flap.object, trim)
  assert.ok(flap.distance < front(779.2925, 0.785).distance)
  assert.ok(front(786.43, 0.68).distance < front(786.9, 0.68).distance)
  const hood = front(781.11, 1.538)
  assert.equal(hood.object, trim)
  assert.ok(hood.distance < front(781.11, 1.45).distance)
  wall.geometry.dispose()
  trim.geometry.dispose()
  material.dispose()
})
