import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferGeometry, Float32BufferAttribute, Group, Mesh, NormalBlending } from 'three'
import { deck, island, mainPool, pockets, smallPool } from '../src/azahar/basins.ts'
import { gardenBounce, groundLights, lights } from '../src/azahar/garden-lights.ts'
import { gardenFloor } from '../src/azahar/floor.ts'
import { porch } from '../src/azahar/roofs.ts'
import { seating } from '../src/azahar/seating.ts'
import { emitBulb, emitContact, emitSpill, emitStrip, wash } from '../src/azahar/shade.ts'
import { frame, Site } from '../src/heritage/site.ts'
import { inside } from '../src/math.ts'
import { angle, east, gardenPlot, level, south, walls, world } from '../src/azahar/site.ts'
import { terrace } from '../src/azahar/terrace.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets, town } from './fixture.ts'

test('furniture contact fades on the receiving floor, clear of pools, planters and deck edges', () => {
  const site = new Site(loadStreets(), [], 'shade', east, south, 50, angle)
  const y = level - site.root.position.y
  seating(site, y)
  assert.ok(site.veil.count + site.main.count + site.fine.count + site.stone.count < 5000)
  terrace(site, y, new Batch())
  assert.ok(site.veil.count < 550)
  const { position: p, uv } = site.veil.build().attributes
  const levels = new Set<number>()
  for (let i = 0; i < p.count; i += 4) {
    const profile = Math.floor(uv.getX(i) / 2)
    if (profile !== 1) continue
    const floor = Math.round((p.getY(i) - y - 0.004) * 1000)
    levels.add(floor)
    for (let j = 0; j < 4; j++) {
      const a = i + j,
        b = i + ((j + 1) % 4)
      assert.ok(Math.abs(p.getY(a) - y - floor / 1000 - 0.004) < 0.0001)
      const n = Math.ceil(Math.hypot(p.getX(a) - p.getX(b), p.getZ(a) - p.getZ(b)) / 0.05)
      for (let k = 0; k < n; k++) {
        const x = p.getX(a) + ((p.getX(b) - p.getX(a)) * k) / n,
          z = p.getZ(a) + ((p.getZ(b) - p.getZ(a)) * k) / n
        if (floor < 0) {
          assert.ok(!inside(x, z, deck))
          assert.ok(Math.abs(site.ground(x, z) - y - floor / 1000) < 0.001)
        } else if (floor === 0) {
          assert.ok(inside(x, z, deck) && !inside(x, z, mainPool) && !inside(x, z, smallPool), x + ', ' + z)
          for (const bed of pockets) assert.ok(Math.hypot(x - bed.x, z - bed.z) > bed.r)
        } else if (floor === 35) {
          assert.ok(x >= -21.02 && x <= -7.68 && z >= 9.65 && z <= 13.93)
        } else {
          const west = x >= -33.38 && x <= -28.29 && z >= 4.98 && z <= 10.95
          assert.ok(west || (x >= (z < 13.89 ? -15.63 : -7.68) && x <= -0.04 && z >= 9.76 && z <= 21.05))
        }
      }
    }
  }
  assert.deepEqual(levels, new Set([-123, 0, 35, 3550]))
})

test('beams, contacts, spills, bulbs and linear fittings retain their profile and gain in a single packed pass', () => {
  const site = new Site(town([]), [], 'veil', 0, 0, 20)
  const p = frame(0, 0, 0)
  site.veil.quad(p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0), 0xffc067)
  emitContact(site, p, 1.8, 0.9, 0.29)
  emitSpill(site, p(1, 0, 0), p(2, 0, 0), p(2, 1, 0), p(1, 1, 0), 0xffcf81, 1.4)
  emitBulb(site, 0, 0, 1, 0.62)
  emitStrip(site, p(0, 0, 0), p(3, 0, 0), p(3, 0.072, 0), p(0, 0.072, 0), 2.6)
  const near = new Group(),
    material = wash()
  const mesh = site.veil.addTo(near, material, false, false)!
  assert.equal(near.children.length, 1)
  assert.ok(material.transparent && material.forceSinglePass && material.premultipliedAlpha && !material.depthWrite)
  assert.equal(material.blending, NormalBlending)
  const uv = mesh.geometry.attributes.uv
  for (const [i, gain] of [1, 0.29, 1.4, 0.62, 2.6].entries()) {
    for (let j = 0; j < 4; j++) {
      const k = i * 4 + j
      assert.equal(Math.floor(uv.getX(k) / 2), i)
      const v = j < 2 ? (i === 0 ? 0 : -gain) : gain
      assert.ok(Math.abs(uv.getY(k) - v) < 1e-6)
    }
  }
  mesh.geometry.dispose()
  material.dispose()
})

