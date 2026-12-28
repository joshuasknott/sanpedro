import test from 'node:test'
import assert from 'node:assert/strict'
import { Session } from '../src/game/session.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { medal } from '../src/game/events.ts'
import { data, loadStreets } from './fixture.ts'
import { decodePace } from '../src/game/pace.ts'

const streets = loadStreets()
const runs = decodePace(Uint8Array.from(data('pace.bin')).buffer)

test('Calle 8 bend gives road grip on asphalt and loose grip on the adjacent verge', () => {
  const { car } = new Session(streets)
  const hit = { kind: 0 }
  for (const [z, kind] of [
    [1047.11, 1],
    [1049.44, 5],
    [1047.11, 1],
  ]) {
    car.place({ x: -1608.12, z, yaw: 2.27 })
    streets.index!.sample(car.x, car.z, hit)
    assert.equal(hit.kind, kind)
    car.step(fixedDt, neutral())
    assert.ok(car.edge > 1.4)
    assert.equal(car.offroad, kind !== 1)
  }
})

test('Grand roundabout counts down to the chosen exit on Avenida Carlos Cano', () => {
  const g = new Session(streets, runs)
  g.race(1)
  const t = g.trial!
  const circle = t.route.turns[0]
  assert.ok(circle.exit && circle.exit - circle.s > 100)
  assert.equal(circle.name, 'Avenida Carlos Cano')
  t.progress = circle.s - 30
  assert.equal(g.instruction?.metres, 30)
  assert.ok(!g.instruction?.exiting)
  for (let d = circle.s; d < circle.exit; d += 2) {
    t.progress = d
    const instruction = g.instruction!
    assert.ok(instruction.circle && instruction.exiting)
    assert.equal(instruction.text, circle.name)
    assert.equal(instruction.metres, circle.exit - d)
  }
  t.progress = circle.exit
  assert.ok(!g.instruction!.exiting)
  assert.ok(g.instruction!.metres > 300)
  const next = t.route.turns[1]
  assert.ok(next.circle && next.exit)
  assert.ok(next.s > 1346 && next.s < 1348)
  assert.equal(t.route.at(next.s + 0.2).road.curve, true)
  assert.equal(t.route.at(next.s - 0.2).road.curve, false)
})

for (const duel of [false, true])
  test(`A live drift banks on the finish line in ${duel ? 'a race' : 'a trial'}`, () => {
    const g = new Session(streets, runs)
    g.race(1, duel)
    const t = g.trial!
    t.time = 126
    t.index = t.event.gates.length - 1
    t.progress = t.next - 0.1
    g.car.place(t.route.at(t.progress))
    g.combo = 85.68
    g.chainTime = 1.36
    g.step(fixedDt, neutral())
    assert.equal(g.screen, 'result')
    assert.equal(g.save.bestSlide, 85)
    assert.equal(g.combo, 0)
    assert.equal(g.chainTime, 0)
    assert.equal(g.message, undefined)
    g.restart()
    assert.equal(g.save.bestSlide, 85)
  })

test('Costa del Sol bronze leaves room for a clean, cautious keyboard run', () => {
  const course = new Session(streets, runs).races[1]
  assert.equal(medal(course, 127.13), 1)
  assert.equal(medal(course, 135.1), 0)
  assert.equal(medal(course, 100), 2)
  assert.equal(medal(course, 80), 3)
})
