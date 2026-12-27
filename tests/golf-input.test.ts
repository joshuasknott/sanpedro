import test from 'node:test'
import assert from 'node:assert/strict'
import { neutral } from '../src/game/physics.ts'
import { bindGolf } from '../src/links/panel.ts'
import { Round } from '../src/links/round.ts'

function controls(r = new Round(() => ({ y: 0, kind: 2, dx: 0, dz: 0 }), [])) {
  const button = (turn?: string) => ({ dataset: { turn }, setPointerCapture() {} }) as unknown as HTMLButtonElement
  const swing = button(),
    left = button('1'),
    right = button('-1')
  const layer = { querySelectorAll: (selector: string) => (selector === '[data-g]' ? [] : [swing, left, right]) }
  bindGolf({ querySelector: () => layer } as unknown as HTMLElement, r)
  const step = (dt: number, slide = false) => r.step(dt, { ...neutral(), slide })
  return { r, swing, left, right, step }
}

const pointer = (pointerId = 1) => ({ pointerId, button: 0, preventDefault() {} }) as PointerEvent

for (const end of ['onpointercancel', 'onlostpointercapture'] as const) {
  test(end + ' abandons a charged swing without moving the ball or spending a stroke', () => {
    const { r, swing, step } = controls()
    step(0.01)
    r.pan(0.2)
    const ball = { ...r.ball },
      yaw = r.yaw
    swing.onpointerdown!(pointer())
    step(0.5)
    assert.ok(r.power > 0)
    swing[end]!(pointer())
    assert.equal(r.strokes, 0)
    swing.onlostpointercapture!(pointer())
    swing.onpointerup!(pointer())
    assert.equal(r.phase, 'address')
    assert.equal(r.power, 0)
    assert.equal(r.strokes, 0)
    assert.equal(r.yaw, yaw)
    assert.deepEqual(r.ball, ball)
    swing.onpointerdown!(pointer())
    step(0.4)
    swing.onpointerup!(pointer())
    assert.equal(r.strokes, 1)
  })
}

test('only the matching up releases a hold, once, even across the first idle input frame', () => {
  const { r, swing, step } = controls()
  swing.onpointerdown!(pointer())
  step(0.4)
  swing.onpointercancel!(pointer(2))
  swing.onpointerup!(pointer(2))
  assert.equal(r.strokes, 0)
  swing.onpointerup!(pointer())
  assert.equal(r.strokes, 1)
  swing.onlostpointercapture!(pointer())
  swing.onclick!({ detail: 1 } as PointerEvent)
  assert.equal(r.phase, 'swing')
  assert.equal(r.strokes, 1)
})

test('a second tap selects power on down but only commits on up', () => {
  const { r, swing, step } = controls()
  step(0.01)
  for (const cancel of [true, false]) {
    swing.onpointerdown!(pointer())
    swing.onpointerup!(pointer())
    swing.onlostpointercapture!(pointer())
    step(0.55)
    const power = r.power
    assert.ok(power > 0)
    swing.onpointerdown!(pointer())
    step(0.15)
    assert.equal(r.strokes, 0)
    if (cancel) swing.onpointercancel!(pointer())
    swing.onpointerup!(pointer())
    assert.equal(r.strokes, cancel ? 0 : 1)
    assert.equal(r.power, cancel ? 0 : power)
  }
})

test('pause or blur disarms controls and late events cannot release a new swing', () => {
  const { r, swing, left, step } = controls()
  step(0.01)
  left.onpointerdown!(pointer(2))
  swing.onpointerdown!(pointer())
  step(0.5)
  const yaw = r.yaw
  r.interrupt()
  step(0.1, true)
  step(0.1)
  assert.equal(r.phase, 'address')
  assert.equal(r.yaw, yaw)
  assert.equal(r.power, 0)
  const resumed = controls(r)
  resumed.swing.onpointerdown!(pointer())
  step(0.4)
  swing.onpointerup!(pointer())
  assert.equal(r.strokes, 0)
  resumed.swing.onpointerup!(pointer())
  assert.equal(r.strokes, 1)
})

test('aim cancellation stops turning without interrupting a keyboard or controller hold', () => {
  const { r, left, right, step } = controls()
  step(0.01)
  const initial = r.yaw
  left.onpointerdown!(pointer())
  step(0.2)
  const yaw = r.yaw
  assert.notEqual(yaw, initial)
  left.onpointercancel!(pointer())
  step(0.2)
  assert.equal(r.yaw, yaw)
  left.onpointerdown!(pointer())
  right.onpointerdown!(pointer(2))
  left.onlostpointercapture!(pointer())
  step(0.1)
  assert.ok(r.yaw < yaw)
  right.onpointerup!(pointer(2))
  const stopped = r.yaw
  step(0.1)
  assert.equal(r.yaw, stopped)
  left.onpointerdown!(pointer())
  step(0.01, true)
  step(0.4, true)
  left.onlostpointercapture!(pointer())
  step(0.01)
  assert.equal(r.strokes, 1)
})

test('cancelled touch leaves Space held and keyboard activation can still tap twice after pause', () => {
  const { r, swing, step } = controls()
  const activate = () => swing.onclick!({ detail: 0 } as PointerEvent)
  step(0.01)
  step(0.01, true)
  step(0.4, true)
  swing.onpointerdown!(pointer())
  swing.onpointercancel!(pointer())
  assert.equal(r.strokes, 0)
  assert.equal(r.phase, 'charge')
  r.interrupt()
  step(0.01, true)
  step(0.01)
  activate()
  step(0.4)
  assert.equal(r.strokes, 0)
  activate()
  assert.equal(r.strokes, 1)
})
