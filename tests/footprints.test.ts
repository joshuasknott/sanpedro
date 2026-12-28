import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Vector3 } from 'three'
import { access } from '../src/coast/access.ts'
import { Model, Site, Strand } from '../src/coast/model.ts'
import { createWalker } from '../src/walker/index.ts'
import { footprints } from '../src/walker/footprints.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const state = () => ({ streets, active: true, walking: true, time: 0, relocation: 0 })

test('warming the sand shader once leaves the beach and the first-person rig empty until a step', () => {
  const game = state()
  const { root, tracks, update, prepareTracks } = createWalker(game)
  root.visible = false
  prepareTracks()
  const { map } = tracks.material
  const colours = tracks.geometry.getAttribute('color')
  assert.ok(map?.image)
  assert.equal(colours.itemSize, 4)
  assert.equal(tracks.visible, false)
  assert.equal(tracks.geometry.drawRange.count, 0)
  prepareTracks()
  for (let i = 0; i <= 60; ++i) {
    game.time = i / 60
    const z = 2110 - 2.3 * game.time
    root.position.set(-1440, streets.surface(-1440, z), z)
    update(1 / 60, 2.3, 0, streets.surface)
  }
  assert.ok(tracks.visible)
  assert.equal(tracks.material.map, map)
  assert.equal(tracks.geometry.getAttribute('color'), colours)
  assert.equal(root.children.length, 0)
})

function walk(speed: number, fps: number, visible: boolean) {
  const game = state()
  const { root, tracks, update } = createWalker(game)
  root.visible = visible
  for (let frame = 0; frame <= 2 * fps; frame++) {
    game.time = frame / fps
    const z = 2110 - speed * game.time
    root.position.set(-1440, streets.surface(-1440, z), z)
    update(1 / fps, speed, 0, streets.surface)
  }
  assert.equal(root.children.length, visible ? 2 : 0)
  assert.ok(tracks.visible)
  const { geometry } = tracks
  const p = geometry.getAttribute('position')
  const n = geometry.drawRange.count / 48
  const spacing = Math.abs(speed) === 5.6 ? 1.43 : 0.865
  assert.ok(Math.abs(n - (2 * Math.abs(speed)) / spacing) < 1)
  for (let i = 0; i < 15 * n; i++) {
    const y = streets.surface(p.getX(i), p.getZ(i))
    assert.ok(Math.abs(p.getY(i) - y - 0.0015) < 0.0001)
    if (i % 15 !== 7 || i < 15) continue
    assert.ok((p.getX(i) + 1440) * (p.getX(i - 15) + 1440) < 0)
    assert.ok(Math.abs((p.getZ(i - 15) - p.getZ(i)) * Math.sign(speed) - spacing) < 0.02)
  }
  return { game, root, tracks, update }
}

test('Guadalmina steps follow the rig on sloping sand in both cameras, including reverse', () => {
  for (const speed of [2.3, -2.3, 5.6]) {
    for (const fps of [15, 60, 120]) walk(speed, fps, false)
  }
  const visible = walk(2.3, 60, true)
  const hidden = walk(2.3, 60, false)
  assert.deepEqual(
    visible.tracks.geometry.attributes.position.array,
    hidden.tracks.geometry.attributes.position.array,
  )
})

test('an eastbound impression lines up with the loaded shoe bone and toe angle', () => {
  const game = state()
  const { root, tracks, update } = createWalker(game)
  root.rotation.y = -Math.PI / 2
  let steps = 0
  for (let frame = 0; frame <= 60; frame++) {
    game.time = frame / 60
    const x = -1440 + 2.3 * game.time
    root.position.set(x, streets.surface(x, 2110), 2110)
    update(1 / 60, 2.3, 0, streets.surface)
    if (tracks.geometry.drawRange.count === steps * 48) continue
    const p = tracks.geometry.getAttribute('position')
    const shoe = root.getObjectByName(steps % 2 ? 'Right foot' : 'Left foot')!
    const sole = shoe.localToWorld(new Vector3(0, -0.086, -0.065))
    const toe = shoe.localToWorld(new Vector3(0, -0.086, -0.19))
    const center = new Vector3().fromBufferAttribute(p, steps * 15 + 7)
    const front = new Vector3().fromBufferAttribute(p, steps * 15 + 1)
    assert.ok(sole.distanceTo(center) < 0.01)
    assert.ok(toe.sub(sole).angleTo(front.sub(center)) < 0.01)
    steps++
  }
  assert.equal(steps, 2)
})

