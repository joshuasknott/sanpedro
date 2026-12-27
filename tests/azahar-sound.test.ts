import assert from 'node:assert/strict'
import test from 'node:test'
import { world } from '../src/azahar/site.ts'
import { fixedDt } from '../src/game/physics.ts'
import { Session } from '../src/game/session.ts'
import { heading } from '../src/math.ts'
import { footSound, type DriveInput } from '../src/sound/index.ts'
import { sliderAudio } from '../src/sound/slider.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()

// Advance the real gate controller at 120 Hz, recording Web Audio targets
// at 60 Hz. No simulated position is inferred from a sound timer.
function setup(walking: boolean) {
  const game = new Session(streets)
  game.roam()
  game.walking = walking
  const place = (u: number, v: number, yaw = 0) => Object.assign(game.focus, world(u, v), { yaw })
  const param = () => ({
    value: 0,
    targets: [] as number[],
    setTargetAtTime(v: number) {
      this.targets.push(v)
    },
  })
  const node = () => ({
    gain: param(),
    frequency: param(),
    pan: param(),
    Q: param(),
    connect(n: AudioNode) {
      return n
    },
    start() {},
    stop() {},
  })
  const motors: ReturnType<typeof node>[] = [],
    tracks: ReturnType<typeof node>[] = [],
    gains: ReturnType<typeof node>[] = []
  const ctx = {
    createGain() {
      const n = node()
      gains.push(n)
      return n
    },
    createOscillator() {
      const n = node()
      motors.push(n)
      return n
    },
    createBiquadFilter() {
      const n = node()
      tracks.push(n)
      return n
    },
    createStereoPanner: node,
    createBufferSource: node,
  } as unknown as AudioContext
  const audio = sliderAudio(ctx, node() as unknown as AudioNode, { duration: 3.75 } as AudioBuffer)
  const render = () => audio(game.time, { walking, cockpit: !walking, foot: footSound(game) } as DriveInput)
  const tick = (frames: number) => {
    for (let i = 0; i < frames; i++) {
      for (let j = 0; j < 2; j++) {
        game.garden.step(fixedDt, walking ? game.walker : undefined, game.car)
        game.time += fixedDt
      }
      render()
    }
  }
  const listener = () => footSound(game)?.listener
  const contacts = () => tracks.flatMap((n) => n.frequency.targets).filter((v) => v === 186).length
  return { game, place, listener, render, tick, motors, gains, contacts, pause: () => audio(game.time) }
}

test('Calle 16 walking approach, hold and departure produce just two movements and two stops', () => {
  const { game, place, listener, render, tick, motors, contacts } = setup(true)
  place(6, -6.4)
  tick(90)
  assert.equal(motors.length, 0)
  place(4.5, -6.4)
  const start = listener()!.slider!
  assert.ok(start.east && start.pan < 0)
  tick(30)
  assert.equal(motors.length, 1)
  assert.equal(contacts(), 0)
  assert.equal(start.offset, 0)
  assert.equal(listener()!.slider!.offset, game.garden.east.offset)
  render()
  tick(30)
  assert.equal(game.garden.east.offset, game.garden.east.length)
  assert.ok(listener()!.slider!.pan > 0)
  tick(150)
  assert.equal(motors.length, 1)
  assert.equal(contacts(), 1)
  place(-4, -6.4)
  tick(90)
  assert.equal(game.garden.east.offset, 0)
  assert.equal(motors.length, 2)
  assert.equal(contacts(), 2)
  assert.ok(Math.max(...motors[0].frequency.targets) > Math.max(...motors[1].frequency.targets))
})

test('west gate uses the car pose, stays silent when parked and reverses without a false catch', () => {
  const { game, place, listener, render, tick, motors, contacts, pause } = setup(false)
  const target = world(-40, -7),
    from = world(-36, -7)
  const yaw = heading(target.x - from.x, target.z - from.z)
  place(-36, -7, yaw)
  render()
  tick(60)
  assert.equal(listener()!.slider!.east, false)
  assert.equal(game.garden.west.offset, game.garden.west.length)
  tick(120)
  assert.equal(contacts(), 1)
  place(-32, -7, yaw)
  tick(24)
  place(-36, -7, yaw)
  tick(10)
  assert.equal(contacts(), 1)
  assert.equal(motors.length, 2)
  pause()
  game.options.muted = true
  tick(100)
  game.options.muted = false
  tick(30)
  assert.equal(contacts(), 1)
  assert.equal(motors.length, 2)
  place(-32, -7, yaw)
  tick(15)
  game.relocation++
  game.time += 0.5
  game.garden.step(2, undefined, game.car)
  render()
  assert.equal(contacts(), 1)
})

test('attenuation, heading, house screening and street sound through the open portal', () => {
  const { game, place, listener, tick } = setup(true)
  place(4.5, -6.4)
  const near = listener()!.slider!
  place(4.5, -6.4, Math.PI)
  assert.ok(Math.abs(near.pan + listener()!.slider!.pan) < 1e-6)
  place(-9, -7)
  assert.ok(listener()!.slider!.level < near.level * 0.2)
  place(-2, 3)
  assert.ok(listener()!.slider!.clear < 0.2)
  place(-9, 24)
  assert.equal(listener()!.slider, undefined)
  place(1.5, -6.4)
  game.physics.moving = [0, 1, 2].map((i) => ({ ...world(7, -6 + i), r: 1 }))
  const closed = listener()!.traffic
  tick(65)
  assert.ok(closed > 0 && listener()!.traffic > closed)
})
