import type { Session } from './session.ts'

// Duration in milliseconds, followed by the two motor magnitudes.
const pulses = {
  crash: [90, 0.45, 0.27],
  boost: [55, 0.2, 0.14],
  shift: [32, 0.09, 0.18],
  strike: [46, 0.16, 0.28],
  putt: [25, 0.04, 0.12],
  toss: [34, 0.06, 0.17],
} as const
type Pulse = keyof typeof pulses

export class Haptics {
  private pad?: Gamepad
  private screen?: Session['screen']
  private gear?: number
  private boosting = false
  private swingUntil = -Infinity
  private next = 0
  private playing?: { actuator: GamepadHapticActuator }

  stop() {
    this.pad = undefined
    this.gear = undefined
    this.swingUntil = -Infinity
    const active = this.playing
    this.playing = undefined
    try {
      void active?.actuator.reset?.().catch(() => {})
    } catch {
      // Disconnect or loss of focus can invalidate the actuator immediately.
    }
  }

  // Called once per frame, before the audio queue is drained.
  update(game: Session, pad: Gamepad | undefined, enabled: boolean, now = performance.now()) {
    if (
      !enabled ||
      !pad?.connected ||
      pad.mapping !== 'standard' ||
      !game.playing ||
      (game.screen === 'drive' && game.walking) ||
      document.hidden ||
      !document.hasFocus()
    ) {
      if (this.pad) this.stop()
      return
    }
    if (
      this.pad &&
      (!this.pad.connected || this.pad.index !== pad.index || this.pad.id !== pad.id || this.screen !== game.screen)
    )
      this.stop()
    this.pad = pad
    this.screen = game.screen

    const { car, cues } = game
    const action = pad.buttons[0]?.pressed
    let pulse: Pulse | undefined
    if (game.screen === 'drive') {
      const shift = this.gear !== undefined && this.gear > 0 && car.gear > 0 && this.gear !== car.gear
      const boost = this.gear !== undefined && car.boosting && !this.boosting
      this.gear = car.gear
      this.boosting = car.boosting
      // Require actual driving input, ignoring small stick and pedal drift.
      const bumper = pad.buttons[5]?.pressed
      const pedal = pad.buttons[6]?.value > 0.12 || pad.buttons[7]?.value > 0.12
      if (!action && !bumper && !pedal && !(Math.abs(pad.axes[0]) > 0.32)) return
      // Physics already thresholds impacts. A later tick may have cleared car.impact.
      if (cues.includes('crash')) pulse = 'crash'
      else if (boost && bumper) pulse = 'boost'
      else if (shift && car.speed > 2) pulse = 'shift'
    } else {
      // Contact follows A release by up to 820 ms. Allow one delayed cue.
      if (action) this.swingUntil = now + 1100
      if (now > this.swingUntil) return
      if (game.screen === 'golf') {
        if (cues.includes('strike')) pulse = 'strike'
        else if (cues.includes('putt')) pulse = 'putt'
      } else if (game.screen === 'skim' && cues.includes('toss')) pulse = 'toss'
      if (pulse) this.swingUntil = -Infinity
    }
    if (!pulse || now < this.next) return
    this.next = now + 200
    void this.play(pad, pulse)
  }

  private async play(pad: Gamepad, pulse: Pulse) {
    const [duration, strongMagnitude, weakMagnitude] = pulses[pulse]
    let active
    try {
      const actuator = pad.vibrationActuator as GamepadHapticActuator & { effects?: readonly string[] }
      if (
        typeof actuator?.playEffect !== 'function' ||
        (actuator.effects && !actuator.effects.includes('dual-rumble'))
      )
        return
      active = this.playing = { actuator }
      await actuator.playEffect('dual-rumble', { duration, strongMagnitude, weakMagnitude })
    } catch {
      // Devices may throw or reject even after feature detection.
    } finally {
      if (this.playing === active) this.playing = undefined
    }
  }
}
