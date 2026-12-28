import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { drive } from '../src/azahar/drive.ts'
import { contactHeight, gardenFloor, pavedDrive } from '../src/azahar/floor.ts'
import { angle, east, level, south, world } from '../src/azahar/site.ts'
import { Site } from '../src/heritage/site.ts'
import { Footfalls } from '../src/sound/foley.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets, town } from './fixture.ts'

test('the Calle 16 rim belongs to the setts right up to the turf seam', () => {
  const streets = loadStreets()
  for (const [inset, rise] of [
    [-0.001, 0],
    [0, 0.05476],
    [0.092, 0.04588],
    [0.184, 0.037],
    [1, 0.037],
  ]) {
    const { x, z } = world(-26.2, -8.8 + inset)
    assert.equal(pavedDrive(x, z), inset >= 0)
    assert.ok(Math.abs(contactHeight(streets, x, z) - streets.surface(x, z) - rise) < 1e-6)
    // Walk along the sloping seam until a foot lands exactly on this point.
    const steps = new Footfalls()
    let foot
    for (let i = -3; i <= 0; i++) {
      foot = steps.update({
        ...world(-26.2 + i * 0.2, -8.8 + i * 0.02 + inset),
        walking: true,
        speed: 2,
        time: (i + 3) * 0.1,
        relocation: 0,
        deck: undefined,
        streets,
      })
    }
    assert.ok(foot && typeof foot === 'object')
    assert.equal(foot.surface, inset >= 0 ? 'setts' : 'ground')
  }
})

test('both border courses match the rendered triangles where the eastern apron drops', () => {
  // A flat base isolates the sett profile from the terrain triangulation.
  const streets = town([])
  streets.surface = () => level
  const site = new Site(streets, [], 'court', east, south, 54, angle)
  const stone = new Batch()
  drive(site, 0, stone, new Batch())
  const mesh = new Mesh(stone.build(), new MeshBasicMaterial({ side: DoubleSide }))
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  for (const u of [3.1, 3.35, 3.49, 3.57]) {
    for (const v of [
      -9.26 + 0.001,
      -9.26 + 0.092,
      -9.26 + 0.184,
      -6,
      -2.41 - 0.184,
      -2.41 - 0.092,
      -2.41 - 0.001,
    ]) {
      ray.ray.origin.set(u, 1, v)
      const [hit] = ray.intersectObject(mesh)
      const p = world(u, v)
      const floor = gardenFloor(p.x, p.z, streets)
      assert.ok(hit && floor?.sound === 'setts')
      assert.ok(Math.abs(floor.y - level - hit.point.y) < 1e-5, [u, v].join(','))
    }
  }
  mesh.geometry.dispose()
  mesh.material.dispose()
})
