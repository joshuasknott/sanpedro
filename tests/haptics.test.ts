import assert from 'node:assert/strict'
import test from 'node:test'
import { Controls } from '../src/game/controls.ts'
import { Haptics } from '../src/game/haptics.ts'
import type { Session, Screen } from '../src/game/session.ts'
import type { Cue } from '../src/sound/events.ts'

function fixture(t: test.TestContext) {
  const page = { hidden: false, focused: true, hasFocus: () => page.focused, querySelectorAll: () => [] }
  const mock = (target: object, key: string, value: unknown) => {
    const old = Object.getOwnPropertyDescriptor(target, key)
    Object.defineProperty(target, key, { value, configurable: true })
    t.after(() => {
      if (old) Object.defineProperty(target, key, old)
      else Reflect.deleteProperty(target, key)
    })
  }
  mock(globalThis, 'document', page)
  const played: (GamepadEffectParameters & { type: string })[] = []
  let resets = 0
  const actuator = {
    effects: ['dual-rumble'],
    playEffect(type: string, options: GamepadEffectParameters) {
      played.push({ ...options, type })
      return Promise.resolve('complete')
    },
    reset() {
      resets++
      return Promise.resolve('complete')
    },
  }
  const pad = {
    index: 0,
    id: 'test',
    mapping: 'standard',
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
    vibrationActuator: actuator as unknown,
  }
  const game = {
    screen: 'drive' as Screen,
    get playing() {
      return ['drive', 'golf', 'skim'].includes(this.screen)
    },
    walking: false,
    car: { gear: 1, speed: 15, boosting: false, impact: 0 },
    cues: [] as Cue[],
  }
  const haptics = new Haptics()
  function frame(now: number, cues: Cue[] = [], enabled = true) {
    game.cues = [...cues]
    haptics.update(game as Session, pad as Gamepad, enabled, now)
    assert.deepEqual(game.cues, cues)
  }
  return { game, pad, page, actuator, haptics, played, frame, resets: () => resets, mock }
}

test('an idle pad, drift and unrelated buttons never adopt keyboard driving events', (t) => {
  const { frame, game, pad, played } = fixture(t)
  pad.axes[0] = 0.19
  pad.buttons[7].value = 0.03
  pad.buttons[3].pressed = true
  frame(0)
  game.car.gear++
  game.car.boosting = true
  frame(300, ['crash'])
  pad.buttons[7].value = 1
  frame(600)
  assert.equal(played.length, 0)
})

test('brief driving pulses prioritise crash cues and drop edges inside the cooldown', (t) => {
  const { frame, game, pad, played } = fixture(t)
  pad.buttons[7].value = 0.7
  frame(0)
  game.car.gear++
  frame(100)
  pad.buttons[5].pressed = game.car.boosting = true
  frame(150)
  frame(500)
  assert.equal(played.length, 1)
  game.car.boosting = false
  frame(600)
  game.car.boosting = true
  frame(650)
  frame(1000)
  game.car.gear++
  frame(1200, ['crash', 'crash'])
  frame(1600)
  assert.equal(played.length, 3)
  const [shift, boost, crash] = played
  assert.ok(shift.duration! < boost.duration! && boost.duration! < crash.duration!)
  for (const pulse of played) {
    assert.equal(pulse.type, 'dual-rumble')
    assert.ok(pulse.duration! > 0 && pulse.duration! <= 100)
    assert.ok(pulse.strongMagnitude! <= 0.5 && pulse.weakMagnitude! <= 0.5)
  }
})

