import test from 'node:test'
import assert from 'node:assert/strict'
import { GameApp } from '../src/app.ts'
import { Session } from '../src/game/session.ts'
import { Interface } from '../src/ui/panel.ts'
import { loadStreets } from './fixture.ts'
import { Controls, type Action } from '../src/game/controls.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { Round } from '../src/links/round.ts'
import { bindGolf } from '../src/links/panel.ts'

function fixture(t: test.TestContext, onAction?: (a: Action) => void) {
  const events = new EventTarget()
  const buttons = Array.from({ length: 17 }, () => ({ value: 0, pressed: false }))
  const axes = [0, 0, 0, 0]
  const actions: string[] = []
  const look: number[] = []
  const game = { playing: true, walking: false }
  const pad = { mapping: 'standard', connected: true, buttons, axes, timestamp: 0 }
  function mock(target: object, key: string, value: unknown) {
    const old = Object.getOwnPropertyDescriptor(target, key)
    Object.defineProperty(target, key, { configurable: true, value })
    t.after(() => {
      if (old) Object.defineProperty(target, key, old)
      else Reflect.deleteProperty(target, key)
    })
  }
  mock(globalThis, 'window', events)
  mock(globalThis, 'document', { querySelectorAll: () => [] })
  mock(globalThis, 'HTMLButtonElement', class {})
  mock(navigator, 'getGamepads', () => [pad])
  const cell = { dataset: { key: 'KeyS' }, setPointerCapture() {}, classList: { add() {}, remove() {} } }
  const attributes = new Map<string, string>()
  const bolt = Object.assign(new EventTarget(), {
    ...cell,
    dataset: { key: 'ShiftLeft' },
    setAttribute: (name: string, value: string) => attributes.set(name, value),
    removeAttribute: (name: string) => attributes.delete(name),
  })
  Object.assign(events, {
    closest: () => (cell.dataset.key === 'ShiftLeft' ? bolt : cell),
    querySelector: () => bolt,
  })
  const root = events as HTMLElement
  const controls = new Controls(
    root,
    root,
    () => game.playing,
    (a) => {
      actions.push(a)
      onAction?.(a)
      if (a === 'confirm') game.playing = true
    },
    (x, y) => look.push(x, y),
    () => {},
    undefined,
    () => game.playing && game.walking,
  )
  const dispatch = (type: string, timeStamp: number, props: object) => {
    const event = Object.assign(new Event(type), props)
    Object.defineProperty(event, 'timeStamp', { value: timeStamp })
    events.dispatchEvent(event)
  }
  const key = (code: string, down: boolean, at: number) => dispatch(down ? 'keydown' : 'keyup', at, { code })
  const touch = (type: string, at: number, pointerId = 7, key = 'KeyS') => {
    cell.dataset.key = key
    dispatch(type, at, { pointerId, pointerType: 'touch' })
  }
  const button = (n: number, value: number) => (buttons[n] = { value, pressed: value > 0.5 })
  return {
    controls,
    key,
    touch,
    button,
    axes,
    actions,
    look,
    game,
    pad,
    pressed: () => attributes.get('aria-pressed'),
  }
}

