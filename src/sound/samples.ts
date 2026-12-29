import { random, TAU } from '../math.ts'

const rate = 24000
export const referenceRPM = 3000

function stereo(length: number, ctx?: BaseAudioContext) {
  return ctx
    ? ctx.createBuffer(2, length, rate)
    : new AudioBuffer({ numberOfChannels: 2, length, sampleRate: rate })
}

export function driveSamples(ctx?: BaseAudioContext) {
  return { noise: air(ctx), engine: flatSix(ctx) }
}

// One crank clock for both channels. Each 720° cycle fires six times,
// alternating banks. Separate mic signals let the intake open under load.
export function flatSix(ctx?: BaseAudioContext) {
  const rand = random(1992)
  const step = (rate * 60) / (referenceRPM * 3)
  const fires = 6 * 64
  const buffer = stereo(step * fires, ctx)
  const pipe = buffer.getChannelData(0),
    intake = buffer.getChannelData(1)
  const pressure = new Float32Array(step * 3),
    reed = new Float32Array(pressure.length)
  const jet = new Float32Array(pressure.length)
  for (let i = 0; i < pressure.length; i++) {
    const t = i / step,
      a = TAU * t
    const open = 1 - Math.exp(-t * 65)
    // A short valve pulse, a low pipe resonance and two diminishing
    // reflections. The airbox rings higher and damps more quickly.
    jet[i] = open * Math.exp(-3.3 * t)
    pressure[i] =
      open *
        Math.exp(-1.38 * t) *
        (1.62 * Math.sin(a * 0.51 + 0.05) + 0.22 * Math.sin(a * 1.14) + 0.57 * Math.sin(a * 2.16 + 0.1)) +
      1.25 * jet[i] -
      0.98 * (jet[i - 45] ?? 0) +
      0.25 * (jet[i - 123] ?? 0)
    reed[i] =
      jet[i] *
      (0.64 * Math.sin(a * 2.28) + 0.8 * Math.sin(a * 3.74) + 0.51 * Math.sin(a * 5.23) + 0.27 * Math.sin(a * 7.46))
  }
  // The far bank arrives a little later and quieter at the mic. Unequal
  // runners bring out the half-rate bank pulse without detuning the crank.
  const cylinders = [1, 0.68, 1.03, 0.6, 0.9, 0.71]
  const arrivals = [0, 22, -7, 31, 6, 23]
  for (let n = 0; n < fires; n++) {
    const phase = (TAU * n) / fires
    const drift = 13 * Math.sin(phase * 5) + 6 * Math.sin(phase * 17)
    const start = n * step + Math.round(drift + arrivals[n % 6] + rand() * 11)
    const force = cylinders[n % 6] * (0.68 + 0.64 * rand())
    const length = 0.94 + 0.12 * rand()
    let turbulence = 0
    let index = (start + pipe.length) % pipe.length
    for (let pos = 0; pos < pressure.length - 1; pos += length) {
      const j = Math.floor(pos),
        f = pos - j
      turbulence += 0.31 * (rand() * 2 - 1 - turbulence)
      const air = turbulence * jet[j]
      pipe[index] += force * (pressure[j] + f * (pressure[j + 1] - pressure[j]) + 2.1 * air)
      intake[index] += force * (reed[j] + f * (reed[j + 1] - reed[j]) + 1.9 * air)
      if (++index === pipe.length) index = 0
    }
  }
  for (const channel of [pipe, intake]) {
    let sum = 0,
      squares = 0
    for (let i = 0; i < channel.length; i++) {
      sum += channel[i]
      squares += channel[i] ** 2
    }
    const mean = sum / channel.length
    const scale = 0.23 / Math.sqrt(squares / channel.length - mean * mean)
    for (let i = 0; i < channel.length; i++) {
      const sample = (channel[i] - mean) * scale
      channel[i] = sample / (1 + 0.33 * sample * sample)
    }
  }
  return buffer
}

// Tilt broadband noise towards low frequencies. Pre-roll the poles on the
// tail of the same loop so that even the slowest component wraps cleanly.
export function air(ctx?: BaseAudioContext) {
  const rand = random(1989)
  const buffer = stereo(rate * 3.75, ctx)
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c)
    let mid = 0,
      low = 0,
      deep = 0
    for (let i = data.length - 1536; i < data.length; i++) data[i] = rand() * 2 - 1
    for (let i = -1536; i < data.length; i++) {
      const w = i < 0 ? data[i + data.length] : i < data.length - 1536 ? rand() * 2 - 1 : data[i]
      mid += 0.24 * (w - mid)
      low += 0.046 * (w - low)
      deep += 0.009 * (w - deep)
      if (i >= 0) data[i] = 0.22 * w + 0.29 * mid + 0.75 * low + 1.25 * deep
    }
  }
  return buffer
}
