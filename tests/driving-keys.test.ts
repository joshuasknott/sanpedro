import assert from 'node:assert/strict'
import test from 'node:test'
import { heading, random, turn } from '../src/math.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import type { Input } from '../src/game/physics.ts'
import { Session } from '../src/game/session.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()

// Approximate a driver following the visible line, with small aiming errors and
// occasional late decisions. Every input is a whole key held for at least 100 ms.
function follow(game: Session) {
  const rng = random(42)
  const car = game.car
  let keys = neutral()
  for (let i = 0; i < 1500 && game.active; i++) {
    if (game.nearBeach && !game.walking && Math.abs(car.speed) < 0.5) {
      game.exitOrEnter()
      assert.ok(game.walking)
    }
    if (game.walking && game.target === undefined) break
    if (rng() >= 0.04) {
      if (game.walking) {
        const angle = game.instruction!.angle
        keys = {
          ...neutral(),
          gas: +(Math.abs(angle) < 1),
          boost: true,
          steer: Math.abs(angle) > 0.12 ? Math.sign(angle) : 0,
        }
      } else if (game.nearBeach) {
        keys = { ...neutral(), brake: 1 }
      } else {
        const guide = game.guide!
        const p = game.progress,
          v = Math.max(0, car.speed)
        const aim = guide.at(p + 4 + v * 0.62, game.trial ? 0 : 0.74)
        const error =
          turn(heading(aim.x - car.x, aim.z - car.z) - car.yaw - car.rate * 0.16) + (rng() - 0.5) * 0.035

        // Look a few seconds ahead and slow down for bends and the beach stop.
        let target = 19
        for (let d = 0; d <= Math.max(18, v * 2.5); d += 4) {
          const bend = Math.abs(turn(guide.at(p + d + 5).yaw - guide.at(p + d - 5).yaw))
          const cap =
            guide.at(p + d).road.curve || bend > 0.8
              ? 4.5
              : bend > 0.4
                ? 8
                : bend > 0.24
                  ? 12
                  : bend > 0.12
                    ? 15
                    : 19
          target = Math.min(target, Math.sqrt(cap ** 2 + 16 * Math.max(0, d - v * 0.3)))
        }
        if (!game.trial) target = Math.min(target, Math.sqrt(16 * Math.max(0, guide.length - p - 9)))
        target += (rng() - 0.5) * 1.2
        keys = {
          ...neutral(),
          gas: +(v < target + (keys.gas ? 0.5 : -1.5)),
          brake: +(v > target + (keys.brake ? 0.4 : 1.9)),
          steer: Math.abs(error) > 0.046 ? Math.sign(error) : 0,
        }
      }
    }
    for (let j = 0; j < 12; j++) {
      game.step(fixedDt, keys)
      assert.equal(car.impact, 0)
      assert.equal(car.offroad, false)
    }
  }
}

for (const assist of [true, false]) {
  test(`10 Hz keys finish Down to the sea and reach the beach on foot (assist ${assist})`, () => {
    const game = new Session(streets)
    game.options.steering = assist
    game.race(game.races.findIndex((event) => event.id === 'baja'))
    follow(game)
    const trial = game.trial!
    assert.equal(game.screen, 'result')
    assert.equal(trial.index, trial.event.gates.length)
    assert.ok(trial.perfect && trial.medal >= 1)

    game.title()
    game.roam()
    follow(game)
    assert.ok(game.walking && game.save.found.has(0))
    assert.equal(game.destination, undefined)
  })
}

test('a keyboard drift on Calle 8 survives countersteering and banks after release', () => {
  const game = new Session(streets)
  game.roam()
  const car = game.car
  function hold(tenths: number, input: Partial<Input>) {
    const keys = { ...neutral(), ...input }
    for (let i = 0; i < 12 * tenths; i++) {
      game.step(fixedDt, keys)
      assert.equal(car.offroad, false)
      assert.equal(car.impact, 0)
    }
  }
  hold(22, { gas: 1 })
  assert.ok(car.speed > 11 && car.speed < 18)
  game.exitOrEnter()
  assert.equal(game.walking, false)
  // Link three left-right sweeps while keeping W and Space down.
  for (let sweep = 0; sweep < 3; sweep++) {
    hold(4, { gas: 1, slide: true, steer: 1 })
    hold(8, { gas: 1, slide: true, steer: -1 })
    hold(4, { gas: 1, slide: true, steer: 1 })
  }
  assert.ok(game.multiplier >= 2)
  const score = Math.floor(game.combo)
  hold(23, {})
  assert.equal(game.combo, 0)
  assert.equal(game.multiplier, 1)
  assert.ok(game.banked >= score && score > 0)
  assert.equal(game.save.bestSlide, game.banked)
})