test('on foot the touch bolt toggles pace independently of steering and pedal holds', (t) => {
  const { controls, touch, key, button, game, pressed } = fixture(t)
  game.walking = true
  controls.flush()
  assert.equal(pressed(), 'false')
  function tap(at: number) {
    touch('pointerdown', at, 3, 'ShiftLeft')
    touch('pointerup', at + 1, 3, 'ShiftLeft')
    touch('lostpointercapture', at + 2, 3, 'ShiftLeft')
  }
  tap(1)
  assert.equal(pressed(), 'true')
  assert.equal(controls.read(0).gas, 0)
  key('KeyW', true, 5)
  assert.equal(controls.read(0).boost, false)
  key('ShiftLeft', true, 6)
  assert.equal(controls.read(0).boost, true)
  key('ShiftLeft', false, 7)
  key('KeyW', false, 7)
  button(7, 1)
  assert.equal(controls.read(0).boost, false)
  button(5, 1)
  assert.equal(controls.read(0).boost, true)
  button(5, 0)
  button(7, 0)
  controls.read(0)
  touch('pointerdown', 10, 1, 'KeyW')
  touch('pointerdown', 11, 2, 'KeyA')
  const running = controls.tick(12)
  assert.equal(running.gas, 1)
  assert.equal(running.steer, 1)
  assert.equal(running.boost, true)
  tap(13)
  assert.equal(pressed(), 'false')
  assert.equal(controls.tick(16).boost, false)
  tap(17)
  touch('pointerup', 20, 1, 'KeyW')
  assert.equal(controls.tick(21).gas, 0)
  assert.equal(pressed(), 'true')
  touch('pointercancel', 22, 2, 'KeyA')
  assert.equal(pressed(), 'false')
})

test('interruptions clear touch running and the driving bolt still requires a hold', (t) => {
  const { controls, touch, game, pressed } = fixture(t)
  game.walking = true
  for (const reason of ['reset', 'blur', 'menu', 'capture', 'car']) {
    touch('pointerdown', 1, 3, 'ShiftLeft')
    touch('pointerup', 2, 3, 'ShiftLeft')
    assert.equal(pressed(), 'true')
    if (reason === 'reset') controls.flush()
    if (reason === 'blur') {
      controls.setEnabled(false)
      controls.setEnabled(true)
    }
    if (reason === 'menu') {
      game.playing = false
      controls.read(0)
      game.playing = true
    }
    if (reason === 'capture') {
      touch('pointerdown', 3, 3, 'ShiftLeft')
      touch('lostpointercapture', 4, 3, 'ShiftLeft')
    }
    if (reason === 'car') game.walking = false
    controls.read(0)
    assert.equal(pressed(), game.walking ? 'false' : undefined, reason)
  }
  touch('pointerdown', 5, 3, 'ShiftLeft')
  assert.equal(controls.tick(6).boost, true)
  touch('pointerup', 7, 3, 'ShiftLeft')
  assert.equal(controls.tick(8).boost, false)
  assert.equal(pressed(), undefined)
})

test('a frame gap preserves keyboard and touch taps for their ticks, without replaying commands', (t) => {
  const { controls, key, touch, actions } = fixture(t)
  controls.read(0, 0)
  key('KeyA', true, 10)
  touch('pointerdown', 20)
  key('KeyC', true, 30)
  key('KeyC', false, 35)
  touch('pointerup', 70)
  touch('lostpointercapture', 71)
  key('KeyA', false, 90)
  controls.read(0.1, 100)
  const inputs = Array.from({ length: 12 }, (_, i) => controls.tick((i + 1) * 1000 * fixedDt))
  assert.equal(inputs.filter((i) => i.steer === 1).length, 9)
  assert.equal(inputs.filter((i) => i.brake === 1).length, 6)
  assert.equal(inputs.at(-1)!.steer, 0)
  assert.deepEqual(actions, ['camera'])
})

test('cancel, focus loss, menus and a safety-clamped frame discard queued taps', (t) => {
  const { controls, key, touch, game } = fixture(t)
  for (const end of ['pointercancel', 'lostpointercapture']) {
    touch('pointerdown', 1)
    touch(end, 2)
    assert.equal(controls.tick(10).brake, 0)
  }
  for (const reason of ['blur', 'menu', 'clamp']) {
    key('KeyW', true, 11)
    key('KeyW', false, 15)
    if (reason === 'blur') {
      controls.setEnabled(false)
      controls.setEnabled(true)
    }
    game.playing = reason !== 'menu'
    controls.read(reason === 'clamp' ? 0.12 : 0.02, 150)
    game.playing = true
    assert.equal(controls.tick(150).gas, 0)
  }
})

