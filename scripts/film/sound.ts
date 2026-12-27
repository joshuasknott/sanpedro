import { DriveAudio, type DriveInput } from '../../src/sound/index.ts'
import type { Footfalls } from '../../src/sound/foley.ts'
import type { Cue } from '../../src/sound/events.ts'

export interface AudioFrame extends Omit<DriveInput, 'dt'> {
  cues?: Cue[]
  footfall?: ReturnType<Footfalls['update']>
  /** Start a fresh shot on this frame, dropping any previous cue tails. */
  cut?: boolean
  /** Linear gain at this frame's start, interpolated between frames. Defaults to unity. */
  gain?: number
}

const rate = 48000

export async function renderSound(frames: AudioFrame[], fps: number): Promise<AudioBuffer> {
  if (!frames.length || !Number.isFinite(fps) || fps <= 0 || fps > rate) {
    throw new RangeError('Expected at least one frame and a frame rate in (0, 48000]')
  }
  // Round absolute boundaries so fractional frame rates never accumulate drift.
  const sample = (i: number) => Math.round((i * rate) / fps)
  const result = new AudioBuffer({ numberOfChannels: 2, sampleRate: rate, length: sample(frames.length) })
  const dt = 1 / fps
  let start = 0
  while (start < frames.length) {
    let end = start + 1
    while (end < frames.length && !frames[end].cut) end++

    // Separate contexts reset the compressor, loops, delays and scheduled effects.
    const offset = sample(start)
    const ctx = new OfflineAudioContext(2, sample(end) - offset, rate)
    const trim = ctx.createGain()
    trim.connect(ctx.destination)
    const schedule = DriveAudio.offline(ctx, trim)
    for (let i = start; i < end; i++) {
      const frame = frames[i]
      const t = (sample(i) - offset) / rate
      if (i === start) trim.gain.setValueAtTime(frame.gain ?? 1, t)
      else trim.gain.linearRampToValueAtTime(frame.gain ?? 1, t)
      schedule(t, { ...frame, dt }, frame.cues, frame.footfall)
    }
    // De-click the outgoing shot. The game already fades in the incoming master.
    const duration = ctx.length / rate
    const last = (sample(end - 1) - offset) / rate
    if (duration - last > 0.004) trim.gain.setValueAtTime(frames[end - 1].gain ?? 1, duration - 0.004)
    trim.gain.linearRampToValueAtTime(0, duration)

    const shot = await ctx.startRendering()
    for (let c = 0; c < 2; c++) result.copyToChannel(shot.getChannelData(c), c, offset)
    start = end
  }
  return result
}
