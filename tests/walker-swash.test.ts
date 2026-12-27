import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh, Vector3 } from 'three'
import { Site, type Strand } from '../src/coast/model.ts'
import { Collision } from '../src/game/collision.ts'
import { registerDeck } from '../src/walker/decks.ts'
import { createWalker } from '../src/walker/index.ts'
import { swash } from '../src/walker/swash.ts'
import { sampleSea } from '../src/world/waves.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const physics = new Collision(streets)
const sea = sampleSea(streets)
const x = -1440,
  z = streets.shore(x) - 0.22
const yaw = Math.atan2(-1, streets.shore(x) - streets.shore(x + 1))

function alongBeach(speed: number, fps = 60, start = 1.1, visible = false) {
  const game = { streets, time: start, active: true, walking: true, relocation: 0 }
  const { root, tracks, update } = createWalker(game)
  const mesh = tracks.children[0] as Mesh
  root.visible = visible
  root.rotation.y = yaw
  function frame(i: number) {
    const t = i / fps
    const px = x - Math.sin(yaw) * speed * t,
      pz = z - Math.cos(yaw) * speed * t
    assert.ok(!physics.test(px, pz, 0.31, false))
    root.position.set(px, streets.surface(px, pz), pz)
    game.time = start + t
    tracks.visible = false
    update(1 / fps, speed, 0, streets.surface)
  }
  return { game, root, tracks, mesh, update, frame }
}

function inspect(mesh: Mesh, time: number) {
  const { index, attributes, drawRange } = mesh.geometry
  const { position, detail } = attributes
  const vertices = new Set(index!.array.slice(0, drawRange.count))
  let beads = 0,
    height = 0
  for (const i of vertices) {
    assert.ok(i < position.count)
    const px = position.getX(i),
      pz = position.getZ(i)
    const gap = position.getY(i) - sea(px, pz, time)
    if (detail.getZ(i) === 0) assert.ok(Math.abs(gap - 0.003) < 0.0001)
    else {
      assert.ok(gap > 0 && gap < 0.16)
      height = Math.max(height, gap)
      beads++
    }
  }
  return { beads: beads / 4, height }
}

test('the first crest expands from the loaded left sole and follows the moving sea', () => {
  const { game, frame, root, mesh, tracks } = alongBeach(2.3, 60, 1.1, true)
  for (let i = 0; i <= 21; i++) {
    frame(i)
    assert.equal(mesh.visible, i === 21)
  }
  assert.ok(tracks.visible && !tracks.material.visible)
  const p = mesh.geometry.attributes.position
  const sole = root.getObjectByName('Left foot')!.localToWorld(new Vector3(0, -0.086, -0.065))
  const center = new Vector3().fromBufferAttribute(p, 0).lerp(new Vector3().fromBufferAttribute(p, 24), 0.5)
  assert.ok(Math.hypot(sole.x - center.x, sole.z - center.z) < 0.01)
  const radius = () => Math.hypot(p.getX(0) - center.x, p.getZ(0) - center.z)
  const before = radius()
  assert.ok(inspect(mesh, game.time).beads > 0)
  for (let i = 22; i <= 36; i++) frame(i)
  assert.ok(radius() > before + 0.12)
  assert.equal(inspect(mesh, game.time).beads, 0)
})

test('the same route stays quiet at ebb, while sprinting throws more water than walking', () => {
  const dry = alongBeach(2.3, 60, 3)
  for (let i = 0; i <= 45; i++) {
    dry.frame(i)
    assert.equal(dry.mesh.geometry.drawRange.count, 0)
    assert.equal(dry.mesh.visible, false)
  }
  for (const fps of [15, 60]) {
    let walkHeight = 0,
      walkDrops = 0
    for (const speed of [2.3, 5.6]) {
      const { game, frame, mesh } = alongBeach(speed, fps)
      let peak = 0,
        count = 0
      for (let i = 0; i <= fps; i++) {
        frame(i)
        const { beads, height } = inspect(mesh, game.time)
        peak = Math.max(peak, height)
        count = Math.max(count, beads)
        assert.ok(mesh.geometry.drawRange.count <= 2 * (24 + 12) * 6)
      }
      assert.ok(peak > 0.02 && count > 0)
      if (speed === 2.3) {
        walkHeight = peak
        walkDrops = count
      } else assert.ok(peak > walkHeight && count > walkDrops)
    }
  }
})

test('a thin sheet throws less spray and a timber deck excludes the same wet sand', () => {
  const scene = new Group(),
    coast = new Group(),
    tracks = new Mesh()
  scene.add(tracks, coast)
  const wash = swash(streets, tracks)
  function plant(t: number) {
    wash.update(t, true, false)
    wash.plant(t, x, z, 0, 1, 1)
    wash.update(t + 0.04, false, false)
    return inspect(wash.mesh, t + 0.04).beads
  }
  const thin = plant(0.55)
  assert.ok(thin > 0 && thin < plant(1.4))
  registerDeck(new Site({ root: coast, level: streets.surface } as Strand, x, z, 0), 1, -1, 1)
  assert.equal(plant(1.4), 0)
  assert.equal(wash.mesh.visible, false)
})

test('photo mode holds the water still and car, relocation, jumps and long frames clear it', () => {
  for (const reason of ['car', 'relocate', 'jump', 'stall', 'deck']) {
    const { frame, game, tracks, root, mesh, update } = alongBeach(5.6)
    for (let i = 0; i <= 22; i++) frame(i)
    const p = mesh.geometry.attributes.position
    const snapshot = p.array.slice()
    game.active = tracks.visible = false
    update(0, 5.6, 0, streets.surface)
    assert.ok(tracks.visible && mesh.visible)
    assert.deepEqual(p.array, snapshot)
    game.active = true
    if (reason === 'car') game.walking = false
    if (reason === 'relocate') game.relocation++
    if (reason === 'jump') root.position.z += 5
    if (reason === 'deck') Object.assign(game, { deck: 0.6 })
    const dt = reason === 'stall' ? 0.6 : 1 / 60
    game.time += dt
    update(dt, 5.6, 0, streets.surface)
    assert.equal(mesh.visible, false, reason)
    assert.equal(mesh.geometry.drawRange.count, 0)
  }
})
