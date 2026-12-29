import assert from 'node:assert/strict'
import test from 'node:test'
import { DriveAudio, opponentSound, type DriveInput } from '../src/sound/index.ts'
import { referenceRPM } from '../src/sound/samples.ts'

// Inspect the actual film scheduler's targets without a browser or a sound device.
class Param {
  value = 0
  setTargetAtTime(value: number) {
    assert.ok(Number.isFinite(value))
    this.value = value
  }
  setValueAtTime() {}
  linearRampToValueAtTime() {}
  exponentialRampToValueAtTime() {}
}

class Node {
  outputs: Node[] = []
  buffer!: AudioBuffer
  gain = new Param()
  frequency = new Param()
  playbackRate = new Param()
  pan = new Param()
  Q = new Param()
  threshold = new Param()
  knee = new Param()
  ratio = new Param()
  attack = new Param()
  release = new Param()
  delayTime = new Param()
  connect(node: Node) {
    this.outputs.push(node)
    return node
  }
  get level() {
    return this.outputs[0].gain.value
  }
  start() {}
  stop() {}
}

function mixer() {
  const sources: Node[] = []
  const node = () => new Node()
  const ctx = {
    currentTime: 0,
    createBuffer(count: number, length: number, rate: number) {
      const data = Array.from({ length: count }, () => new Float32Array(length))
      return { getChannelData: (i: number) => data[i], duration: length / rate, sampleRate: rate }
    },
    createGain: node,
    createPeriodicWave: node,
    createDynamicsCompressor: node,
    createBiquadFilter: node,
    createDelay: node,
    createStereoPanner: node,
    createChannelSplitter: node,
    createBufferSource() {
      const source = node()
      sources.push(source)
      return source
    },
  }
  const schedule = DriveAudio.offline(ctx as unknown as OfflineAudioContext, node() as unknown as AudioNode)
  const [motor, road, wind] = sources
  const [pipe, intake] = motor.outputs[0].outputs
  const [rolling, tread, scrub, squeal] = road.outputs
  const breeze = wind.outputs[2]
  function frame(i: number, changes: Partial<DriveInput> = {}) {
    schedule(i / 60, {
      speed: 23,
      rpm: 4500,
      gear: 4,
      throttle: 0,
      slip: 0,
      sea: 0,
      boost: false,
      brake: false,
      offroad: false,
      walking: false,
      dt: 1 / 60,
      ...changes,
    })
  }
  return { frame, sources, motor, pipe, intake, rolling, tread, scrub, squeal, breeze }
}

test('the flat-six loop repeats across film passes with a bank pulse below the firing note', () => {
  const a = mixer().motor.buffer,
    b = mixer().motor.buffer
  for (const channel of [0, 1]) {
    const data = a.getChannelData(channel)
    assert.deepEqual(data, b.getChannelData(channel))
    assert.ok(data.every((v) => Math.abs(v) < 1))
  }
  const exhaust = a.getChannelData(0)
  function strength(hz: number) {
    let x = 0,
      y = 0
    const step = (2 * Math.PI * hz) / a.sampleRate
    for (let i = 0; i < exhaust.length; i++) {
      x += exhaust[i] * Math.cos(i * step)
      y += exhaust[i] * Math.sin(i * step)
    }
    return Math.hypot(x, y)
  }
  const firing = (referenceRPM / 60) * 3
  const bank = strength(firing / 2),
    main = strength(firing)
  assert.ok(bank > 0.4 * main && bank < main)
})

test('lift closes the intake first and downshifts breathe through the same RPM-driven engine', () => {
  const { frame, sources, motor, pipe, intake } = mixer()
  assert.equal(sources.length, 4)
  frame(0, { throttle: 1 })
  const full = pipe.level
  frame(1)
  const lift = pipe.level,
    closed = intake.level
  for (let i = 2; i <= 30; i++) frame(i)
  assert.ok(full > lift && lift > pipe.level && intake.level === closed)
  assert.equal(sources.length, 4)
  frame(31, { gear: 3, brake: true })
  frame(35, { gear: 3, brake: true, rpm: 5100 })
  assert.ok(intake.level > 2 * closed)
  assert.ok(Math.abs(motor.playbackRate.value * referenceRPM - 5100) < 20)
  frame(45, { gear: 3 })
  assert.equal(intake.level, closed)
  frame(46, { throttle: 1 })
  assert.ok(pipe.level < full && intake.level === closed)
  frame(60, { throttle: 1 })
  assert.equal(pipe.level, full)
  assert.equal(sources.length, 6) // Just one linkage noise per change.
})

test('road and wind follow speed through a lift, with less hiss through the glass', () => {
  const { frame, sources, pipe, rolling, tread, scrub, squeal, breeze } = mixer()
  frame(0, { speed: 8 })
  const slow = [rolling.level, tread.level, breeze.level]
  frame(1, { speed: 54, throttle: 1 })
  const road = rolling.level,
    tyre = tread.level,
    air = breeze.level
  assert.ok(road > slow[0] && tyre > slow[1] && air > slow[2])
  frame(2, { speed: 54, brake: true })
  assert.ok(breeze.level >= air && scrub.level > 0 && squeal.level === 0)
  const open = pipe.frequency.value
  frame(3, { speed: 54, cockpit: true, slip: 0.65 })
  assert.ok(pipe.frequency.value < open && tread.level < tyre && breeze.level < air)
  assert.ok(rolling.level > 0.75 * road && squeal.level > 0)
  frame(4, { walking: true, speed: 54, slip: 1 })
  assert.ok([pipe, rolling, tread, scrub, squeal].every((n) => n.level === 0))
  assert.equal(sources.length, 4)
})

test('passing a slow rival uses relative airspeed and Doppler, reusing the same two loops', () => {
  const { frame, sources } = mixer()
  const car = { x: 0, z: 0, yaw: 0, vx: 0, vz: -25 }
  const pass = (z: number) =>
    opponentSound(car, { ...car, x: 3, z, vz: 0, rpm: 900, throttle: 0, boosting: false, slip: 0 })
  frame(0, { opponent: pass(-8) })
  const [engine, tyres] = sources.slice(4)
  const approach = engine.playbackRate.value
  const air = tyres.outputs[0]
  const distant = air.level
  frame(1, { opponent: pass(0) })
  const shoulder = air.level
  assert.ok(approach > 900 / referenceRPM && shoulder > distant && distant > 0)
  assert.equal(engine.playbackRate.value, 900 / referenceRPM)
  frame(2, { opponent: pass(0), cockpit: true })
  assert.ok(air.level > 0 && air.level < shoulder)
  frame(3, { opponent: pass(8) })
  assert.ok(engine.playbackRate.value < 900 / referenceRPM)
  frame(4)
  assert.equal(air.level, 0)
  frame(5, { opponent: pass(-8) })
  assert.equal(sources.length, 6)
})
