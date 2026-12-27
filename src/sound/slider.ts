import { east, local, south, walls } from '../azahar/site.ts'
import type { Session } from '../game/session.ts'
import { clamp, ease, type Point } from '../math.ts'
import type { DriveInput } from './index.ts'

// Test the line to the moving stile against the house in its own frame.
// The open porticos are deliberately outside this outline.
function screened(p: Point, q: Point) {
  const dx = q.x - p.x,
    dz = q.z - p.z
  for (let i = 0, j = walls.length - 1; i < walls.length; j = i++) {
    const [x, z] = walls[j],
      [xx, zz] = walls[i]
    const u = xx - x,
      v = zz - z
    const det = dx * v - dz * u
    if (Math.abs(det) < 1e-8) continue
    const t = ((x - p.x) * v - (z - p.z) * u) / det
    const s = ((x - p.x) * dz - (z - p.z) * dx) / det
    if (t > 0 && t < 1 && s >= 0 && s <= 1) return true
  }
  return false
}

export function nearbySlider(g: Readonly<Session>) {
  const { x, z, yaw } = g.focus
  if (g.trial || Math.abs(x - east) > 58 || Math.abs(z - south) > 48) return
  // The two 16 m listening radii don't overlap. edge starts at the fixed
  // pocket, and its other end moves with the panel, even while reversing.
  for (const gate of g.garden.gates) {
    const { edge, length, offset } = gate
    const dx = edge.x + edge.dx - x,
      dz = edge.z + edge.dz - z
    const d2 = dx * dx + dz * dz
    if (d2 >= 16 ** 2) continue
    const p = local(x, z)
    const along = (p.x - gate.x) * gate.dx + (p.z - gate.z) * gate.dz
    const behindPier = along < -0.4 || along > length + 0.4
    const clear = screened(p, gate.point(offset)) ? 0.17 : behindPier ? 0.54 : 1
    return {
      east: gate === g.garden.east,
      offset,
      length,
      clear,
      level: (clear * ease((16 - Math.sqrt(d2)) / 10)) / Math.sqrt(1 + d2 / 14),
      pan: (0.78 * (dx * Math.cos(yaw) - dz * Math.sin(yaw))) / Math.sqrt(2 + d2),
    }
  }
}

type Slider = NonNullable<ReturnType<typeof nearbySlider>>

// A low geared drive under the rolling track. Use one short-lived pair of
// sources per movement. Refresh the stop time only while travel continues.
function motor(ctx: AudioContext, mix: AudioNode, noise: AudioBuffer, t: number) {
  const pan = ctx.createStereoPanner(),
    tone = ctx.createOscillator(),
    track = ctx.createBufferSource()
  const hum = ctx.createGain(),
    roll = ctx.createGain(),
    band = ctx.createBiquadFilter()
  pan.channelCount = 1
  pan.channelCountMode = 'explicit'
  band.type = 'bandpass'
  band.Q.value = 1.28
  track.buffer = noise
  track.loop = true
  hum.gain.value = roll.gain.value = 0
  track.connect(band).connect(roll).connect(pan)
  tone.connect(hum).connect(pan)
  pan.connect(mix)
  tone.frequency.value = 108
  tone.start(t)
  track.start(t, t % noise.duration)
  return {
    run(at: number, gate: Slider, velocity: number, gain: number) {
      const speed = Math.sqrt(clamp(Math.abs(velocity) / 9))
      const pitch = (gate.east ? 102 : 111) + (velocity > 0 ? 45 : 34) * speed
      pan.pan.setTargetAtTime(gate.pan, at, 0.025)
      tone.frequency.setTargetAtTime(pitch, at, 0.045)
      hum.gain.setTargetAtTime(gain * speed * 0.009, at, 0.025)
      band.frequency.setTargetAtTime(270 + gate.clear * speed * 515, at, 0.028)
      roll.gain.setTargetAtTime(gain * speed * 0.135, at, 0.022)
      tone.stop(at + 0.3)
      track.stop(at + 0.3)
    },
    stop(at: number, contact = 0) {
      hum.gain.setTargetAtTime(0, at, 0.011)
      if (contact) {
        band.frequency.setTargetAtTime(186, at, 0.003)
        roll.gain.setTargetAtTime(contact, at, 0.002)
      }
      roll.gain.setTargetAtTime(0, at + (contact ? 0.007 : 0), contact ? 0.019 : 0.008)
      tone.stop(at + 0.08)
      track.stop(at + 0.12)
    },
  }
}

export function sliderAudio(ctx: AudioContext, mix: AudioNode, noise: AudioBuffer) {
  let previous: DriveInput['foot']
  let voice: ReturnType<typeof motor> | undefined
  let lastMotion = -1
  return (t: number, input?: DriveInput) => {
    if (voice && t - lastMotion >= 0.3) voice = undefined
    const frame = input?.foot,
      last = previous
    const gate = frame?.listener?.slider,
      before = last?.listener?.slider
    previous = gate ? frame : undefined
    if (
      !gate ||
      !before ||
      !frame ||
      !last ||
      !input ||
      before.east !== gate.east ||
      last.relocation !== frame.relocation ||
      frame.time < last.time ||
      frame.time - last.time > 0.25
    ) {
      voice?.stop(t)
      voice = undefined
      return
    }
    const dt = frame.time - last.time
    if (!dt) return
    const velocity = (gate.offset - before.offset) / dt
    const gain = gate.level * (input.walking ? 1 : input.cockpit ? 0.36 : 0.81) * (input.rain ? 0.83 : 1)
    const arrived = gate.offset === 0 || gate.offset === gate.length
    if (!velocity || arrived) {
      // A soft bumper at the pocket and a slightly firmer closing catch.
      // No catch on a reversal, held opening, teleport or resumed frame.
      voice?.stop(t, arrived && velocity ? gain * (velocity > 0 ? 0.19 : 0.28) : 0)
      voice = undefined
      return
    }
    voice ??= motor(ctx, mix, noise, t)
    voice.run(t, gate, velocity, gain)
    lastMotion = t
  }
}
