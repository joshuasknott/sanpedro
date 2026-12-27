import test from 'node:test'
import assert from 'node:assert/strict'
import { createDriver } from '../scripts/qa/driver.ts'
import { Duel } from '../src/game/duel.ts'
import { decodePace } from '../src/game/pace.ts'
import { fixedDt as dt, neutral, Vehicle } from '../src/game/physics.ts'
import { Session } from '../src/game/session.ts'
import { data, loadStreets } from './fixture.ts'

const runs = decodePace(Uint8Array.from(data('pace.bin')).buffer)
const session = new Session(loadStreets(), runs)
const { car, physics } = session
const costa = session.races.findIndex((race) => race.id === 'paseo')

function start() {
  session.race(costa, true)
  const trial = session.trial!
  return { trial, duel: trial.duel! }
}

test('Costa del Sol: spend boost, tuck in, then choose to boost past the rival', (t) => {
  const { trial, duel } = start()
  const drive = createDriver(trial)
  const solo = new Vehicle(physics)
  solo.place(car)
  let building = 0
  let gained = 0
  for (let tick = 0; tick < 16 / dt; tick++) {
    const time = trial.time
    const input = time < 2.7 ? neutral() : drive(car)
    input.boost = (time >= 2.7 && time < 4.2) || (time >= 9.5 && time < 10.75)
    if (time >= 4.2 && time < 9.5) input.gas = time < 6 ? 0 : 0.3
    if (time >= 0) solo.step(dt, input, session.options.steering)
    session.step(dt, input)
    assert.ok(duel.draft >= 0 && duel.draft <= 1)
    // Identical inputs to a standalone car must produce identical motion.
    assert.equal(car.x, solo.x)
    assert.equal(car.z, solo.z)
    assert.equal(car.speed, solo.speed)
    assert.equal(car.yaw, solo.yaw)
    if (duel.draft > 0 && duel.draft < 0.4) {
      building++
      assert.equal(car.fuel, solo.fuel)
    }
    if (duel.draft === 1) gained = car.fuel - solo.fuel
    if (car.boosting) assert.equal(duel.draft, 0)
  }
  assert.ok(building >= 55 && gained > 0.07 && gained < 0.14)
  assert.ok(trial.progress > duel.progress + 7 && !trial.hits)
  t.diagnostic('Extra tank charge before passing: ' + (100 * gained).toFixed(1) + '%')
})

// Advance the real rival to the long straight, then feed just Duel.step
// controlled vehicle states so normal regen cannot mask an invalid reward.
function formation(flag?: number) {
  const { trial } = start()
  const duel = flag ? new Duel({ ...trial.event, gates: [flag] }, runs.paseo, car, physics) : trial.duel!
  const r = duel.rival
  let time = 0
  while (time < 15) duel.step(dt, (time += dt), car, 0)
  car.fuel = 0.2
  function follow(gap = 12, offset = 0, state: Partial<Vehicle> = {}) {
    const sn = Math.sin(r.yaw),
      cs = Math.cos(r.yaw)
    car.place({ x: r.x + sn * gap + cs * offset, z: r.z + cs * gap - sn * offset, yaw: r.yaw }, true)
    // Stay just below the rival's speed so its passing logic holds its lane.
    car.speed = r.speed - 0.2
    car.vx = -sn * car.speed
    car.vz = -cs * car.speed
    car.edge = -3
    Object.assign(car, state)
    const prior = car.fuel
    duel.step(dt, (time += dt), car, duel.progress - gap)
    return car.fuel - prior
  }
  for (let i = 0; i < 1.5 / dt; i++) follow()
  assert.equal(duel.draft, 1)
  trial.time = time
  return { duel, follow }
}

test('precision matters, losing the line decays the gauge but stops the reward immediately', () => {
  const { duel, follow } = formation()
  const centred = follow()
  assert.ok(centred > follow(12, 1) && centred > follow(20))
  assert.equal(follow(12, 2), 0)
  assert.ok(duel.draft < 1 && duel.draft > 0.9)
  assert.equal(follow(26), 0)
  assert.ok(follow(12, 0, { fuel: 0.9999 }) > 0)
  assert.equal(car.fuel, 1)
  assert.equal(follow(), 0)
  assert.equal(duel.draft, 0)
})

test('no extra fuel for bumps, unsafe gaps, a pass or poor control, even after building a tow', () => {
  const { duel, follow } = formation()
  for (const state of [
    { offroad: true },
    { edge: 0.1 },
    { impact: 5 },
    { slip: 0.8 },
    { side: 4 },
    { rate: 0.5 },
    { speed: 0 },
    { speed: -6 },
    { speed: 40 },
    { yaw: duel.rival.yaw + Math.PI },
    { braking: true },
    { boosting: true },
  ]) {
    duel.draft = 1
    assert.equal(follow(12, 0, state), 0, JSON.stringify(state))
    assert.ok(duel.draft < 1)
  }
  for (const gap of [-9, 6, 4]) {
    duel.draft = 1
    assert.equal(follow(gap), 0)
    assert.equal(duel.draft, 0)
  }
})

test('rescue and restart leave no pending draft', () => {
  const { duel } = formation()
  const fuel = car.fuel
  session.rescue()
  assert.equal(duel.draft, 0)
  assert.equal(car.fuel, fuel)
  formation()
  session.restart()
  assert.equal(session.trial!.duel!.draft, 0)
})

test('crossing the finish clears an active tow and disables further rewards', () => {
  // The normal approach is under braking. Put a test flag on the straight
  // so only the crossing itself can cut off a full-strength slipstream.
  const { duel, follow } = formation(335)
  for (let i = 0; i < 2 / dt && !duel.finish; i++) {
    assert.equal(duel.draft, 1)
    const gain = follow()
    if (duel.finish) assert.equal(gain, 0)
    else assert.ok(gain > 0)
  }
  assert.ok(duel.finish)
  assert.equal(duel.draft, 0)
  assert.equal(follow(), 0)
})
