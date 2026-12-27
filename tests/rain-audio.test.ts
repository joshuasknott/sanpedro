import assert from 'node:assert/strict'
import test from 'node:test'
import { DriveAudio, type DriveInput } from '../src/sound/index.ts'
import { rainSample } from '../src/sound/rain.ts'

function createBuffer(count: number, length: number) {
  const channels = Array.from({ length: count }, () => new Float32Array(length))
  return { getChannelData: (i: number) => channels[i] }
}

test('the stereo shower is repeatable for films, with scattered peaks above the steady bed', () => {
  const ctx = { createBuffer } as unknown as BaseAudioContext
  const sample = rainSample(ctx)
  assert.notDeepEqual(sample.getChannelData(0), sample.getChannelData(1))
  const repeat = rainSample(ctx)
  for (const side of [0, 1]) {
    const data = sample.getChannelData(side)
    assert.deepEqual(data, repeat.getChannelData(side))
    const rms = Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length)
    const peak = data.reduce((max, v) => Math.max(max, Math.abs(v)), 0)
    assert.ok(rms > 0 && peak > 4 * rms && peak < 1)
  }
})

// Record the mixer targets without a browser or an audio device.
function param() {
  return {
    value: 0,
    setTargetAtTime(value: number) {
      this.value = value
    },
  }
}

class Node {
  gain = param()
  frequency = param()
  Q = param()
  playbackRate = param()
  threshold = param()
  knee = param()
  ratio = param()
  attack = param()
  release = param()
  delayTime = param()
  pan = param()
  next?: Node
  started?: number
  stopped?: number
  connect(node: Node) {
    this.next = node
    return node
  }
  start(t: number) {
    this.started = t
  }
  stop(t: number) {
    this.stopped = t
  }
  get level() {
    return this.next!.next!.gain.value
  }
}

test('rain follows the film clock, cabin, driving and walking, and shuts down in clear weather', () => {
  const sources: Node[] = []
  const node = () => new Node()
  const ctx = {
    currentTime: 0,
    createBuffer,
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
  const frame = DriveAudio.offline(ctx as unknown as OfflineAudioContext, node() as unknown as AudioNode)
  const input: DriveInput = {
    speed: 0,
    rpm: 850,
    throttle: 0,
    slip: 0,
    boost: false,
    brake: false,
    gear: 1,
    offroad: false,
    walking: false,
    sea: 0,
    dt: 1 / 60,
  }
  const dry = sources.length
  frame(0, input)
  frame(1, { ...input, rain: false, cockpit: true })
  assert.equal(sources.length, dry)
  input.rain = true
  frame(2, input)
  const [outside, roof, tyres] = sources.slice(dry)
  assert.ok(sources.slice(dry).every((s) => s.started === 2))
  const open = outside.level
  assert.ok(open > 0)
  assert.equal(roof.level, 0)
  assert.equal(tyres.level, 0)
  frame(3, { ...input, speed: -6 })
  const slow = tyres.level
  frame(4, { ...input, speed: 30 })
  const fast = tyres.level
  assert.ok(slow > 0 && fast > slow)
  frame(5, { ...input, cockpit: true, speed: 30 })
  assert.ok(outside.level < open && roof.level > 0 && tyres.level < fast)
  frame(6, { ...input, cockpit: true, walking: true, speed: 30 })
  assert.ok(outside.level > open)
  assert.equal(roof.level, 0)
  assert.equal(tyres.level, 0)
  frame(7, { ...input, rain: false })
  assert.equal(sources.length, dry + 3)
  assert.ok(sources.slice(dry).every((s) => s.level === 0 && s.stopped! > 7 && s.stopped! < 7.5))
  frame(8, input)
  assert.ok(sources.slice(dry + 3).some((s) => s.started === 8 && s.level > 0))
})
