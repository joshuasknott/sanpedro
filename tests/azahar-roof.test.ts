import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { house } from '../src/azahar/house.ts'
import { angle, east, south, walls } from '../src/azahar/site.ts'
import { porch, roofs, span } from '../src/azahar/roofs.ts'
import { frame, Site } from '../src/heritage/site.ts'
import { inside } from '../src/math.ts'
import { Batch, colorMaterial } from '../src/world/batch.ts'
import { town } from './fixture.ts'

test('the villa roof closes the two-storey joins and leaves the planted court open', () => {
  const site = new Site(town([]), [], 'roof', east, south, 54, angle)
  house(site, 0, new Batch())
  const mat = colorMaterial()
  const geometry = site.lime.build()
  const mesh = new THREE.Mesh(geometry, mat)
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0))
  const hits = (u: number, v: number) => {
    ray.ray.origin.set(u, 14, v)
    return ray.intersectObject(mesh, false)
  }
  const footprint = walls.flat()
  let n = 0
  for (let i = 0; i < 84; i++)
    for (let j = 0; j < 58; j++) {
      const x = -37.89 + 0.456 * i,
        z = -4.945 + 0.454 * j
      if (!inside(x, z, footprint)) continue
      n++
      assert.ok(
        hits(x, z).some((face) => face.point.y >= 3.53),
        'open to sky at ' + x + ', ' + z,
      )
    }
  assert.ok(n > 2000)
  for (const [x, z] of [
    [-17.84, 3.19],
    [-18.78, 4.74],
    [-16.53, 0.45],
    [-19.54, 1.28],
  ]) {
    assert.ok(
      hits(x, z).some((face) => face.point.y > 6.62),
      'uncovered upper storey at ' + x + ', ' + z,
    )
  }
  for (const [x, z] of [
    [-18.33, -1.41],
    [-18.06, -2.78],
  ])
    assert.equal(hits(x, z).length, 0, 'roof covered the garden well')
  assert.ok(
    hits(-17.94, 5.21).some((face) => face.point.y > 5.2),
    'high end of loggia canopy must reach the return',
  )
  assert.ok(
    hits(-17.94, 5.21).every((face) => face.point.y < 6.01),
    'the loggia is a pitched roof, not a third storey',
  )
  geometry.dispose()
  mat.dispose()
})

test('the portico and pool loggia close the gap between the roof and the timber soffit', () => {
  const site = new Site(town([]), [], 'fascia', east, south, 54, angle)
  roofs(site, 0)
  const mat = colorMaterial()
  const mesh = new THREE.Mesh(site.lime.build(), mat)
  const ray = new THREE.Raycaster()
  for (const [point, half, height, depth] of [
    [porch, 2.02, 4.53, span],
    [frame(-17.93, 13.99, 0), 3.36, 4.09, -8.09],
  ] as const) {
    for (const side of [-1, 1]) {
      for (let i = 1; i <= 12; i++) {
        const d = depth * (i / 13)
        // A view from underneath exposes the narrow band between the
        // vertical fascia and the long beam. It should be finished in lime.
        for (const inset of [0.015, 0.055, 0.18, 0.3]) {
          const p = new THREE.Vector3(...point(side * (half - inset), height - 0.68, d))
          ray.set(p, new THREE.Vector3(0, 1, 0))
          const face = ray.intersectObject(mesh, false)[0]
          assert.ok(
            face && Math.abs(face.point.y - (height - 0.283)) < 0.003,
            'missing white return under the eave at ' + p.toArray(),
          )
        }
        for (const below of [0.018, 0.123, 0.232]) {
          const p = new THREE.Vector3(...point(side * (half + 0.2), height - below, d))
          const q = new THREE.Vector3(...point(side * half, height - below, d))
          ray.set(p, q.clone().sub(p).normalize())
          const hit = ray.intersectObject(mesh, false)[0]
          assert.ok(hit && hit.point.distanceTo(q) < 0.0001, 'open eave at ' + q.toArray())
        }
      }
    }
  }
  mesh.geometry.dispose()
  mat.dispose()
})

test('the entrance has a continuous pitched rake, a projecting grey drip and a sealed wall joint', () => {
  const site = new Site(town([]), [], 'entry', east, south, 54, angle)
  roofs(site, 0)
  const mat = colorMaterial()
  const [lime, cement, timber] = [site.lime, site.main, site.stone].map((b) => new THREE.Mesh(b.build(), mat))
  const meshes = [lime, cement, timber]
  const ray = new THREE.Raycaster()
  const point = (u: number, h: number, d: number) => new THREE.Vector3(...porch(u, h, d))
  const inward = point(0, 0, 0).sub(point(0, 0, 1))
  const up = new THREE.Vector3(0, 1, 0)
  // Sample each side of the mitre and both sides of the five steps.
  for (const side of [-1, 1])
    for (let i = 0; i < 5; i++)
      for (const t of [0.01, 0.5, 0.99]) {
        const u = (side * (i + t) * 2.02) / 5
        const rise = 0.75 * (2.02 - Math.abs(u))
        const drip = 4.4 + rise
        ray.set(point(u, drip + 0.017, span + 1), inward)
        const lip = ray.intersectObjects(meshes, false)[0]
        assert.equal(lip?.object, cement)
        assert.ok(Math.abs(lip.distance - 0.955) < 0.001)
        ray.set(point(u, drip - 0.017, span + 1), inward)
        const face = ray.intersectObjects(meshes, false)[0]
        assert.equal(face?.object, lime)
        assert.ok(Math.abs(face.distance - 1) < 0.001)
        ray.set(point(u, 4, span + 0.022), up)
        assert.ok(Math.abs(ray.intersectObject(cement, false)[0].point.y - drip) < 0.001)
        // The stepped roof and soffit both extend behind the plane of the
        // diagonal wall, including above the two ends of the clerestory.
        ray.set(point(u, 4, -0.025), up)
        const hits = ray.intersectObjects(meshes, false)
        assert.ok(
          hits.some((hit) => hit.object === lime && hit.point.y >= drip + 0.129 && hit.point.y <= drip + 0.231),
        )
        if (Math.abs(u) < 1.44) {
          assert.equal(hits[0].object, timber)
          ray.set(point(u, 4, span - 0.08), up)
          const inner = ray.intersectObjects(meshes, false)[0]
          assert.ok(Math.abs(inner.point.y - (3.93 + rise)) < 0.001)
        }
      }
  for (const m of meshes) m.geometry.dispose()
  mat.dispose()
})
