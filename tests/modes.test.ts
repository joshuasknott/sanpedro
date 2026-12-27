import test from 'node:test'
import assert from 'node:assert/strict'
import { rounds } from '../src/game/courier.ts'
import { medal } from '../src/game/events.ts'
import { decodePace } from '../src/game/pace.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { Journal } from '../src/game/save.ts'
import { Session } from '../src/game/session.ts'
import { Trial } from '../src/game/trial.ts'
import { screen } from '../src/ui/screens.ts'
import { distance } from '../src/math.ts'
import { data, loadStreets } from './fixture.ts'

const streets = loadStreets()
const runs = decodePace(Uint8Array.from(data('pace.bin')).buffer)
const idle = neutral()
// Non-persistent scenarios start from the title and never finish an event.
const practice = new Session(streets, runs)

function advance(game: Session, ticks: number) {
  for (let i = 0; i < ticks; i++) game.step(fixedDt, idle)
}

function storage(t: test.TestContext) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const values = new Map<string, string>()
  const localStorage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage } })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'window', previous)
    else Reflect.deleteProperty(globalThis, 'window')
  })
}

test('a damaged save cannot grant delivery stars or displace the fallback rival', (t) => {
  storage(t)
  const save = new Journal()
  const [valid, badRating, badScore] = rounds
  save.deliveries = {
    [valid.id]: { score: 2100, rating: 2 },
    [badRating.id]: { score: 1000, rating: 4 },
    [badScore.id]: { score: 1500 * badScore.stops.length + 1, rating: 3 },
    unknown: { score: 1000, rating: 3 },
  }
  const event = practice.races[0],
    id = event.id,
    pace = runs[id]
  save.records[id] = { time: pace.time, splits: pace.splits }
  save.persist()
  save.saveGhost(id, pace.time, [0, 1, 2, 3, NaN, 5])
  const loaded = new Journal()
  assert.deepEqual(loaded.deliveries, { [valid.id]: save.deliveries[valid.id] })
  assert.equal(loaded.deliveryStars, 2)
  assert.deepEqual(loaded.records[id], save.records[id])
  const trial = new Trial(event, loaded, pace)
  assert.equal(trial.rivalName, 'Silver')
  assert.ok(trial.ghost())
})

test('the Auto ghost label reflects the usable replay, independent of the time record', (t) => {
  storage(t)
  const g = new Session(streets, runs)
  const event = g.races[0]
  const { time, splits } = runs[event.id]
  g.save.records[event.id] = { time, splits }
  g.open('events')
  assert.match(screen(g), /Silver · Auto/)
  g.save.saveGhost(event.id, time, [1, 2, 3, 4, 5, 6])
  assert.match(screen(g), /Best · Auto/)
  g.save.records[event.id].time -= 1
  assert.match(screen(g), /Silver · Auto/)
})

