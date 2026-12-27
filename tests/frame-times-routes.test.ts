import assert from 'node:assert/strict'
import test from 'node:test'
import { routes } from '../scripts/qa/frame-times.mjs'
import { Controls } from '../src/game/controls.ts'
import { fixedDt } from '../src/game/physics.ts'
import { Session } from '../src/game/session.ts'
import { Flow } from '../src/traffic/flow.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()

// Route regression only. Advance actual keyboard inputs and traffic on a
// fixed schedule, with no renderer or wall-clock performance assertions.
for (const [id, street, minimum] of [
  ['calle9-drive', 'Calle 9', 85],
  ['calle3-walk', 'Calle 3', 45],
  ['calle8-drive', 'Calle 8', 115],
] as const) {
  test(id + ' stays on its approach for a 20 second sample', (t) => {
    const { drive, throttleBand, ...pose } = routes[id]
    const game = new Session(streets)
    game.roam()
    game.navigate()
    game.time = 7.75
    if (drive) game.car.place(pose)
    else {
      game.walking = true
      Object.assign(game.walker, pose)
    }

    const events = new EventTarget() as HTMLElement
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
    Object.defineProperty(globalThis, 'window', { configurable: true, value: events })
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, 'window', previous)
      else Reflect.deleteProperty(globalThis, 'window')
    })
    const noop = () => {}
    const controls = new Controls(events, events, () => game.playing, noop, noop, noop)
    const p = game.focus
    const flow = new Flow(streets)
    flow.reset(p.x, p.z)
    game.physics.moving = flow.moving
    const dt = 2 * fixedDt
    const warm = Math.round(2 / dt)
    const sample = warm + Math.round(0.4 / dt)
    let held = false
    let start = pose
    for (let i = 0; i < sample + Math.round(20 / dt); i++) {
      const at = i * dt * 1000
      if (i === sample) start = { ...p }
      const down = i >= warm && (!drive || game.car.speed < throttleBand[held ? 1 : 0])
      if (down !== held) {
        held = down
        const key = Object.assign(new Event(held ? 'keydown' : 'keyup'), { code: 'KeyW' })
        Object.defineProperty(key, 'timeStamp', { value: at })
        events.dispatchEvent(key)
      }
      controls.read(dt, at + dt * 1000)
      for (let tick = 1; tick <= 2; tick++) {
        game.step(fixedDt, controls.tick(at + tick * fixedDt * 1000))
        assert.equal(game.car.impact, 0)
      }
      flow.update(p.x, p.z, dt, game.time)
      const snap = streets.nearest(p.x, p.z, false)!
      assert.equal(snap.segment.road.name, street)
      if (drive) assert.ok(snap.offset > 0.9 && snap.edge < -0.9)
      else assert.ok(snap.edge > 0.31 && snap.edge < 1.5)
    }
    assert.ok(Math.hypot(p.x - start.x, p.z - start.z) > minimum)
  })
}