test('golf and elevated decks suppress marks above otherwise eligible sand', () => {
  for (const excluded of [{ golf: {} }, { deck: 1.5 }]) {
    const game = state()
    Object.assign(game, excluded)
    const { root, tracks, update } = createWalker(game)
    root.visible = false
    for (let frame = 0; frame <= 30; frame++) {
      game.time = frame / 30
      root.position.set(-1440, 1.5, 2110 - 2.3 * game.time)
      update(1 / 30, 2.3, 0, streets.surface)
    }
    assert.equal(tracks.visible, false)
    assert.equal(tracks.material.map, null)
  }
})

test('photo freezes existing steps, blocked movement leaves none and relocation clears the trail', () => {
  for (const relocate of [true, false]) {
    const { game, root, tracks, update } = walk(2.3, 30, false)
    const count = tracks.geometry.drawRange.count
    game.active = false
    tracks.visible = false
    update(0, 2.3, 0, streets.surface)
    assert.ok(tracks.visible)
    game.active = true
    for (let i = 0; i < 30; i++) {
      game.time += 1 / 30
      update(1 / 30, 2.3, 2, streets.surface)
    }
    assert.equal(tracks.geometry.drawRange.count, count)
    if (relocate) game.relocation++
    else root.position.z += 8
    update(1 / 30, 2.3, 0, streets.surface)
    assert.equal(tracks.visible, false)
    assert.equal(tracks.geometry.drawRange.count, 0)
  }
})

test('only uncovered sand accepts a print, including at the Calle 9A timber access', () => {
  const marks = footprints(streets)
  const scene = new Group(),
    coast = new Group()
  scene.add(coast, marks.mesh)
  const batch = { add: (_x: number, _z: number, draw: (m: Model) => void) => draw(new Model()) }
  const world = {
    root: coast,
    level: streets.surface,
    site: Strand.prototype.site,
    main: batch,
    shade: batch,
  } as unknown as Strand
  const ramp = new Site(world, -1483.41, 2114.12, -1.101).offset(0, 2.1)
  access(ramp, 24.55, false)
  const [x, , z] = ramp.at(0, 0, 12)
  const hit = { kind: 0 }
  streets.index!.sample(x, z, hit)
  assert.equal(hit.kind, 9)
  for (const [px, pz] of [
    [x, z],
    [-1500, 2013],
    [-1490, 2003],
    [40, 870],
    [-800, 1425],
    [-910, 1527],
    [-1440, 2127],
  ]) {
    marks.plant(0, px, pz, 0, 1, 1, 0)
  }
  marks.update(0, false)
  assert.equal(marks.mesh.visible, false)
  assert.equal(marks.mesh.material.map, null)
  scene.remove(coast)
  marks.plant(0, x, z, 0, 1, 1, 0)
  marks.update(0, false)
  assert.ok(marks.mesh.visible)
})

test('swash erases newer wet steps first, dry sand fades and eventually incurs no draw', () => {
  const marks = footprints(streets)
  marks.plant(0, -1440, 2110, 0, 1, 1, 0)
  marks.plant(0.1, -1440, streets.shore(-1440) - 1.8, 0, 1, -1, 0)
  marks.plant(0.2, -1440, 2109, 0, 1, 1, 0)
  marks.update(0.2, false)
  const geo = marks.mesh.geometry
  assert.equal(geo.drawRange.count, 3 * 48)
  const alpha = geo.attributes.color.getW(0)
  marks.update(2, false)
  assert.equal(geo.drawRange.count, 2 * 48)
  assert.equal(geo.attributes.position.getZ(15 + 7), 2109)
  marks.update(10, false)
  assert.ok(geo.attributes.color.getW(0) < alpha)
  marks.update(14, false)
  assert.equal(marks.mesh.visible, false)
  assert.equal(geo.drawRange.count, 0)
})