test('switching modes replaces guidance, rescue preserves progress and restart resets it', () => {
  const game = practice
  game.title()
  game.roam()
  game.exitOrEnter()
  assert.ok(game.walking)
  game.deliver(1)
  const job = game.job!
  game.exitOrEnter()
  assert.equal(game.walking, false)
  assert.equal(game.target, undefined)
  const firstLeg = game.trip!
  game.car.place(firstLeg.at(firstLeg.length))
  advance(game, 78)
  const left = job.remaining
  game.car.fuel = 0.4
  game.rescue()
  assert.equal(game.job, job)
  assert.equal(job.delivered, 1)
  assert.equal(job.remaining, left)
  assert.equal(game.car.fuel, 0.4)
  assert.equal(game.destination, job.round.stops[1])
  game.deliver()
  assert.equal(game.job!.round, job.round)
  assert.equal(game.job!.delivered, 0)
  assert.equal(game.job!.remaining, job.round.limit)
  assert.equal(game.destination, job.round.stops[0])

  game.race(1)
  const trial = game.trial!
  assert.ok(!game.job && !game.trip)
  assert.equal(game.destination, undefined)
  assert.equal(game.guide, trial.route)
  advance(game, Math.ceil(-trial.time / fixedDt) + 1)
  game.car.place(trial.route.at(trial.next))
  advance(game, 1)
  game.car.place(trial.route.at(trial.next - 20))
  game.rescue()
  assert.equal(trial.index, 1)
  assert.equal(game.progress, trial.event.gates[0])
  assert.ok(distance(game.car, trial.route.at(trial.last)) < 4)
  game.race()
  assert.equal(game.trial!.event, trial.event)
  assert.equal(game.trial!.time, -3)
  assert.equal(game.trial!.index, 0)

  game.deliver(0)
  assert.ok(!game.trial)
  const pin = rounds[0].stops[1]
  game.navigate(undefined, pin)
  assert.equal(game.job, undefined)
  assert.equal(game.destination, pin)
  assert.ok(game.guide && distance(game.guide.at(game.guide.length), pin) < 1)
  game.race()
  game.roam()
  assert.equal(game.trial, undefined)
  assert.equal(game.guide, undefined)
  assert.equal(game.instruction, undefined)
})

test('courier follows the manifest, freezes a partial handoff and banks only a finished round', (t) => {
  storage(t)
  const game = new Session(streets)
  game.deliver(0)
  const job = game.job!,
    { id, stops } = job.round
  game.car.place({ ...stops[1], yaw: 0 })
  advance(game, 90)
  assert.equal(job.delivered, 0)
  for (const [i, stop] of stops.entries()) {
    assert.equal(game.destination, stop)
    const route = game.guide!
    const end = route.at(route.length)
    assert.ok(distance(end, stop) < 1, stop.name)
    game.car.place(end)
    advance(game, 77)
    const { remaining, hold } = job
    assert.ok(hold > 0 && hold < 1)
    game.open('pause')
    advance(game, 120)
    assert.equal(job.remaining, remaining)
    assert.equal(job.hold, hold)
    assert.equal(job.delivered, i)
    assert.equal(new Journal().deliveries[id], undefined)
    game.open('drive')
    advance(game, 1)
    assert.equal(job.delivered, i + 1)
  }
  assert.equal(game.screen, 'receipt')
  assert.ok(game.bestDelivery)
  assert.equal(job.rating, 3)
  const best = { score: job.score, rating: job.rating }
  assert.deepEqual(new Journal().deliveries[id], best)
  game.deliver()
  game.job!.remaining = fixedDt
  advance(game, 1)
  assert.equal(game.screen, 'receipt')
  assert.equal(game.bestDelivery, false)
  assert.deepEqual(game.save.deliveries[id], best)
  assert.equal(new Journal().points(game.races), best.rating)
})

test('medal rivals scale the recorded car and split clock together, Solo removes both', () => {
  const game = practice
  game.title()
  for (const [i, rival] of (['Gold', 'Silver', 'Bronze'] as const).entries()) {
    game.options.rival = rival
    game.race(i)
    const trial = game.trial!,
      pace = runs[trial.event.id]
    const target = trial.event.targets[i]
    const first = (pace.splits[0] * target) / pace.time
    trial.time = first
    const ghost = trial.ghost()!,
      recorded = pace.sample(pace.splits[0])
    assert.ok(distance(ghost, recorded) < 0.001)
    assert.ok(Math.abs(ghost.speed * target - recorded.speed * pace.time) < 0.001)
    trial.time = target
    assert.ok(trial.ghost())
    trial.time += fixedDt
    assert.equal(trial.ghost(), undefined)
    trial.time = first + 1 - fixedDt
    game.car.place(trial.route.at(trial.next))
    advance(game, 1)
    assert.ok(Math.abs(trial.gap - 1) < 1e-7)
    assert.ok(game.message?.detail.includes(rival))
    game.options.rival = 'Solo'
    trial.chooseRival(game.save)
    assert.equal(trial.ghost(), undefined)
    advance(game, 2 / fixedDt)
    game.car.place(trial.route.at(trial.next))
    advance(game, 1)
    assert.equal(game.message, undefined)
    assert.equal(trial.index, 2)
    assert.equal(trial.gap, 0)
  }
})

