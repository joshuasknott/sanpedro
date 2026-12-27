import test from 'node:test'
import assert from 'node:assert/strict'
import { createDriver } from '../scripts/qa/driver.ts'
import { decodePace } from '../src/game/pace.ts'
import { fixedDt } from '../src/game/physics.ts'
import { Session } from '../src/game/session.ts'
import { distance, turn } from '../src/math.ts'
import { data, loadStreets } from './fixture.ts'

const bytes = Uint8Array.from(data('pace.bin'))
const runs = decodePace(bytes.buffer)

test('pace set is compact and rejects misaligned or truncated data', () => {
  assert.ok(bytes.length < 150000)
  assert.throws(() => decodePace(bytes.slice(1).buffer))
  assert.throws(() => decodePace(bytes.slice(0, -1).buffer))
})

test('recordings track all six live drives at every physics tick', (t) => {
  assert.equal(fixedDt, 1 / 120)
  const session = new Session(loadStreets())
  assert.equal(session.races.length, 6)
  assert.deepEqual(
    Object.keys(runs),
    session.races.map((r) => r.id),
  )
  let steps = 0,
    wraps = 0,
    switches = 0,
    gates = 0
  let position = 0,
    yaw = 0,
    speed = 0,
    steer = 0,
    progress = 0,
    timing = 0
  for (const [index, event] of session.races.entries()) {
    session.race(index)
    const pace = runs[event.id],
      trial = session.trial!
    const { car, relocation } = session
    const drive = createDriver(trial)
    assert.equal(pace.splits.length, event.gates.length)
    assert.equal(pace.splits.at(-1), pace.time)
    assert.deepEqual(pace.sample(-3), pace.sample(0))
    assert.deepEqual(pace.sample(Infinity), pace.sample(pace.time))
    assert.equal(pace.sample(0).speed, 0)
    let passed = 0
    while (!trial.finished) {
      assert.ok(session.active && session.relocation === relocation && trial.time < pace.time + 1)
      const oldYaw = car.yaw,
        braking = car.braking
      session.step(fixedDt, drive(car))
      if (trial.time < -1e-7) continue
      const p = pace.sample(trial.time)
      steps++
      position = Math.max(position, distance(p, car))
      yaw = Math.max(yaw, Math.abs(turn(p.yaw - car.yaw)))
      speed = Math.max(speed, Math.abs(p.speed - car.speed))
      steer = Math.max(steer, Math.abs(p.steer - car.steer))
      progress = Math.max(progress, Math.abs(p.progress - trial.progress))
      assert.ok((session.streets.nearest(p.x, p.z)?.edge ?? Infinity) <= 0, event.id + ' left asphalt')
      assert.equal(p.braking, car.braking)
      if (braking !== car.braking) {
        switches++
        assert.equal(pace.sample(trial.time - fixedDt / 2).braking, braking)
      }
      if (Math.abs(car.yaw - oldYaw) > Math.PI) {
        wraps++
        const mid = pace.sample(trial.time - fixedDt / 2)
        assert.ok(Math.abs(turn(mid.yaw - oldYaw)) < 0.01)
      }
      if (passed !== trial.index) {
        assert.equal(trial.index, passed + 1)
        const split = pace.splits[passed]
        timing = Math.max(timing, Math.abs(split - trial.time))
        assert.equal(trial.splits[passed], trial.time)
        const crossing = pace.sample(split)
        const gate = event.route.at(event.gates[passed])
        const dx = crossing.x - gate.x,
          dz = crossing.z - gate.z
        assert.ok(Math.abs(Math.sin(gate.yaw) * dx + Math.cos(gate.yaw) * dz) < 0.6)
        assert.ok(Math.abs(Math.cos(gate.yaw) * dx - Math.sin(gate.yaw) * dz) < gate.road.width / 2)
        assert.ok(Math.cos(crossing.yaw - gate.yaw) > 0 && crossing.speed > 0)
        assert.ok(distance(crossing, car) < 0.001)
        assert.ok(Math.abs(crossing.progress - trial.progress) < 0.001)
        assert.ok(crossing.progress >= event.gates[passed] - 0.001)
        passed++
        gates++
      }
    }
    assert.ok(trial.perfect && !trial.hits)
    assert.equal(passed, event.gates.length)
    assert.ok(Math.abs(pace.time - trial.time) < 1e-7)
  }
  t.diagnostic(JSON.stringify({ steps, gates, wraps, switches, position, yaw, speed, steer, progress, timing }))
  assert.ok(wraps > 0 && switches > 0)
  assert.ok(position < 0.025 && yaw < 0.0021)
  assert.ok(speed < 0.121 && steer < 0.0081)
  assert.ok(progress < 0.046 && timing < 1e-7)
})
