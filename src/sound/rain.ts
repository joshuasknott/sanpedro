import { random, TAU } from '../math.ts'

// Render once on the first shower. Wrapping each tail into the start keeps
// the loop continuous, with no per-drop nodes or dependence on frame rate.
export function rainSample(ctx: BaseAudioContext) {
  const rate = 16000
  const buffer = ctx.createBuffer(2, rate * 8.3, rate)
  const left = buffer.getChannelData(0),
    right = buffer.getChannelData(1)
  const rand = random(3417)
  for (let i = 0; i < left.length; i++) {
    left[i] = 0.1 * (rand() * 2 - 1)
    right[i] = 0.1 * (rand() * 2 - 1)
  }

  // A scattering of close impacts over the distant, diffuse shower. Larger
  // drops ring lower and longer. Excite a short resonance with the splatter.
  for (let drop = 0; drop < 970; drop++) {
    let index = Math.floor(rand() * left.length)
    const size = rand()
    const gain = 0.08 + 0.36 * size ** 3
    const pan = 0.1 + 0.8 * rand()
    const l = gain * Math.sqrt(1 - pan),
      r = gain * Math.sqrt(pan)
    const hz = 1150 + 2400 * (1 - size) + rand() * 1200
    const pole = 1.72 * Math.cos((TAU * hz) / rate)
    const decay = Math.exp(-1 / (rate * (0.002 + 0.004 * size)))
    let prev = 0,
      older = 0,
      amp = 1,
      attack = 0
    while (amp > 0.004) {
      const noise = rand() * 2 - 1
      const ring = noise + pole * prev - 0.86 ** 2 * older
      older = prev
      prev = ring
      const hit = attack * amp * (0.48 * noise + 0.24 * ring)
      left[index] += hit * l
      right[index] += hit * r
      if (++index === left.length) index = 0
      attack += 0.32 * (1 - attack)
      amp *= decay
    }
  }
  return buffer
}
