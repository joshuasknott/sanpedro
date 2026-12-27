import assert from 'node:assert/strict'
import test from 'node:test'
import { events, type Cue } from '../src/sound/events.ts'

// Record scheduling only, without an audio device or a running clock.
function recorder() {
  const gains: number[] = [],
    offsets: number[] = [],
    pitches: number[] = [],
    stops: number[] = [],
    silences: number[] = []
  const connect = (node: AudioNode) => node
  const frequency = {
    setValueAtTime: (hz: number) => pitches.push(hz),
    exponentialRampToValueAtTime: (hz: number) => assert.ok(hz > 0),
  }
  const source = () => ({
    connect,
    frequency,
    start(at: number, offset?: number) {
      assert.ok(at >= 1)
      if (offset !== undefined) offsets.push(offset)
    },
    stop: (at: number) => stops.push(at),
  })
  const gain = {
    setValueAtTime: () => {},
    linearRampToValueAtTime: (value: number, at: number) => (value === 0 ? silences.push(at) : gains.push(value)),
    exponentialRampToValueAtTime: (value: number) => assert.ok(value > 0),
  }
  const ctx = {
    createGain: () => ({ connect, gain }),
    createStereoPanner: () => ({ connect, pan: {} }),
    createPeriodicWave: () => ({}),
    createBiquadFilter: () => ({ connect, frequency, Q: {} }),
    createBufferSource: source,
    createOscillator: source,
  }
  const fx = events(ctx as unknown as AudioContext, {} as AudioNode, { duration: 3.75 } as AudioBuffer)
  return (name: Cue) => {
    fx.cue(name, 1, 0.38)
    assert.ok(offsets.length && stops.every((t) => t > 1 && t < 1.4))
    assert.deepEqual(stops, silences)
    silences.length = 0
    return {
      peak: Math.max(...gains.splice(0)),
      pitches: pitches.splice(0),
      offsets: offsets.splice(0),
      stops: stops.splice(0),
    }
  }
}

test('skips recede and vary until the next throw, with a longer tail on submersion', () => {
  const play = recorder()
  const toss = play('toss')
  assert.equal(toss.stops.length, toss.offsets.length)
  const first = play('plip')
  const second = play('skim')
  const third = play('skim')
  assert.ok(first.peak > second.peak && second.peak > third.peak && third.peak > 0)
  assert.notDeepEqual(second.pitches, third.pitches)
  assert.ok(Math.max(...play('sink').stops) > Math.max(...first.stops))
  play('toss')
  assert.equal(play('plip').peak, first.peak)
  assert.equal(play('skim').peak, second.peak)
  assert.deepEqual(play('strike'), recorder()('strike'))
})