test('an exact Gold finish in Solo survives reload as the Auto rival', (t) => {
  storage(t)
  const game = new Session(streets, runs)
  game.options.rival = 'Solo'
  game.race(0)
  const trial = game.trial!,
    { gates, id, targets } = trial.event
  // Skip the driving between gates but advance the clock one real physics tick at a time.
  const ticks = Math.round(targets[0] / fixedDt)
  advance(game, Math.round(-trial.time / fixedDt))
  let elapsed = 0
  for (const [i, gate] of gates.entries()) {
    const crossing = Math.round((ticks * (i + 1)) / gates.length)
    // Only gate crossings need the full vehicle and collision simulation.
    for (let n = elapsed + 1; n < crossing; n++) trial.update(fixedDt, game.car, game.save)
    game.car.place(trial.route.at(gate, 1))
    advance(game, 1)
    assert.equal(trial.index, i + 1)
    elapsed = crossing
  }
  assert.equal(game.screen, 'result')
  assert.ok(Math.abs(trial.time - targets[0]) < 1e-8)
  assert.equal(trial.medal, 3)
  assert.equal(medal(trial.event, trial.time + fixedDt), 2)
  const loaded = new Journal()
  assert.equal(loaded.points(game.races), 3)
  assert.equal(loaded.options.rival, 'Solo')
  assert.deepEqual(loaded.records[id].splits, trial.splits)
  game.race()
  const retry = game.trial!
  assert.equal(retry.ghost(), undefined)
  loaded.options.rival = 'Auto'
  retry.chooseRival(loaded)
  assert.equal(retry.rivalName, 'Personal best')
  assert.ok(distance(retry.ghost()!, game.car) < 0.05)
  retry.time = trial.splits[0] - 1 - fixedDt
  game.car.place(retry.route.at(retry.next))
  advance(game, 1)
  assert.ok(Math.abs(retry.gap + 1) < 1e-7)
})

test('a stale tab keeps the best scores, discoveries and matching ghost when changing audio', (t) => {
  storage(t)
  const a = new Journal(),
    b = new Journal(),
    id = rounds[0].id
  a.found.add(3)
  a.golf = 11
  a.deliveries[id] = { score: 2900, rating: 2 }
  a.records.baja = { time: 77, splits: [12, 77] }
  a.bestSlide = 245
  a.persist()
  a.saveGhost('baja', 77, [1, 2, 3])
  b.found.add(4)
  b.golf = 14
  b.deliveries[id] = { score: 2550, rating: 3 }
  b.records.baja = { time: 105, splits: [22, 105] }
  b.options.muted = true
  b.persist()
  b.saveGhost('baja', 105, [4, 5, 6])
  const c = new Journal()
  assert.deepEqual(c.found, new Set([3, 4]))
  assert.equal(c.golf, 11)
  assert.equal(c.bestSlide, 245)
  assert.equal(c.options.muted, true)
  assert.deepEqual(c.deliveries[id], { score: 2900, rating: 3 })
  assert.deepEqual(c.records.baja, a.records.baja)
  assert.deepEqual(c.loadGhost('baja'), [1, 2, 3])
})

test('browsing the events while paused does not change the active restart', () => {
  const g = new Session(streets)
  g.race(0)
  g.open('pause')
  g.open('events')
  g.selection = 2
  g.screen = 'pause'
  assert.equal(g.currentRace, 0)
  g.restart()
  assert.equal(g.trial!.event, g.races[0])
  g.deliver(1)
  g.open('pause')
  g.open('courier')
  g.round = 0
  g.screen = 'pause'
  assert.equal(g.currentRound, 1)
  g.restart()
  assert.equal(g.job!.round, rounds[1])
})