test('a sampled A press survives a frame without a physics tick and analogue steering stays current', (t) => {
  const { controls, button, axes } = fixture(t)
  button(0, 1)
  controls.read(1 / 144, 1000 / 144)
  button(0, 0)
  controls.read(1 / 144, 2000 / 144)
  assert.equal(controls.tick(1000 / 120).slide, true)
  assert.equal(controls.tick(2000 / 120).slide, false)
  for (let i = 1; i <= 144; i++) {
    axes[0] = 0.2 + i / 200
    const now = controls.read(1 / 144, 20 + (i * 1000) / 144)
    if (i % 6 !== 1) assert.equal(controls.tick(20 + (i * 1000) / 144).steer, now.steer)
  }
})

test('stick drift after blur cannot block fresh commands or pedals, or leak held controls', (t) => {
  const { controls, button, axes, game, actions, look } = fixture(t)
  game.playing = false
  controls.setEnabled(false)
  axes.splice(0, 4, 0.16, 0.95, -0.16, 1)
  button(0, 1)
  button(7, 1)
  controls.setEnabled(true)
  assert.equal(controls.read(1 / 60).gas, 0)
  button(0, 0)
  controls.read(1 / 60)
  assert.deepEqual(actions, [])
  button(7, 0)
  controls.read(1 / 60)
  button(0, 1)
  button(7, 1)
  const input = controls.read(1 / 60)
  assert.deepEqual(actions, ['confirm'])
  assert.equal(input.slide, false)
  assert.equal(input.steer, 0)
  assert.equal(input.gas, 1)
  assert.deepEqual(look, [])
  axes[0] = -1
  axes[3] = 0
  assert.equal(controls.read(1 / 60).steer, 1)
  axes[3] = 1
  controls.read(1 / 60)
  assert.ok(look[1] > 0)
})

const round = () => new Round(() => ({ y: 0, kind: 2, dx: 0, dz: 0 }), [])
test('a recent gamepad report distinguishes a 250 ms hold from a 233 ms poll interval', (t) => {
  const { controls, button, pad } = fixture(t)
  const r = round()
  for (let frame = 0; frame <= 12; frame++) {
    const end = (frame * 1000) / 30
    button(0, +(end >= 110 && end < 360))
    pad.timestamp = end >= 360 ? 360 : end >= 110 ? 110 : 0
    controls.read(1 / 30, end)
    for (let i = 3; i >= 0; i--) r.step(fixedDt, controls.tick(end - (i * 1000) / 120))
  }
  assert.equal(r.strokes, 1)
})

test('gamepad reports are timed against the full poll gap, even when physics is clamped', (t) => {
  const { controls, button, pad } = fixture(t)
  function sample(end: number, down: boolean, stamp: number) {
    button(0, +down)
    pad.timestamp = stamp
    controls.read(0.12, end)
    return controls.tick(end)
  }
  const r = round()
  r.step(fixedDt, sample(100, false, 0))
  r.step(fixedDt, sample(231, true, 110))
  r.step(fixedDt, sample(300, true, 110))
  r.step(fixedDt, sample(390, false, 360))
  assert.equal(r.strokes, 1)

  const tap = round()
  tap.step(fixedDt, sample(600, false, 360))
  tap.step(fixedDt, sample(650, true, 610))
  tap.step(fixedDt, sample(810, true, 610))
  tap.step(fixedDt, sample(941, false, 820))
  assert.equal(tap.phase, 'charge')
  assert.equal(tap.strokes, 0)
  assert.equal(sample(1050, true, 900).slideAt, 1050)
  assert.equal(sample(1150, false, 1200).slideAt, 1150)
})

