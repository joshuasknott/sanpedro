import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { house } from '../src/azahar/house.ts'
import { angle, east, south, walls } from '../src/azahar/site.ts'
import { Site } from '../src/heritage/site.ts'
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
