import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { house } from '../src/azahar/house.ts'
import { angle, east, level, local, south } from '../src/azahar/site.ts'
import { Site } from '../src/heritage/site.ts'
import { Batch, colorMaterial, type V } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const site = new Site(loadStreets(), [], 'west bedroom', east, south, 54, angle)
const glass = new Batch()
const floor = level - site.root.position.y
house(site, floor, glass)
const material = colorMaterial()
const [wall, frame, window, rail, detail] = [site.lime, site.main, site.panels, glass, site.fine].map(
  (batch) => new Mesh(batch.build(), material),
)
function cast([x, h, z]: V, dir: V, ...meshes: Mesh[]) {
  const ray = new Raycaster(new Vector3(x, h + floor, z), new Vector3(...dir).normalize())
  return ray.intersectObjects(meshes)
}

test('the west bedroom has one curtained slider behind the original two ground-floor bays', () => {
  const p = window.geometry.getAttribute('position'),
    uv = window.geometry.getAttribute('uv')
  const openings = []
  for (let i = 0; i < p.count; i += 4) {
    // Garden-facing openings only. The short west return is perpendicular.
    if (p.getX(i) < -28.1 || p.getX(i + 1) > -20.24 || p.getZ(i) < 8 || p.getX(i + 1) - p.getX(i) < 1) continue
    openings.push({
      x: p.getX(i),
      z: p.getZ(i),
      h: p.getY(i) - floor,
      w: p.getX(i + 1) - p.getX(i),
      kind: Math.floor(uv.getX(i) / 2) % 4,
    })
  }
  assert.equal(openings.length, 3)
  const [left, right, upper] = openings.sort((a, b) => a.h - b.h || a.x - b.x)
  assert.ok(Math.abs(left.x + 27.48) < 0.001 && Math.abs(left.w - 2.69) < 0.001)
  assert.ok(Math.abs(right.x + 23.91) < 0.001 && Math.abs(right.w - 3.12) < 0.001)
  for (const bay of [left, right]) {
    assert.ok(Math.abs(bay.h - 0.1) < 0.001)
    assert.ok(Math.abs(bay.z - 10.14) < 0.01)
  }
  assert.ok(Math.abs(upper.h - 3.63) < 0.001)
  assert.ok(Math.abs(upper.w - 4.48) < 0.001)
  assert.ok(Math.abs(left.z - upper.z - 1.38) < 0.005)
  assert.equal(upper.kind, 1)
  for (const x of [-27.11, -25.52, -23.33]) {
    const hits = cast([x, 5.32, 12], [0, 0, -1], wall, window, frame)
    assert.ok(hits[0].object === window && Math.abs(hits[0].point.z - 8.76) < 0.01)
  }
})

test('the stepped coping joins the west terrace and the bedroom hip stops short of the rail', () => {
  const down: V = [0, -1, 0]
  const height = (x: number, z: number) => cast([x, 5.9, z], down, wall)[0].point.y - floor
  for (const x of [-33.08, -30, -23.3, -21.45]) assert.ok(Math.abs(height(x, 10.84) - 4.5) < 0.001)
  for (let i = 0; i < 25; i++) {
    const x = -29.79 + i * 0.26
    assert.ok(Math.abs(height(x, 10.84) - 3.922) < 0.001)
    assert.ok(Math.abs(height(x, 10.37) - 3.55) < 0.001)
  }
  for (const x of [-27.7, -25.6, -23.5, -22]) {
    const hits = cast([x, 5.1, 9.57], [0, 1, 0], wall, frame)
    assert.ok(Math.abs(hits[0].point.y - floor - 6.69) < 0.001)
    assert.equal(cast([x, 5.1, 10.22], [0, 1, 0], wall, frame).length, 0)
  }
  // Check clearance of the chair seats and tabletop above their shared floor.
  for (const [x, z, h] of [
    [-26.58, 9.57, 3.96],
    [-24.48, 9.55, 3.96],
    [-25.54, 9.84, 4.138],
  ]) {
    assert.ok(Math.abs(height(x, z) - 3.55) < 0.001)
    const seat = cast([x, 4.9, z], down, detail)[0]
    assert.ok(Math.abs(seat.point.y - floor - h) < 0.002)
  }
})

test('each poolside sightline crosses one clear guard pane before reaching the chair backs or table', () => {
  const eye = local(-1423.206, 1005.542)
  for (const [x, h, z] of [
    [-26.71, 4.315, 9.35],
    [-24.33, 4.315, 9.34],
    [-25.54, 4.138, 9.84],
  ]) {
    const hits = cast([eye.x, 1.64, eye.z], [x - eye.x, h - 1.64, z - eye.z], rail, wall, detail, frame, window)
    assert.equal(hits.filter((hit) => hit.object === rail).length, 1)
    assert.ok(hits[0].object === rail && Math.abs(hits[0].point.z - 10.83) < 0.001)
    assert.ok(hits[1].object === detail && Math.abs(hits[1].point.z - z) < 0.25)
    assert.ok(hits.some((hit) => hit.object === window && Math.abs(hit.point.z - 8.76) < 0.01))
  }
})