test('losing a gamepad cancels its swing and requires a fresh press after reconnection', (t) => {
  const { controls, button, pad, key } = fixture(t)
  const r = round()
  const step = (end: number) => {
    controls.read(1 / 144, end)
    r.step(fixedDt, controls.tick(end))
  }
  step(100)
  button(0, 1)
  step(110)
  step(350)
  assert.equal(r.phase, 'charge')
  pad.connected = false
  controls.read(1 / 144, 360) // No physics tick before the next poll.
  step(367)
  assert.equal(r.phase, 'address')
  assert.equal(r.strokes, 0)
  pad.connected = true
  step(380)
  assert.equal(r.phase, 'address')
  button(0, 0)
  step(400)
  key('Space', true, 410)
  step(420)
  pad.connected = false
  step(430)
  assert.equal(r.phase, 'charge')
  key('Space', false, 660)
  step(670)
  assert.equal(r.strokes, 1)
})

test('Space uses the actual hold length across frame phases, including two taps during gaps', (t) => {
  const { controls, key } = fixture(t)
  for (const hz of [15, 30, 60, 144]) {
    for (const hold of [230, 239, 240, 250]) {
      const r = round()
      const events = [
        [103, true],
        [103 + hold, false],
      ] as const
      let index = 0,
        tick = 1
      for (let i = 0; i <= hz; i++) {
        const now = (i * 1000) / hz
        while (index < events.length && events[index][0] <= now) {
          const [at, on] = events[index++]
          key('Space', on, at)
        }
        controls.read(1 / hz, now)
        while ((tick * 1000) / 120 <= now) r.step(fixedDt, controls.tick((tick++ * 1000) / 120))
      }
      assert.equal(r.strokes, +(hold >= 240), hz + ' Hz, ' + hold + ' ms')
    }
  }
  const r = round()
  r.step(fixedDt, neutral())
  for (const start of [0, 500]) {
    key('Space', true, start + 10)
    key('Space', false, start + 90)
    controls.read(0.1, start + 100)
    for (let i = 1; i <= 12; i++) r.step(fixedDt, controls.tick(start + (i * 1000) / 120))
  }
  assert.equal(r.strokes, 1)
})

test('touch swing uses pointer duration even when the last simulated frame straddles release', () => {
  for (const ms of [230, 250]) {
    const r = round()
    const swing = { dataset: {}, setPointerCapture() {} } as unknown as HTMLButtonElement
    const layer = { querySelectorAll: (s: string) => (s === '[data-g]' ? [] : [swing]) }
    bindGolf({ querySelector: () => layer } as unknown as HTMLElement, r)
    const event = (timeStamp: number) =>
      ({ button: 0, pointerId: 1, timeStamp, preventDefault() {} }) as PointerEvent
    swing.onpointerdown!(event(100))
    r.step(ms === 230 ? 0.26 : 0.22, neutral())
    swing.onpointerup!(event(100 + ms))
    assert.equal(r.strokes, +(ms >= 240))
  }
})

test('cancelling a steering finger preserves the completed pedal tap, including recycled IDs', (t) => {
  const { controls, touch } = fixture(t)
  touch('pointerdown', 110, 1, 'KeyW')
  touch('pointerdown', 120, 2, 'KeyA')
  touch('pointerup', 165, 1)
  touch('pointercancel', 180, 2)
  touch('pointerdown', 181, 1, 'KeyS')
  touch('lostpointercapture', 182, 1)
  controls.read(0.1, 200)
  const inputs = Array.from({ length: 12 }, (_, i) => controls.tick(100 + ((i + 1) * 1000) / 120))
  assert.ok(inputs.some((i) => i.gas))
  assert.ok(inputs.every((i) => !i.brake && !i.steer))
  assert.equal(inputs.at(-1)!.gas, 0)
})

