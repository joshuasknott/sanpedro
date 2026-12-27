import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { pins, tees } from '../src/golf/survey.ts'
import { createTurf } from '../src/golf/turf.ts'
import { createLie } from '../src/links/lie.ts'
import type { Assets } from '../src/world/assets.ts'
import { data, loadStreets } from './fixture.ts'

const streets = loadStreets()
const fairways = new Uint8Array(data('fairways.bin')).buffer
const sample = createLie(fairways, streets)
// CPU geometry only. Textures are not read until a shader is compiled.
const { root } = createTurf({ fairways, textures: {} } as Assets)
const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))

function checkRay(x: number, z: number) {
  ray.ray.origin.set(x, 200, z)
  const [hit] = ray.intersectObjects<Mesh>(root.children, false)
  assert.ok(hit?.face, `missing turf at ${x}, ${z}`)
  const lie = sample(x, z)
  assert.ok(Math.abs(lie.y - hit.point.y) < 1e-7)
  assert.equal(lie.kind, hit.object.geometry.getAttribute('site').getX(hit.face.a))
  return lie
}

test('South hole starts, marker pairs and cups match the visible turf and physical gradients', () => {
  for (const hole of [2, 9, 14, 11]) {
    const [x, z, , , , tx, tz] = pins.find((p) => p[2] === 0 && p[3] === hole)!
    const distance = ([u, v]: number[]) => Math.hypot(u - tx, v - tz)
    const [mx, mz, angle, width] = tees.toSorted((a, b) => distance(a) - distance(b))[0]
    assert.equal(checkRay(tx, tz).kind, 2)
    for (const side of [-width, width]) {
      assert.equal(checkRay(mx + side * Math.sin(angle), mz - side * Math.cos(angle)).kind, 2)
    }
    const pin = checkRay(x, z)
    assert.equal(pin.kind, 3)
    const dx = (checkRay(x + 0.25, z).y - checkRay(x - 0.25, z).y) / 0.5
    const dz = (checkRay(x, z + 0.25).y - checkRay(x, z - 0.25).y) / 0.5
    assert.ok(Math.abs(pin.dx - dx) < 1e-7 && Math.abs(pin.dz - dz) < 1e-7)
  }
})

test('the 11th bunker rises 135 mm from sand floor to rim relative to the base mesh', () => {
  // Survey vertices (cm) are stored as float32 in the renderer.
  for (const [x, z, kind, lift] of [
    [-1510.88, 2059.84, 5, 0.012],
    [-1510.02, 2060.18, 5, 0.147],
    [-1511.56, 2062.21, 6, 0.147],
  ]) {
    const u = Math.fround(x),
      v = Math.fround(z)
    const lie = sample(u, v)
    assert.equal(lie.kind, kind)
    assert.ok(Math.abs(lie.y - streets.surface(u, v) - lift) < 0.0011)
  }
  // The outer lip and rough share XZ but differ in height by 20 mm here.
  const edge = sample(-1440, Math.fround(2011.67))
  assert.equal(edge.kind, 6)
  assert.ok(Math.abs(edge.y - 3.858118) < 1e-6)
})

test('tile seams and snapped slivers select the uppermost rendered triangle', () => {
  for (const x of [-1600.001, -1600, -1599.999]) checkRay(x, 1656)
  assert.equal(checkRay(-1760.04, 1380.07328).kind, 6)
})

test('all ten site types match triangle interiors across the course', () => {
  const kinds = new Set<number>()
  for (const mesh of root.children) {
    assert.ok(mesh instanceof Mesh)
    const geo = mesh.geometry,
      p = geo.getAttribute('position'),
      site = geo.getAttribute('site')
    const ids = geo.index!.array
    for (let i = 0; i < ids.length; i += 3) {
      const a = ids[i],
        b = ids[i + 1],
        c = ids[i + 2]
      const x = (p.getX(a) + p.getX(b) + p.getX(c)) / 3
      const z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3
      const y = (p.getY(a) + p.getY(b) + p.getY(c)) / 3
      const lie = sample(x, z)
      kinds.add(lie.kind)
      assert.ok(Number.isFinite(lie.dx) && Number.isFinite(lie.dz))
      // A few sub-centimetre slivers overlap after survey rounding.
      if (lie.kind !== site.getX(a) || Math.abs(lie.y - y) > 1e-7) checkRay(x, z)
    }
  }
  assert.deepEqual(kinds, new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]))
})

test('outside golf coverage use the actual street surface', () => {
  const lie = sample(0, 0)
  assert.equal(lie.kind, -1)
  assert.equal(lie.y, streets.surface(0, 0))
  assert.equal(lie.dx, (streets.surface(0.25, 0) - streets.surface(-0.25, 0)) / 0.5)
  assert.equal(lie.dz, (streets.surface(0, 0.25) - streets.surface(0, -0.25)) / 0.5)
})
