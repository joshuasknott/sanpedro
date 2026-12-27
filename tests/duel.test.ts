import test from 'node:test'
import assert from 'node:assert/strict'
import { createDriver } from '../scripts/qa/driver.ts'
import { distance, turn } from '../src/math.ts'
import type { Pose } from '../src/math.ts'
import { Collision } from '../src/game/collision.ts'
import { Duel } from '../src/game/duel.ts'
import { decodePace } from '../src/game/pace.ts'
import { fixedDt as dt, neutral, Vehicle } from '../src/game/physics.ts'
import { Session } from '../src/game/session.ts'
import { data, loadStreets } from './fixture.ts'

const runs = decodePace(Uint8Array.from(data('pace.bin')).buffer)
const session = new Session(loadStreets(), runs)
const { physics, car, races } = session

function shifted(p: Pose, right: number, ahead = 0): Pose {
  const sn = Math.sin(p.yaw),
    cs = Math.cos(p.yaw)
  return { x: p.x + right * cs - ahead * sn, z: p.z - right * sn - ahead * cs, yaw: p.yaw }
}

function separated(a: Pose, b: Pose) {
  if (distance(a, b) > 4.45) return
  for (const i of [-1.31, 0, 1.31])
    for (const j of [-1.31, 0, 1.31]) {
      assert.ok(distance(shifted(a, 0, i), shifted(b, 0, j)) >= 1.819, 'overlapping cars')
    }
}

function start(index: number) {
  session.race(index, true)
  return session.trial!.duel!
}

test('six level grids, physical silver runs and clear finishes even with a stationary player', (t) => {
  assert.equal(races.length, 6)
  for (const [i, race] of races.entries()) {
    const duel = start(i),
      r = duel.rival
    const grid = race.route.at(0)
    assert.ok(physics.clear(car) && physics.clear(r))
    assert.ok(distance(car, r) > 2.4 && distance(car, r) < 3.1)
    assert.ok(Math.abs((car.x - r.x) * Math.sin(grid.yaw) + (car.z - r.z) * Math.cos(grid.yaw)) < 0.01)
    const parked = { x: car.x, z: car.z }
    let time = 0
    for (let tick = 1; !duel.finish && tick < (race.targets[1] + 5) / dt; tick++) {
      const x = r.x,
        z = r.z,
        yaw = r.yaw
      time = tick * dt
      duel.step(dt, time, car, 0)
      assert.ok(Math.abs(turn(r.yaw - yaw)) < 0.013)
      assert.ok(distance({ x, z }, r) <= Math.hypot(r.vx, r.vz) * dt + 1e-6, 'jump or wall correction')
      assert.ok(r.speed >= 0 && r.edge < -0.9 && !r.impact, race.id)
      if (time < 1) assert.ok(Math.abs(r.steer) < 0.16 && distance(r, car) > 2.5)
    }
    assert.equal(distance(parked, car), 0)
    assert.equal(duel.finish, time)
    assert.equal(duel.progress, race.route.length)
    assert.ok(Math.abs(time - race.targets[1]) < 4)
    const crossing = { x: r.x, z: r.z }
    for (let j = 1; j <= 240; j++) duel.step(dt, time + j * dt, car, 0)
    assert.equal(duel.finish, time)
    assert.ok(distance(r, crossing) > 1.5 && Math.abs(r.speed) < 0.1 && physics.clear(r))
    const gate = race.route.at(race.route.length)
    separated(gate, r)
    const runout = -(r.x - gate.x) * Math.sin(gate.yaw) - (r.z - gate.z) * Math.cos(gate.yaw)
    assert.ok(runout >= 5 && runout < 9, race.id + ' has room beyond the flag')
    t.diagnostic(race.id + ' ' + time.toFixed(2) + ' s')
  }
})

test('rescue holds the duel grid and never places a stopped car in the rival’s braking path', () => {
  for (const i of races.keys()) {
    const duel = start(i),
      trial = session.trial!
    const grid = { x: car.x, z: car.z }
    session.rescue()
    assert.equal(distance(car, grid), 0)
    assert.ok(distance(car, duel.rival) > 2.4)
    assert.equal(trial.perfect, true)
    // Reproduce a player calling rescue just as the other car approaches gate 1.
    trial.index = 1
    trial.time = 0
    car.place(trial.route.at(trial.last + 40))
    while (duel.progress < trial.last - 4 && trial.time < 30) {
      trial.time += dt
      duel.step(dt, trial.time, car, trial.last + 40)
    }
    assert.ok(trial.time < 30)
    const r = duel.rival
    assert.ok(r.speed > 5)
    car.fuel = 0.3
    session.rescue()
    assert.equal(trial.index, 1)
    assert.equal(car.fuel, 0.3)
    assert.ok(distance(car, r) > 6)
    assert.ok(physics.clear(car))
    assert.ok(distance(car, trial.route.at(trial.last)) < 16)
    for (let tick = 0; tick < 120; tick++) {
      session.step(dt, neutral())
      separated(car, r)
      assert.equal(Math.abs(car.speed), 0)
      assert.equal(trial.hits, 0)
    }
  }
})

test('a static prop in one slot shifts both starters together', () => {
  const road = new Collision(session.streets),
    player = new Vehicle(road)
  const race = races[1],
    grid = race.route.at(0)
  player.place(grid)
  road.add([{ ...shifted(grid, -1.4), r: 0.6 }])
  const { rival } = new Duel(race, runs[race.id], player, road)
  assert.ok(road.clear(rival) && road.clear(player) && distance(rival, player) > 2.4)
  assert.ok(Math.abs(distance(grid, player) - distance(grid, rival)) < 0.01)
})

