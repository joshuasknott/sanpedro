import test from 'node:test'
import assert from 'node:assert/strict'
import { Controls } from '../src/game/controls.ts'

function fixture(t: test.TestContext, getGamepads: () => unknown) {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const previousPads = Object.getOwnPropertyDescriptor(globalThis.navigator, 'getGamepads')
  const events = new EventTarget()
  Object.defineProperty(globalThis, 'window', { configurable: true, value: events })
  Object.defineProperty(globalThis.navigator, 'getGamepads', { configurable: true, value: getGamepads })
  t.after(() => {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow)
    else Reflect.deleteProperty(globalThis, 'window')
    if (previousPads) Object.defineProperty(globalThis.navigator, 'getGamepads', previousPads)
    else Reflect.deleteProperty(globalThis.navigator, 'getGamepads')
  })
  let playing = false
  const root = events as HTMLElement
  const controls = new Controls(
    root,
    root,
    () => playing,
    (action) => {
      if (action === 'confirm') playing = true
    },
    () => {},
    () => {},
  )
  return { controls, events, playing: () => playing }
}

test('blocked gamepad permissions leave keyboard and touch operational', (t) => {
  let reads = 0
  const { controls, events } = fixture(t, () => {
    reads++
    throw new DOMException('Blocked', 'SecurityError')
  })
  events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyW' }))
  assert.equal(controls.read(0.016).gas, 1)
  assert.equal(controls.connected, false)
  events.dispatchEvent(Object.assign(new Event('keyup'), { code: 'KeyW' }))
  assert.equal(controls.read(0.016).gas, 0)
  assert.equal(reads, 1)
})

test('a controller confirmation cannot also apply the handbrake or start a swing', (t) => {
  const a = { pressed: true, value: 1 }
  const { controls, playing } = fixture(t, () => [{ connected: true, mapping: 'standard', axes: [], buttons: [a] }])
  assert.equal(controls.read(0.016).slide, false)
  assert.equal(playing(), true)
  assert.equal(controls.read(0.016).slide, false)
  a.pressed = false
  assert.equal(controls.read(0.016).slide, false)
  a.pressed = true
  assert.equal(controls.read(0.016).slide, true)
})
