import { clamp, mix, turn } from '../math.ts'

interface Frame {
  x: number
  z: number
  yaw: number
  speed: number
  steer: number
  braking: boolean
  progress: number
}

export type Pace = {
  time: number
  splits: number[]
  sample(seconds: number): Frame
}

function playback(splits: number[], ticks: number[], frames: Frame[]): Pace {
  const time = splits[splits.length - 1]
  return {
    time,
    splits,
    sample(seconds) {
      // Snap only floating point clock noise at fixed-step boundaries so that
      // a brake transition takes effect on the same tick as the recorded car.
      const t = clamp(seconds || 0, 0, time) * 120
      const tick = Math.abs(t - Math.round(t)) < 1e-6 ? Math.round(t) : t
      let lo = 0,
        hi = ticks.length - 1
      while (lo + 1 < hi) {
        const mid = (lo + hi) >>> 1
        if (ticks[mid] <= tick) lo = mid
        else hi = mid
      }
      const a = frames[lo],
        b = frames[hi]
      if (tick === ticks[hi]) return { ...b }
      const f = (tick - ticks[lo]) / (ticks[hi] - ticks[lo])
      return {
        x: mix(a.x, b.x, f),
        z: mix(a.z, b.z, f),
        yaw: turn(a.yaw + turn(b.yaw - a.yaw) * f),
        speed: mix(a.speed, b.speed, f),
        steer: mix(a.steer, b.steer, f),
        braking: a.braking,
        progress: mix(a.progress, b.progress, f),
      }
    },
  }
}

// PAC1, little endian. See scripts/qa/record-pace.ts for the matching writer.
// Each run stores its gate ticks (finish last), origin in mm and 13-byte frames.
export function decodePace(buffer: ArrayBuffer): Record<string, Pace> {
  const data = new DataView(buffer)
  const runs: Record<string, Pace> = Object.create(null)
  let offset = 0
  const byte = () => data.getUint8(offset++)
  const short = () => {
    offset += 2
    return data.getUint16(offset - 2, true)
  }
  const signed = () => {
    offset += 2
    return data.getInt16(offset - 2, true)
  }
  const origin = () => {
    offset += 4
    return data.getInt32(offset - 4, true)
  }
  const invalid = () => {
    throw Error('Invalid pace recording')
  }
  if (data.getUint32(0) !== 0x50414331) invalid()
  offset = 4
  const count = byte()
  if (!count) invalid()
  for (let i = 0; i < count; i++) {
    const id = String.fromCharCode(...Array.from({ length: byte() }, byte))
    if (!/^[a-z]+$/.test(id) || runs[id]) invalid()
    const splits: number[] = []
    const gates = byte()
    for (let j = 0; j < gates; j++) {
      const seconds = short() / 120
      if (seconds <= (splits[j - 1] ?? 0)) invalid()
      splits.push(seconds)
    }
    const length = short()
    if (!gates || length < 2 || offset + 8 + length * 13 > buffer.byteLength) invalid()
    const frames: Frame[] = [],
      ticks: number[] = []
    let x = origin(),
      z = origin(),
      progress = 0,
      tick = 0
    for (let j = 0; j < length; j++) {
      const flags = byte(),
        delta = flags & 127
      if (j === 0 ? delta !== 0 : delta === 0 || delta > 12) invalid()
      tick += delta
      ticks.push(tick)
      x += signed()
      z += signed()
      progress += signed()
      frames.push({
        x: x / 1000,
        z: z / 1000,
        progress: progress / 1000,
        yaw: signed() / 10000,
        speed: short() / 1000,
        steer: signed() / 10000,
        braking: !!(flags & 128),
      })
    }
    if (tick / 120 !== splits[gates - 1]) invalid()
    runs[id] = playback(splits, ticks, frames)
  }
  if (offset !== buffer.byteLength) invalid()
  return runs
}