test('only a recent swing can produce one delayed golf or skim contact', (t) => {
  const { frame, game, pad, played } = fixture(t)
  for (const [start, screen, cue] of [
    [0, 'golf', 'strike'],
    [3000, 'golf', 'putt'],
    [6000, 'skim', 'toss'],
  ] as const) {
    game.screen = screen
    frame(start, [cue])
    pad.buttons[0].pressed = true
    frame(start + 100)
    pad.buttons[0].pressed = false
    frame(start + 120, ['tick'])
    frame(start + 940, [cue])
    frame(start + 1180, [cue])
    pad.buttons[0].pressed = true
    frame(start + 1300)
    pad.buttons[0].pressed = false
    frame(start + 2600, [cue])
  }
  assert.equal(played.length, 3)
  assert.ok(played[1].duration! < played[0].duration!)
})

test('interruptions stop pending output once and discard swing state across reconnects', (t) => {
  const { frame, pad, game, page, played, resets, haptics } = fixture(t)
  pad.buttons[7].value = 1
  frame(0, ['crash'])
  frame(10, ['crash'], false)
  frame(300, ['crash'], false)
  assert.equal(resets(), 1)
  game.screen = 'pause'
  frame(600, ['crash'])
  game.screen = 'drive'
  game.walking = true
  frame(900, ['crash'])
  game.walking = false
  page.hidden = true
  frame(1200, ['crash'])
  page.hidden = page.focused = false
  frame(1500, ['crash'])
  page.focused = true
  pad.mapping = ''
  frame(1800, ['crash'])
  pad.mapping = 'standard'
  game.screen = 'golf'
  pad.buttons[0].pressed = true
  frame(2100)
  pad.connected = false
  frame(2200)
  pad.connected = true
  pad.buttons[0].pressed = false
  frame(2500, ['strike'])
  assert.equal(played.length, 1)
  game.screen = 'drive'
  frame(2800, ['crash'])
  haptics.stop()
  haptics.stop()
  assert.equal(played.length, 2)
  assert.equal(resets(), 2)
})

test('unavailable, throwing and rejecting actuators leave gameplay and later effects intact', async (t) => {
  const { frame, pad, actuator, played, haptics } = fixture(t)
  pad.buttons[7].value = 1
  pad.vibrationActuator = undefined
  frame(0, ['crash'])
  pad.vibrationActuator = { ...actuator, effects: ['trigger-rumble'] }
  frame(300, ['crash'])
  pad.vibrationActuator = {
    playEffect() {
      throw new Error('unsupported')
    },
  }
  frame(600, ['crash'])
  const reject = () => Promise.reject(new Error('disconnected'))
  pad.vibrationActuator = { playEffect: reject, reset: reject }
  frame(900, ['crash'])
  haptics.stop()
  pad.vibrationActuator = { ...actuator, effects: undefined }
  frame(1200, ['crash'])
  await new Promise<void>((resolve) => setImmediate(resolve))
  assert.equal(played.length, 1)
})

test('controls expose only the selected standard pad after menu confirmation and focus recovery', (t) => {
  const { pad, mock, game } = fixture(t)
  const root = new EventTarget() as HTMLElement
  mock(globalThis, 'window', root)
  mock(navigator, 'getGamepads', () => [null, { ...pad, mapping: '' }, pad])
  game.screen = 'pause'
  const controls = new Controls(
    root,
    root,
    () => game.playing,
    () => {
      game.screen = 'drive'
    },
    () => {},
    () => {},
  )
  pad.buttons[0].pressed = true
  controls.read(0)
  assert.equal(controls.hapticPad, undefined)
  pad.buttons[0].pressed = false
  controls.read(0)
  assert.equal(controls.hapticPad, pad)
  controls.setEnabled(false)
  assert.equal(controls.hapticPad, undefined)
  controls.setEnabled(true)
  pad.buttons[7].value = 1
  controls.read(0)
  assert.equal(controls.hapticPad, undefined)
  pad.buttons[7].value = 0
  pad.axes[0] = 0.8
  controls.read(0)
  controls.read(0)
  assert.equal(controls.hapticPad, undefined)
  pad.axes[0] = 0
  controls.read(0)
  assert.equal(controls.hapticPad, pad)
  pad.connected = false
  controls.read(0)
  assert.equal(controls.hapticPad, undefined)
})
