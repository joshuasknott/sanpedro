// node --experimental-strip-types --test scripts/qa/run-deliveries.ts
// Full fixed-step courier drives without traffic. No teleports or resets.
import test from 'node:test'
import assert from 'node:assert/strict'
import { rounds, deliveryRadius } from '../../src/game/courier.ts'
import { fixedDt } from '../../src/game/physics.ts'
import { Session } from '../../src/game/session.ts'
import { distance } from '../../src/math.ts'
import { loadStreets } from '../../tests/fixture.ts'
import { createDriver } from './driver.ts'

const streets = loadStreets()

for (const [index, round] of rounds.entries()) {
  test(round.title, (t) => {
    const game = new Session(streets)
    game.deliver(index)
    const { car, relocation } = game,
      job = game.job!
    for (const [i, stop] of round.stops.entries()) {
      assert.equal(game.destination, stop)
      const route = game.guide!
      const drive = createDriver(route)
      while (game.active && job.delivered === i && game.time < round.limit + 1) {
        const input = drive(car)
        // Reserve 9 m/s² for braking. Release the pedal at rest to avoid reverse.
        const left = route.length - game.progress
        if (left <= 2 + car.speed ** 2 / 18) {
          input.gas = 0
          input.brake = car.speed > 0.4 ? 0.55 : 0
        }
        game.step(fixedDt, input)
      }
      assert.equal(job.delivered, i + 1, stop.name + ' missed by ' + distance(car, stop).toFixed(1) + ' m')
      assert.ok(distance(car, stop) <= deliveryRadius && Math.abs(car.speed) < 1.6, stop.name)
      assert.equal(game.relocation, relocation)
    }
    t.diagnostic(`${game.time.toFixed(2)} s, ${job.score} pts, ${job.hits} hits`)
    assert.equal(game.screen, 'receipt')
    assert.equal(job.hits, 0)
    assert.equal(job.rating, 3)
  })
}
