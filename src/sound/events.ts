import { random } from '../math.ts'

export type Cue =
  | 'tick'
  | 'go'
  | 'gate'
  | 'finish'
  | 'collect'
  | 'crash'
  | 'horn'
  | 'ui'
  | 'strike'
  | 'putt'
  | 'turf'
  | 'cup'
  | 'door'
  | 'toss'
  | 'plip'
  | 'skim'
  | 'sink'

// Every transient has a short attack and reaches zero before the source
// stops. The Web Audio clock keeps the detail intact across slow frames.
export function events(ctx: AudioContext, mix: AudioNode, air: AudioBuffer, rand = random(937)) {
  const brass = ctx.createPeriodicWave(new Float32Array(7), new Float32Array([0, 1, 0.74, 0.38, 0.2, 0.11, 0.05]))
  const throat = ctx.createPeriodicWave(new Float32Array(4), new Float32Array([0, 1, 0.19, 0.07]))

  function envelope(at: number, duration: number, level: number, attack = 0.004, hold = 0, pan = 0) {
    const node = ctx.createGain()
    node.gain.setValueAtTime(0, at)
    node.gain.linearRampToValueAtTime(level, at + attack)
    if (hold) node.gain.setValueAtTime(level, at + attack + hold)
    node.gain.exponentialRampToValueAtTime(level * 0.002, at + duration - 0.005)
    node.gain.linearRampToValueAtTime(0, at + duration)
    if (pan) {
      const stereo = ctx.createStereoPanner()
      stereo.pan.value = pan
      node.connect(stereo).connect(mix)
    } else node.connect(mix)
    return node
  }

  function tone(at: number, duration: number, level: number, hz: number, end = hz) {
    const osc = ctx.createOscillator()
    osc.frequency.setValueAtTime(hz, at)
    if (end !== hz) osc.frequency.exponentialRampToValueAtTime(end, at + duration * 0.67)
    osc.connect(envelope(at, duration, level))
    osc.start(at)
    osc.stop(at + duration)
  }

  function noiseBurst(
    draw: () => number,
    at: number,
    duration: number,
    level: number,
    hz: number,
    end = hz,
    q = 0.8,
    attack = 0.004,
    pan = 0,
  ) {
    const source = ctx.createBufferSource(),
      band = ctx.createBiquadFilter()
    source.buffer = air
    band.type = 'bandpass'
    band.Q.value = q
    band.frequency.setValueAtTime(hz, at)
    if (end !== hz) band.frequency.exponentialRampToValueAtTime(end, at + duration)
    source.connect(band).connect(envelope(at, duration, level, attack, 0, pan))
    source.start(at, draw() * (air.duration - duration))
    source.stop(at + duration)
  }

  const burst = noiseBurst.bind(null, rand)
  const water = random(2311)
  const spray = noiseBurst.bind(null, water)
  let skips = 0

  function chime(at: number, hz: number, level: number, duration: number) {
    tone(at, duration, level, hz)
    tone(at, duration * 0.58, level * 0.27, hz * 2.01)
    tone(at, duration * 0.3, level * 0.11, hz * 3.13)
    burst(at, 0.052, level, 1480)
  }

  function cue(name: Cue, t: number, impact: number) {
    switch (name) {
      case 'toss': {
        skips = 0
        // Sleeve brushes past the ear, then the stone slips free.
        const speed = 0.92 + 0.16 * water()
        spray(t, 0.17, 0.44, 360 * speed, 1230, 0.58, 0.038, 0.32)
        spray(t + 0.022, 0.115, 0.33, 1470 * speed, 3840, 0.72, 0.024, 0.13)
        spray(t + 0.047, 0.041, 0.19, 4260 * speed, 1740)
        break
      }
      case 'plip':
      case 'skim': {
        // Lose spray and high end with distance. Keep a little of the
        // cavity pop audible over the surf even on a long run.
        skips = name === 'plip' ? 0 : skips + 1
        const near = 1 / (1 + 0.52 * skips)
        const level = 0.28 + 0.72 * near
        const pitch = (0.9 + 0.2 * water()) * (0.72 + 0.28 * near)
        spray(t, 0.046, 0.64 * level, 4350 * pitch, 1120, 0.68, 0.0015)
        spray(t + 0.004, 0.084, 0.47 * level, 760 * pitch, 245)
        tone(t + 0.007, 0.05, 0.072 * level, 395 * pitch, 920 * pitch)
        spray(t + 0.014 + 0.008 * water(), 0.095, 0.29 * near, 2180 * pitch, 510)
        break
      }
      case 'sink': {
        const level = 0.53 + 0.47 / (1 + 0.52 * skips)
        spray(t, 0.11, 0.48 * level, 2420, 390, 0.61)
        spray(t + 0.009, 0.26, 0.57 * level, 530, 110, 0.76, 0.016)
        tone(t + 0.005, 0.105, 0.12 * level, 286, 83)
        // Small pockets of air break through the wash at uneven intervals.
        let at = t + 0.043
        for (let i = 0; i < 4; i++) {
          const hz = 275 + 540 * water()
          tone(at, 0.04 + 0.026 * water(), (0.058 * level) / (1 + 0.5 * i), hz, hz * 1.76)
          at += 0.028 + 0.054 * water()
        }
        skips = 0
        break
      }
      case 'ui':
        burst(t, 0.082, 0.18, 1150, 560)
        tone(t, 0.09, 0.029, 572, 425)
        break
      case 'strike':
        burst(t, 0.21, 0.66, 1110, 3950, 0.72)
        burst(t, 0.063, 0.82, 5940, 2700, 0.65)
        tone(t, 0.071, 0.113, 1970, 960)
        tone(t + 0.005, 0.095, 0.16, 372, 111)
        break
      case 'putt':
        burst(t, 0.042, 0.18, 2960, 1350)
        tone(t, 0.06, 0.094, 1290, 890)
        tone(t, 0.073, 0.08, 490, 223)
        break
      case 'turf':
        burst(t, 0.12, 0.26, 730, 171)
        tone(t, 0.075, 0.057, 220, 95)
        break
      case 'cup':
        for (let j = 0; j < 4; j++) {
          const at = t + j * 0.046
          tone(at, 0.063, 0.071 / (j + 1), j % 2 ? 1291 : 832, 428)
          burst(at, 0.05, 0.22 / (j + 1), 1870, 510)
        }
        break
      case 'tick':
        chime(t, 392, 0.081, 0.24)
        break
      case 'go':
        chime(t, 587.33, 0.095, 0.64)
        chime(t + 0.048, 880, 0.047, 0.48)
        break
      case 'gate':
        chime(t, 659.25, 0.065, 0.39)
        break
      case 'collect':
        chime(t, 783.99, 0.057, 0.44)
        chime(t + 0.065, 1174.66, 0.036, 0.36)
        break
      case 'finish':
        chime(t, 293.66, 0.074, 1.24)
        chime(t + 0.055, 440, 0.061, 1.1)
        chime(t + 0.11, 739.99, 0.044, 0.96)
        break
      case 'crash':
        tone(t, 0.29, 0.21 * impact, 122, 39)
        burst(t, 0.57, 1.68 * impact, 242, 54, 0.52)
        burst(t, 0.19, 0.87 * impact, 2800, 610)
        for (let i = 1; i < 5; i++) {
          burst(t + i * 0.042 + 0.024 * rand(), 0.13, (0.47 * impact) / i, 580 + rand() * 3600)
        }
        break
      case 'horn':
        for (const hz of [405, 506]) {
          const osc = ctx.createOscillator()
          osc.setPeriodicWave(brass)
          osc.frequency.setValueAtTime(hz * 0.942, t)
          osc.frequency.linearRampToValueAtTime(hz, t + 0.021)
          osc.frequency.linearRampToValueAtTime(hz * 0.985, t + 0.29)
          osc.connect(envelope(t, 0.32, 0.099, 0.018, 0.188))
          osc.start(t)
          osc.stop(t + 0.32)
        }
        break
    }
  }

  function bird(t: number, bySea: boolean, pan = 1.5 * rand() - 0.75, level = 1) {
    const pitch = (bySea ? 920 : 2220) * (0.89 + rand() * 0.23)
    const count = bySea ? 2 : 3 + Math.floor(3 * rand())
    for (let i = 0; i < count; i++) {
      const len = (bySea ? 0.47 : 0.118) * (0.82 + rand() * 0.32)
      const freq = pitch * (0.88 + 0.24 * rand())
      const osc = ctx.createOscillator()
      osc.setPeriodicWave(throat)
      osc.frequency.setValueAtTime(freq * 0.86, t)
      osc.frequency.exponentialRampToValueAtTime(freq * 1.25, t + len * 0.22)
      osc.frequency.exponentialRampToValueAtTime(freq, t + len * 0.41)
      osc.frequency.exponentialRampToValueAtTime(freq * (bySea ? 0.62 : 1.32), t + len * 0.76)
      osc.connect(envelope(t, len, level * (bySea ? 0.012 : 0.006) * (1 - 0.11 * i), len * 0.17, len * 0.13, pan))
      osc.start(t)
      osc.stop(t + len)
      t += len * (1 + 0.66 * rand())
    }
  }

  return { cue, bird, tone, burst }
}
