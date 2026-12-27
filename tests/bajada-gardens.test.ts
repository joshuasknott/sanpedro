import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { gardens } from '../src/bajada/gardens.ts'
import { access } from '../src/bajada/sites.ts'
import { Work } from '../src/estates/finishes.ts'
import { shore } from '../src/game/paths/shore.ts'
import { inside } from '../src/math.ts'
import { loadStreets } from './fixture.ts'

test('Calle 6A lawns cover the sand behind the timber rail and leave the walk and pools open', () => {
  const streets = loadStreets()
  const trim = new Work()
  const lawn = gardens(trim, streets.surface)
  assert.ok(lawn.count < 1900 && trim.count < 900)
  const turf = lawn.build()
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0))
  const mesh = new THREE.Mesh(turf, new THREE.MeshBasicMaterial())
  for (const [x, z] of [
    [-550, 1391],
    [-576, 1406],
    [-531, 1384],
  ]) {
    ray.ray.origin.set(x, 12, z)
    const hits = ray.intersectObject(mesh)
    assert.equal(hits.length, 1)
    assert.ok(hits[0].point.y > streets.surface(x, z))
  }

  const nearby = (p: number[]) => Math.hypot(p[0] + 550, p[1] - 1391) < 70
  const pools = streets.data.pools.filter(nearby)
  assert.equal(pools.length, 2)
  const buildings = streets.data.buildings.map((b) => b.slice(2)).filter(nearby)
  const base = access.at(0)
  const route = shore[0]
  const walk = []
  for (let i = 2; i < route.length; i += 2) {
    const at = (j: number) => new THREE.Vector3(route[j], 0, route[j + 1])
    walk.push(new THREE.Line3(at(i - 2), at(i)))
  }
  const point = new THREE.Vector3(),
    foot = new THREE.Vector3()
  for (const g of [turf, trim.build()]) {
    for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite))
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i)
      const side = (z - base.z) * access.ux - (x - base.x) * access.uz
      assert.ok(side >= 6.4 || side <= -6.16)
      point.set(x, 0, z)
      assert.ok(walk.every((segment) => segment.closestPointToPoint(point, true, foot).distanceTo(point) > 1.15))
      assert.ok(!pools.some((poly) => inside(x, z, poly)))
      assert.ok(!buildings.some((poly) => inside(x, z, poly)))
    }
  }
  // Check triangle interiors as well as corners on the sloping beach.
  const p = turf.attributes.position
  const indices = turf.index!.array
  for (let i = 0; i < indices.length; i += 3) {
    const center = (get: (j: number) => number) => (get(indices[i]) + get(indices[i + 1]) + get(indices[i + 2])) / 3
    const x = center((j) => p.getX(j)),
      z = center((j) => p.getZ(j))
    const height = center((j) => p.getY(j)) - streets.surface(x, z)
    assert.ok(height > 0.01 && height < 1, 'lawn surface at ' + x + ',' + z)
  }
})
