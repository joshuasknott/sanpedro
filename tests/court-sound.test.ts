import assert from 'node:assert/strict'
import test from 'node:test'
import { world } from '../src/azahar/site.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { Session } from '../src/game/session.ts'
import { heading } from '../src/math.ts'
import { foley, Footfalls, footSound } from '../src/sound/foley.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
test('court setts give way to timber across the reflecting pools and at the pool deck', () => {
  const game = new Session(streets)
  game.roam()
  game.walking = true
  function strike(u: number, v: number) {
    const feet = new Footfalls()
    const start = world(u, v)
    Object.assign(game.walker, start, { speed: 2.3 })
    feet.update(footSound(game))
    for (let i = 0; i < 20; i++) {
      game.time += 1 / 60
      game.walker.x += 2.3 / 60
      const hit = feet.update(footSound(game))
      if (!hit || typeof hit === 'string') continue
      const clicks: number[] = []
      let tones = 0
      foley()({ burst: (_t, _d, _gain, hz) => clicks.push(hz), tone: () => tones++ }, game.time, hit)
      return { surface: hit.surface, clicks, tones }
    }
    assert.fail('missing strike')
  }
  const court = strike(-18, -7),
    stone = strike(-18, 13)
  assert.equal(court.surface, 'setts')
  assert.equal(stone.surface, 'asphalt')
  assert.equal(court.clicks.length, stone.clicks.length)
  assert.ok(court.clicks[1] > stone.clicks[1])
  assert.equal(court.tones, 0)
  for (const step of [strike(-8.75, -2.76), strike(-28.89, 22.67)]) {
    assert.equal(step.surface, 'bridge')
    assert.equal(step.tones, 1)
  }
})

test('rolling texture follows the car over the setts and clears beyond both aprons', () => {
  const game = new Session(streets)
  game.roam()
  const car = game.car
  const start = world(-17, -7),
    end = world(-31, -7)
  car.place({ ...start, yaw: heading(end.x - start.x, end.z - start.z) })
  const roll = () => footSound(game)!.setts ?? 0
  assert.equal(roll(), 0)
  const levels: number[] = []
  for (let i = 0; i < 240; i++) {
    game.step(fixedDt, { ...neutral(), gas: 1 })
    if (!car.speed) assert.equal(roll(), 0)
    else if (i % 4 === 0) levels.push(roll())
  }
  assert.ok(Math.min(...levels) > 0 && Math.max(...levels) <= 1)
  assert.ok(Math.max(...levels) - Math.min(...levels) > 0.4)
  const level = roll()
  car.speed *= -1
  game.time += 5
  assert.equal(roll(), level)
  game.options.muted = true
  assert.equal(roll(), 0)
  game.options.muted = false
  game.walking = true
  assert.equal(roll(), 0)
  game.walking = false
  for (const u of [8, -45]) {
    Object.assign(car, world(u, -7))
    assert.equal(roll(), 0)
  }
})
