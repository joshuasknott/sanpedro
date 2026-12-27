import assert from 'node:assert/strict'
import test from 'node:test'
import { Session } from '../src/game/session.ts'
import { ease } from '../src/math.ts'
import { ambience } from '../src/sound/ambient.ts'
import { footSound, type DriveInput } from '../src/sound/index.ts'
import { bounds } from '../src/traffic/vehicles.ts'
import { sampleSea } from '../src/world/waves.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const g = new Session(streets)
g.roam()
g.walking = true
function listen(x: number, z: number, yaw = 0) {
  Object.assign(g.walker, { x, z, yaw })
  return footSound(g)!.listener!
}

test('Baja gardens, the Chopo pools and Guadalmina decks are distinct from the breaking shore', () => {
  const garden = listen(-1597, 1165)
  assert.ok(garden.garden > 0.6)
  assert.equal(garden.crest, undefined)
  assert.equal(garden.water, 0)
  assert.ok(listen(-1812, 1150).water > 0.95)
  assert.ok(listen(-1820, 1150).waterPan > 0 && listen(-1820, 1150, Math.PI).waterPan < 0)
  assert.equal(listen(-1812, 1200).water, 0)
  const pool = listen(-288.29, 1141.7)
  assert.ok(pool.water > 0 && pool.water < 0.5)
  const x = -1300,
    shore = streets.shore(x)
  const sea = sampleSea(streets)
  for (const time of [0, 1, 3, 5.75]) {
    g.time = time
    const beach = listen(x, shore - 3)
    assert.equal(beach.garden + beach.water, 0)
    assert.equal(beach.crest, ease((sea(x, shore, time) + 0.04) / 0.37))
    assert.ok(Math.abs(beach.surf + listen(x, shore - 3, Math.PI).surf) < 1e-6)
  }
})

test('Calle 9A passes the river on the way to the beach without carrying the current onto the boards', () => {
  const approach = listen(-1525.95, 2048.33)
  const bend = listen(-1516.75, 2083.38)
  assert.ok(approach.water > 0 && approach.water < bend.water)
  assert.ok(bend.water > 0.3 && bend.water < 0.7)
  assert.ok(bend.waterPan < 0 && listen(-1516.75, 2083.38, Math.PI).waterPan > 0)
  assert.ok(listen(-1560, 2083.38).waterPan > 0)
  assert.equal(listen(-1513.73, 2022.94).water, 0)
  assert.equal(listen(-1483.41, 2114.12).water, 0)
  assert.equal(listen(-1523.84, 2145.65).water, 0)
})

test('traffic follows the actual three-disc cars, ignores pool jumps and stops rolling in a queue', () => {
  const pose = { x: 7, z: -810, dx: 1, dz: 0 }
  const drive = (x: number, yaw = 0) => {
    g.time += 0.1
    pose.x = x
    bounds(g.physics.moving, 0, { pose, paint: 0, kind: 0, taxi: false })
    return listen(0, -810, yaw)
  }
  const right = drive(7)
  assert.ok(right.trafficPan > 0 && right.traffic > 0.65 && right.traffic < 0.71)
  assert.equal(right.roll, 0)
  assert.ok(drive(6, Math.PI).trafficPan < 0)
  assert.ok(drive(5).roll > 0.95)
  assert.equal(drive(5).roll, 0)
  assert.equal(drive(-28).roll, 0)
  assert.ok(drive(-28).traffic < right.traffic)
  assert.equal(drive(-90).traffic, 0)
  g.physics.moving.length = 0
  assert.equal(listen(0, -810).traffic, 0)
  assert.ok(right.trafficPan > 0)
})

// Record Web Audio targets without requiring a device or a browser.
test('garden calls respect light, weather and interruptions, with softer foliage through glass', () => {
  let birds = 0,
    insects = 0
  const gains: { value: number }[] = []
  const param = () => ({
    value: 1,
    setTargetAtTime(v: number) {
      this.value = v
    },
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  })
  const node = () => ({
    gain: param(),
    pan: param(),
    frequency: param(),
    Q: param(),
    connect(n: AudioNode) {
      return n
    },
    setPeriodicWave() {},
    start() {},
    stop() {},
  })
  const ctx = {
    createGain() {
      const n = node()
      gains.push(n.gain)
      return n
    },
    createStereoPanner: node,
    createBiquadFilter: node,
    createPeriodicWave: node,
    createOscillator() {
      birds++
      return node()
    },
    createBufferSource() {
      insects++
      return node()
    },
  } as unknown as AudioContext
  const out = node() as unknown as AudioNode
  const targets: number[] = []
  const mixer = ambience(
    ctx,
    out,
    { duration: 3.75 } as AudioBuffer,
    () => {
      const i = targets.push(0) - 1
      return (_t, v) => {
        targets[i] = v
      }
    },
    out,
    out,
    out,
  )
  g.time = 1
  listen(-1597, 1165)
  const input = { walking: true, sea: 0, foot: footSound(g), dt: 0.2 } as DriveInput
  let t = 0
  function tick(n: number) {
    for (let i = 0; i < n; i++) mixer.update((t += input.dt), input)
  }
  tick(56)
  assert.ok(birds > 0 && insects === 0)
  const open = targets[0],
    count = birds
  assert.ok(open > 0)
  input.rain = true
  tick(200)
  assert.equal(gains[0].value, 0)
  assert.equal(birds, count)
  assert.ok(targets[0] < open)
  input.rain = false
  input.walking = false
  input.cockpit = true
  tick(200)
  assert.ok(targets[0] < open && birds === count)
  input.walking = true
  g.options.lighting = 'night'
  input.foot = footSound(g)
  const next = gains.length
  tick(190)
  assert.ok(insects > 0)
  assert.equal(birds, count)
  mixer.update(t)
  assert.ok(targets.every((v) => v === 0))
  assert.equal(gains[next].value, 0)
  g.options.muted = true
  assert.equal(footSound(g)?.listener, undefined)
})
