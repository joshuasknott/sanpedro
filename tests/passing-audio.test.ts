import assert from 'node:assert/strict'
import test from 'node:test'
import { Session } from '../src/game/session.ts'
import { ambience, surroundings } from '../src/sound/ambient.ts'
import { footSound, type DriveInput } from '../src/sound/index.ts'
import { bounds } from '../src/traffic/vehicles.ts'
import { loadStreets } from './fixture.ts'

const game = new Session(loadStreets())
game.roam()
const x = -1597,
  z = 1165
function car(dx: number, dz: number, vx: number, vz: number, i = 0) {
  const pose = { x: x + dx, z: z + dz, dx: 0, dz: -1 }
  const discs = game.physics.moving
  bounds(discs, i, { pose, paint: 0, kind: 0, taxi: false })
  Object.assign(discs[i + 1], { vx, vz })
}

test('Calle 8 traffic tracks a pass, a stopped queue and a reused collision slot immediately', () => {
  game.walking = true
  Object.assign(game.walker, { x, z, yaw: 0, speed: 0 })
  car(-8, 3, 10, 0)
  const approaching = surroundings(game)
  assert.equal(approaching.roll, 1)
  assert.ok(approaching.trafficPan < -0.8 && approaching.trafficShift > 1)
  car(0, 3, 10, 0)
  assert.equal(surroundings(game).trafficShift, 1)
  car(8, 3, 10, 0)
  const leaving = surroundings(game)
  assert.equal(leaving.traffic, approaching.traffic)
  assert.ok(leaving.trafficPan > 0.8 && leaving.trafficShift < 1)
  car(-8, 3, 0, 0, 3)
  const mixed = surroundings(game)
  assert.ok(mixed.trafficPan > 0.4 && mixed.trafficShift < 1)
  car(8, 3, 0, 0)
  assert.equal(surroundings(game).roll, 0)
  assert.equal(surroundings(game).trafficPan, 0)
  game.physics.moving.length = 0
  assert.equal(surroundings(game).trafficShift, 1)
})

test('motion relative to walker and cockpit shifts both bands without boosting levels or spawning nodes', () => {
  let panners = 0
  const ctx = {
    createStereoPanner() {
      panners++
      return { connect() {}, pan: { setTargetAtTime() {} } }
    },
  } as unknown as AudioContext
  const output = {} as AudioNode
  const bands: { gain: number; hz: number }[] = []
  const mixer = ambience(
    ctx,
    output,
    {} as AudioBuffer,
    () => {
      const band = { gain: 0, hz: 0 }
      bands.push(band)
      return (_t, gain, hz) => {
        band.gain = gain
        band.hz = hz
      }
    },
    output,
    output,
    output,
  )
  const count = panners
  function frame() {
    mixer.update(game.time, {
      walking: game.walking,
      cockpit: !game.walking,
      foot: footSound(game),
      dt: 1 / 30,
    } as DriveInput)
    return bands.slice(-2).map((b) => ({ ...b }))
  }
  game.walking = true
  Object.assign(game.walker, { x, z, yaw: 0, speed: 2.3 })
  car(3, -10, 0, -2.3)
  assert.equal(surroundings(game).trafficShift, 1)
  car(3, -10, 0, -10)
  const walk = frame()
  assert.ok(surroundings(game).trafficShift < 1)
  game.walking = false
  Object.assign(game.car, { x, z, yaw: 0, vx: 0, vz: -10 })
  const cruising = frame()
  assert.equal(surroundings(game).trafficShift, 1)
  car(3, -10, 0, 10)
  const oncoming = frame()
  for (let i = 0; i < 2; i++) {
    assert.ok(cruising[i].gain > 0 && Math.abs(cruising[i].gain / walk[i].gain - 0.19) < 1e-6)
    assert.equal(oncoming[i].gain, cruising[i].gain)
    assert.ok(oncoming[i].hz > cruising[i].hz && oncoming[i].hz < cruising[i].hz * 1.056)
  }
  assert.equal(panners, count)
})
