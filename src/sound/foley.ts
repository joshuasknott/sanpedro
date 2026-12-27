import { gardenFloor } from '../azahar/floor.ts'
import type { Session } from '../game/session.ts'
import { clamp, damp, distance, ease, mix, random } from '../math.ts'
import type { Streets } from '../world/town.ts'
import { seaHeight, surroundings } from './ambient.ts'
import type { events } from './events.ts'

// Golf also sets walking. Only free movement on the drive screen can make
// a footfall. Keep the fixed-step clock and position, never the live walker.
export function footSound(g: Readonly<Session>): Frame {
  if (!g.active || g.golf) return
  const { x, z, speed } = g.walker
  return {
    x,
    z,
    speed,
    time: g.time,
    walking: g.walking,
    relocation: g.relocation,
    deck: g.deck,
    streets: g.streets,
    listener: g.options.muted ? undefined : surroundings(g),
  }
}

type Frame =
  | {
      x: number
      z: number
      speed: number
      time: number
      walking: boolean
      relocation: number
      deck: number | undefined
      streets: Streets
      listener?: ReturnType<typeof surroundings>
    }
  | undefined
type Surface = 'ground' | 'asphalt' | 'sand' | 'bridge'
type Contact = { surface: Surface; pace: number; side: number; depth?: number }
type Hit = Contact | 'enter' | 'exit'
const dampRange = 0.1

function contact(frame: NonNullable<Frame>, pace: number, side: number): Contact {
  const { x, z, streets } = frame
  // Crossing.step also supplies a deck height for the church steps.
  if (frame.deck !== undefined) return { surface: z < -700 ? 'asphalt' : 'bridge', pace, side }
  const garden = gardenFloor(x, z, streets)
  if (garden) return { surface: garden.sound, pace, side }
  // Query the actual paving triangle only on contact, even near the shore.
  const hit = { kind: 0 }
  const y = streets.index?.sample(x, z, hit)
  if (hit.kind !== 9) return { surface: hit.kind === 1 || hit.kind === 6 ? 'asphalt' : 'ground', pace, side }
  // Low sand along the Guadalmina and Calle 12 frontage only. Keep the
  // signed water depth with the strike so the audio clock can't shift it.
  if (x >= -1510 && x <= -1047 && y !== undefined && y < 0.5 && Math.abs(streets.shore(x) - z) < 8) {
    const depth = seaHeight(streets, x, z, frame.time) - y
    if (depth > -dampRange) return { surface: 'sand', pace, side, depth }
  }
  return { surface: 'sand', pace, side }
}

export class Footfalls {
  private previous?: Frame
  private speed = 0
  private phase = 0.2
  private door = false

  // The successful interaction is explicit. Rescue also flips walking and
  // increments relocation, even when standing right beside the car.
  doorCue() {
    this.door = true
  }

  update(frame?: Frame): Hit | undefined {
    const prev = this.previous,
      door = this.door
    this.previous = frame
    this.door = false
    if (!frame || !prev || prev.relocation !== frame.relocation || !frame.walking || !prev.walking) {
      this.speed = 0
      this.phase = 0.2
      if (door && frame && prev && frame.walking !== prev.walking && frame.relocation === prev.relocation + 1) {
        return frame.walking ? 'exit' : 'enter'
      }
      return
    }
    const dt = frame.time - prev.time
    if (dt === 0) return
    const travel = distance(frame, prev)
    // Input speed persists against walls. Limit it to post-collision motion
    // and never accumulate a backlog from jumps or a suspended simulation.
    if (dt < 0 || dt > 0.15 || travel > 6 * dt + 0.01 || travel < 0.12 * dt) {
      this.speed = 0
      return
    }
    // Match walker/index.ts: one stride is two contacts.
    const step = Math.min(dt, 0.1)
    const pace = damp(this.speed, Math.min(Math.abs(frame.speed), travel / dt), 26, step)
    this.speed = pace
    const stride = mix(1.73, 2.86, ease((pace - 2.28) / (5.5 - 2.28)))
    const frequency = Math.max(pace / stride, Math.sqrt(clamp(pace / 2.3)) * 1.18)
    const prevSide = this.phase < 0.5
    this.phase = (this.phase + step * frequency) % 1
    if (prevSide !== this.phase < 0.5 && pace > 0.2) {
      return contact(frame, pace, prevSide ? -1 : 1)
    }
  }
}

export function foley() {
  const rand = random(713)
  return (fx: Pick<ReturnType<typeof events>, 'tone' | 'burst'>, t: number, hit: Hit) => {
    const pitch = 0.94 + 0.12 * rand()
    if (typeof hit === 'string') {
      // Metal catch, second detent and the low panel resonance. The seal
      // damps the latch inside the cabin, leaving a heavier closing thump.
      const inside = hit === 'enter'
      fx.burst(t, 0.043, inside ? 0.14 : 0.22, 2760 * pitch, 940)
      const at = t + (inside ? 0.052 : 0.029) + rand() * 0.008
      fx.burst(at, 0.065, 0.23, (inside ? 920 : 1680) * pitch, 470)
      fx.burst(at + 0.004, 0.19, inside ? 0.51 : 0.33, 215 * pitch, 78)
      fx.tone(at + 0.005, 0.14, inside ? 0.055 : 0.032, 106 * pitch, 61)
      return
    }

    const { surface, pace, side } = hit
    const pressure = 0.9 + rand() * 0.16 + side * 0.035 + 0.35 * ease((pace - 2.3) / 3.3)
    const weight = Math.sqrt(clamp(pace / 2.3)) * pressure
    const roll = t + mix(0.046, 0.019, clamp(pace / 5.6)) + rand() * 0.009
    const sand = surface === 'sand',
      hard = surface === 'asphalt'
    // Heel, then the sole rolling forward. Sand trades the impact for a
    // longer grainy scrape, while boards ring briefly beneath the heel.
    fx.burst(t, 0.12, weight * (sand ? 0.13 : 0.32), (hard ? 295 : 185) * pitch, 87)
    if (sand) {
      // Compact grains lose their long, bright scrape as the wash approaches.
      // Once submerged, the heel throws spray and traps a small pocket of air.
      const depth = hit.depth ?? -dampRange
      const dampness = ease((depth + dampRange) / dampRange)
      const water = ease(depth / 0.09)
      fx.burst(
        t + 0.004,
        mix(0.105, 0.066, water),
        weight * mix(0.091, 0.24, water),
        mix(1230, 3680, water) * pitch,
        580,
      )
      fx.burst(
        roll,
        mix(0.21, 0.109, dampness),
        weight * mix(0.23, 0.15, dampness),
        (810 + rand() * 450) * pitch,
        mix(2460, 290, dampness),
      )
      if (water > 0) fx.tone(roll + 0.009, 0.046, weight * water * 0.019, 335 * pitch, 730 * pitch)
      return
    }
    fx.burst(t + 0.004, hard ? 0.055 : 0.105, weight * (hard ? 0.155 : 0.091), (hard ? 2340 : 1230) * pitch, 580)
    fx.burst(roll, 0.125, weight * 0.112, (810 + rand() * 450) * pitch, 410)
    if (surface === 'bridge') fx.tone(t + 0.006, 0.119, 0.026 * weight, 172 * pitch, 129 * pitch)
  }
}