test('garden uplights sit on the turf outside pedestrian routes, pools and the drive', () => {
  const streets = loadStreets()
  const site = new Site(streets, [], 'garden', east, south, 54, angle)
  groundLights(site)
  const { position, uv } = site.veil.build().attributes
  assert.equal(position.count, lights.length * 8)
  const footprint = walls.flat()
  for (const [i, [x, z]] of lights.entries()) {
    const p = world(x, z)
    const at = x + ', ' + z
    assert.ok(gardenPlot(p.x, p.z), at)
    assert.equal(gardenFloor(p.x, p.z, streets), undefined, at)
    assert.ok(!inside(x, z, deck) && !inside(x, z, footprint), at)
    assert.ok(z < -2.4 || z > 24.8 || x < 0 || x > 1.72, at)
    const j = i * 8
    assert.equal(uv.getX(j), 6)
    assert.ok(Math.abs(uv.getY(j) + 0.62) < 1e-6)
    assert.ok(Math.abs((position.getY(j) + position.getY(j + 2)) / 2 - site.ground(x, z) - 0.273) < 1e-5)
    for (let k = j + 4; k < j + 8; k++) {
      assert.equal(Math.floor(uv.getX(k) / 2), 2)
      assert.ok(Math.abs(position.getY(k) - site.ground(position.getX(k), position.getZ(k)) - 0.011) < 0.0001)
    }
  }
})

test('the sconces light both entry pots but stop at the wall and the drive', () => {
  const g = new BufferGeometry()
  const samples = [-1, 1].flatMap((sign) => [
    porch(sign * 1.66, 0.55, 0.91),
    porch(sign * 1.66, 0.55, 4.3),
    porch(sign * 1.66, 0.55, -0.1),
    porch(sign * 1.66, 0.55, 5.4),
    porch(sign * 1.66, 5, 0.91),
  ])
  g.setAttribute('position', new Float32BufferAttribute(samples.flat(), 3))
  const mesh = gardenBounce(new Mesh(g), 0)
  const gain = g.attributes.gardenLight
  for (const i of [0, 5]) {
    assert.ok(gain.getX(i) > 0.4 && gain.getX(i) > gain.getX(i + 1) && gain.getX(i + 1) > 0)
    for (const j of [2, 3, 4]) assert.equal(gain.getX(i + j), 0)
  }
  g.dispose()
  mesh.material.dispose()
})

test('the picture window lights its border without reaching the road, the drive or the room', () => {
  const g = new BufferGeometry()
  const samples = [
    [-4.22, 1.15, -0.67],
    [-4.22, 1.15, -1.88],
    [-4.22, 1.15, -3.15],
    [-4.22, 1.15, 0.4],
    [5.1, 1.15, -1],
  ]
  g.setAttribute('position', new Float32BufferAttribute(samples.flat(), 3))
  const mesh = gardenBounce(new Mesh(g), 0)
  const gain = g.attributes.gardenLight
  assert.ok(gain.getX(0) > 0.6 && gain.getX(0) > gain.getX(1) && gain.getX(1) > 0)
  for (const i of [2, 3, 4]) assert.equal(gain.getX(i), 0)
  g.dispose()
  mesh.material.dispose()
})

test('the concealed uplight fades up the palm trunks, with one normalised byte per vertex', () => {
  const g = new BufferGeometry()
  g.setAttribute(
    'position',
    new Float32BufferAttribute(
      [island.x, 2, island.z, island.x, 4, island.z, island.x, 10, island.z, -25, 4, 6],
      3,
    ),
  )
  const mesh = new Mesh(g)
  assert.equal(gardenBounce(mesh, 2), mesh)
  const gain = g.attributes.gardenLight
  assert.ok(gain.normalized && gain.array.byteLength === 4)
  assert.ok(gain.getX(0) > gain.getX(1) && gain.getX(1) > gain.getX(2) && gain.getX(2) > 0)
  assert.equal(gain.getX(3), 0)
  g.dispose()
  mesh.material.dispose()
})