test('the safety clamp preserves the swing threshold at both edges of a hold', (t) => {
  const { controls, key } = fixture(t)
  for (const gap of [119, 120, 130, 150]) {
    for (const [start, stop, strokes, frames] of [
      [110, 360, 1, [100, 150, 200, 250, 250 + gap, 450]],
      [210, 420, 0, [100, 100 + gap, 300, 400, 450]],
      [8050.3, 8290.3, 1, [8000, 8050, 8100, 8200, 8300, 8350]],
    ] as const) {
      const r = round()
      let prev = 0,
        carry = 0
      for (const t of frames) {
        if (prev < start && start <= t) key('Space', true, start)
        if (prev < stop && stop <= t) key('Space', false, stop)
        const dt = Math.min(0.12, (t - prev) / 1000)
        controls.read(dt, t)
        carry += dt
        while (carry + 1e-9 >= fixedDt) {
          carry -= fixedDt
          r.step(fixedDt, controls.tick(t - 1000 * carry))
        }
        prev = t
      }
      assert.equal(r.strokes, strokes, start + ' at ' + gap + ' ms')
    }
  }
})

test('resets, vehicle changes and pauses isolate old inputs but preserve fresh taps and countdown holds', (t) => {
  const game = new Session(loadStreets())
  const ui = Object.assign(Object.create(Interface.prototype), {
    game,
    show() {},
    notify() {},
    hud: { draw() {} },
    flushInput: () => controls.flush(),
  })
  const { controls, key, button } = fixture(t, (a) => ui.command(a))
  const app = Object.assign(Object.create(GameApp.prototype), {
    controls,
    ui,
    view: { game, rig: { bump() {} } },
    updateSound() {},
  })
  const frame = (end: number) => app.advance(0.1, controls.read(0.1, end), end)
  function tap(code: string, start: number, stop: number) {
    key(code, true, start)
    key(code, false, stop)
  }

  game.roam()
  frame(100)
  key('KeyW', true, 101)
  frame(200)
  assert.ok(game.car.throttle > 0)
  key('KeyW', false, 284)
  tap('KeyR', 290, 295)
  frame(300)
  assert.equal(game.car.speed, 0)
  assert.equal(game.car.throttle, 0)
  tap('KeyE', 310, 320)
  assert.ok(game.walking)
  tap('KeyW', 330, 370)
  button(2, 1)
  frame(400)
  assert.equal(game.walking, false)
  assert.equal(game.car.throttle, 0)
  button(2, 0)
  tap('KeyW', 410, 460)
  ui.handle('reset')
  tap('KeyW', 470, 495)
  frame(500)
  assert.ok(game.car.throttle > 0)

  game.race(0)
  tap('KeyW', 510, 560)
  tap('KeyR', 570, 580)
  assert.equal(controls.tick(530).gas, 1)
  assert.equal(controls.tick(565).gas, 0)
  key('KeyW', true, 590)
  for (let end = 600; end <= 3500; end += 100) frame(end)
  assert.equal(game.car.throttle, 0)
  frame(3600)
  assert.ok(game.car.speed > 0)
  key('KeyW', false, 3610)
  frame(3700)
  game.teeOff(() => ({ y: 0, kind: 2, dx: 0, dz: 0 }))
  game.screen = 'golf'
  frame(3800)
  const r = game.golf!
  tap('Space', 3810, 3860)
  tap('KeyR', 3880, 3895)
  frame(3900)
  assert.equal(r.phase, 'address')
  key('Space', true, 3913)
  frame(4000)
  assert.equal(r.phase, 'charge')
  assert.equal(r.strokes, 0)
  ui.handle('golfReset')
  frame(4100)
  assert.equal(r.phase, 'address')
  key('Space', false, 4150)
  frame(4200)
  assert.equal(r.strokes, 0)
  for (const [start, resume] of [
    [4200, 'back'],
    [4300, 'golfResume'],
  ] as const) {
    tap('Space', start + 10, start + 55)
    ui.handle('pause')
    ui.handle(resume)
    frame(start + 100)
    assert.equal(r.phase, 'address')
    assert.equal(r.strokes, 0)
  }
  tap('Space', 4410, 4460)
  frame(4500)
  assert.equal(r.phase, 'charge')
  assert.equal(r.strokes, 0)
})