test('passes parked and slower cars on either side without shunting them', () => {
  for (const [startAt, lane, speed] of [
    [72, 0, 0],
    [35, 1, 4],
    [27, -1, 8],
    [64, 0, 9],
  ]) {
    const duel = start(1),
      r = duel.rival
    let passed = false
    for (let tick = 1; tick <= 18 / dt; tick++) {
      const time = tick * dt,
        at = startAt + time * speed
      const p = shifted(races[1].route.at(at), lane)
      car.place(p)
      car.vx = -Math.sin(p.yaw) * speed
      car.vz = -Math.cos(p.yaw) * speed
      car.speed = speed
      duel.step(dt, time, car, at)
      assert.equal(distance(p, car), 0)
      assert.ok(r.edge < -0.6 && !r.impact)
      if (duel.progress > at + 7) {
        passed = true
        break
      }
    }
    assert.ok(passed)
  }
})

test('slower starts let the player catch and pass on both narrow and wide roads', () => {
  for (const [index, delay] of [
    [0, 1.4],
    [1, 2.5],
    [2, 0.75],
    [4, 1.4],
  ]) {
    const duel = start(index),
      trial = session.trial!
    const drive = createDriver(trial)
    let behind = false
    for (let j = 0; j < 20 / dt; j++) {
      session.step(dt, trial.time < delay ? neutral() : drive(car))
      separated(car, duel.rival)
      if (duel.progress > trial.progress + 2) behind = true
      if (trial.progress > duel.progress + 7) break
    }
    assert.ok(behind && trial.progress > duel.progress + 7)
    assert.ok(!trial.hits && !duel.finish)
  }
})

test('a closed gap prompts braking and waiting, then a clean restart', () => {
  const road = new Collision(session.streets),
    player = new Vehicle(road)
  const race = races[1]
  player.place(road.spawn(race.route.at(0, 1)))
  const duel = new Duel(race, runs[race.id], player, road)
  const blocker = race.route.at(230)
  player.place(blocker)
  road.add([-2.3, 2.3].map((d) => ({ ...shifted(blocker, d), r: 0.65 })))
  let braking = false
  for (let i = 1; i <= 18 / dt; i++) {
    duel.step(dt, i * dt, player, 230)
    braking ||= duel.rival.braking
    assert.ok(distance(duel.rival, player) > 5)
  }
  assert.ok(braking && Math.abs(duel.rival.speed) < 0.01)
  assert.equal(distance(player, blocker), 0)
  player.place(race.route.at(0))
  for (let i = 1; i <= 4 / dt; i++) duel.step(dt, 18 + i * dt, player, 0)
  assert.ok(duel.progress > 243 && !duel.rival.impact)
})

test('side and rear impacts transfer momentum deterministically, independent of ambient cars', () => {
  function replay(side: boolean, traffic: boolean) {
    const duel = start(1),
      r = duel.rival
    const obstacle = { ...shifted(r, 0, 5), r: 2 }
    if (traffic) physics.moving.push(obstacle)
    for (let j = 1; j <= 2 / dt; j++) duel.step(dt, j * dt, car, 0)
    if (traffic) assert.equal(physics.moving.pop(), obstacle)
    const pose = shifted(r, side ? 1.86 : 0, side ? 0 : -4.48)
    car.place(pose)
    const velocity = shifted(r, side ? -12 : 0, side ? 0 : 14)
    car.vx = r.vx + velocity.x - r.x
    car.vz = r.vz + velocity.z - r.z
    car.speed = r.speed + (side ? 0 : 14)
    car.side = side ? -12 : 0
    const initial = r.speed,
      trace = []
    for (let j = 1; j <= 2 / dt; j++) {
      car.step(dt, neutral())
      duel.step(dt, 2 + j * dt, car, duel.progress)
      separated(r, car)
      if (j === 1) {
        assert.ok(car.impact > 5 && r.impact > 5)
        assert.ok(side ? r.side < -3 : r.speed > initial + 4)
      }
      trace.push(r.x, r.z, r.yaw, r.speed, car.x, car.z, duel.progress)
    }
    return trace
  }
  for (const side of [false, true]) assert.deepEqual(replay(side, true), replay(side, false))
})

test('works around a stationary car on a narrow Villas bend', () => {
  const duel = start(2),
    pace = runs[races[2].id]
  let t = 0
  while (t < pace.time && pace.sample(t).progress < 168) t += 0.05
  const parked = pace.sample(t)
  car.place(parked)
  for (let tick = 1; tick <= 30 / dt && duel.progress < 185; tick++) {
    duel.step(dt, tick * dt, car, parked.progress)
    separated(duel.rival, car)
    assert.ok(duel.rival.edge < 0 && !duel.rival.impact)
  }
  assert.ok(duel.progress >= 185)
  assert.equal(distance(parked, car), 0)
})

test('a delayed player can overtake and win through Session', () => {
  start(1)
  const trial = session.trial!,
    drive = createDriver(trial)
  for (let tick = 0; tick < 100 / dt && !trial.finished; tick++) {
    session.step(dt, trial.time < 4 ? neutral() : drive(car))
  }
  assert.ok(trial.finished && trial.victory)
  assert.equal(session.save.wins[trial.event.id], trial.time)
  assert.equal(session.save.records[trial.event.id], undefined)
})
