import assert from 'node:assert/strict'
import test from 'node:test'
import { Session } from '../src/game/session.ts'
import { distance } from '../src/math.ts'
import { pass } from '../src/people/passing.ts'
import { neighbours, travel } from '../src/people/routes.ts'
import { startFromSearch } from '../src/start.ts'
import { Flow } from '../src/traffic/flow.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()

test('Calle 4 traffic continues past a blocked Calle 16 and can turn in once the parked car leaves', () => {
  const game = new Session(streets)
  game.title()
  assert.ok(startFromSearch(game, '?start=calle16'))
  const flow = new Flow(streets)
  const x = -1417.169,
    z = 961.702
  for (const leaves of [false, true]) {
    flow.reset(x, z, game.car)
    // Follow the same car from Calle 8 through the fork in both runs.
    const lead = flow.drivers.find(
      (a) => a.path.points[1].road.name === 'Calle 8' && a.path.x < -1590 && a.path.z > 1040 && a.path.z < 1050,
    )
    assert.ok(lead)
    let closest = Infinity
    for (let i = 0; i < 600; i++) {
      flow.update(x, z, 0.1, undefined, 0, leaves && i >= 50 ? undefined : game.car)
      assert.ok(flow.drivers.includes(lead))
      assert.ok(lead.waiting < 2)
      closest = Math.min(closest, distance(lead.path, game.car))
    }
    assert.ok(leaves ? closest < 1 : closest > 35)
  }
})

test('a walker approaching the chapel bend sidesteps smoothly on both passes', () => {
  const walker = neighbours().find((a) => a.seed === 0.2)!
  const { physics } = new Session(streets)
  for (const time of [132.5, 188]) {
    const player = { ...travel(walker, time), speed: 0 }
    let previous = travel(walker, time - 4)
    for (let i = -239; i <= 240; i++) {
      const p = travel(walker, time + i / 60)
      pass(walker, p, player, physics, false)
      assert.ok(distance(p, player) > 0.72)
      assert.ok(distance(p, previous) < 1.7 / 60)
      assert.ok(Math.abs(p.yaw - previous.yaw) < 0.035)
      previous = p
    }
  }
})
