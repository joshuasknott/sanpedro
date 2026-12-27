import assert from 'node:assert/strict'
import test from 'node:test'
import { Session } from '../src/game/session.ts'
import { footSound } from '../src/sound/index.ts'
import { foley, Footfalls } from '../src/sound/foley.ts'
import { sampleSea } from '../src/world/waves.ts'
import { loadStreets } from './fixture.ts'

const game = new Session(loadStreets())
game.roam()

test('entry and exit trigger the latch once, rescue beside the car stays quiet', () => {
  const feet = new Footfalls()
  const tick = () => {
    if (game.cues.splice(0).includes('door')) feet.doorCue()
    return feet.update(footSound(game))
  }
  assert.equal(tick(), undefined)
  game.exitOrEnter()
  assert.equal(tick(), 'exit')
  assert.equal(tick(), undefined)
  game.exitOrEnter()
  assert.equal(tick(), 'enter')
  game.exitOrEnter()
  assert.equal(tick(), 'exit')
  game.rescue()
  assert.equal(tick(), undefined)
  game.exitOrEnter()
  assert.equal(tick(), 'exit')
  game.walker.x += 12
  game.exitOrEnter()
  assert.equal(tick(), undefined)
  game.screen = 'golf'
  assert.equal(game.walking, true)
  assert.equal(footSound(game), undefined)
  game.screen = 'drive'
  game.rescue()
})

function sequence(speed: number, fps: number, travel = speed, deck?: number) {
  const feet = new Footfalls(),
    hits = []
  const start = { ...footSound(game)!, walking: true, speed, deck }
  for (let i = 0; i <= fps * 5; i++) {
    const time = i / fps
    const hit = feet.update({ ...start, time, x: start.x + travel * time })
    if (hit && typeof hit !== 'string') hits.push(hit)
  }
  return hits
}

test('two contacts per stride, including reverse, with no steps into a wall', () => {
  for (const fps of [15, 60, 120]) {
    for (const speed of [2.3, -2.3, 5.6]) {
      const hits = sequence(speed, fps)
      const expected = (10 * Math.abs(speed)) / (speed === 5.6 ? 2.86 : 1.73)
      assert.ok(Math.abs(hits.length - expected) < 1)
      assert.ok(hits.every((h, i) => !i || h.side !== hits[i - 1].side))
    }
    assert.deepEqual(sequence(5.6, fps, 0), [])
    assert.deepEqual(sequence(2.3, fps, 0.01), [])
  }
})

test('pause, resume, relocation and jumps discard stale contacts and queued doors', () => {
  const feet = new Footfalls()
  const frame = { ...footSound(game)!, walking: true, speed: 5.6 }
  feet.update(frame)
  feet.doorCue()
  assert.equal(feet.update(undefined), undefined)
  assert.equal(feet.update({ ...frame, walking: false, relocation: frame.relocation + 1 }), undefined)
  assert.equal(feet.update(frame), undefined)
  for (let i = 1; i < 10; i++) {
    assert.equal(feet.update({ ...frame, x: frame.x + i * 12, time: frame.time + i / 10 }), undefined)
  }
})

test('contact layers vary by material and strike, and stay short', () => {
  const play = foley()
  const hits = sequence(2.3, 60, 2.3, 0)
  assert.ok(hits.length && hits.every((h) => h.surface === 'bridge'))
  const render = (surface: (typeof hits)[number]['surface']) => {
    const bursts: number[][] = [],
      tones: number[][] = []
    play(
      {
        burst: (t, duration, level, hz) => bursts.push([t, duration, level, hz]),
        tone: (t, duration, level, hz) => tones.push([t, duration, level, hz]),
      },
      0,
      { ...hits[0], surface },
    )
    assert.ok([...bursts, ...tones].every(([at, length, gain]) => at >= 0 && at + length < 0.3 && gain > 0))
    return { bursts, tones }
  }
  assert.equal(render('bridge').tones.length, 1)
  assert.equal(render('ground').tones.length, 0)
  assert.ok(render('sand').bursts[2][1] > render('asphalt').bursts[2][1])
  assert.notDeepEqual(render('ground'), render('ground'))
})

// Land the first strike at the requested position and simulation time.
function beachStep(x: number, inland: number, time: number, deck?: number) {
  const feet = new Footfalls()
  const z = game.streets.shore(x) - inland
  const frame = { ...footSound(game)!, walking: true, speed: 2.3, x, deck }
  for (let i = 4; i > 0; i--) {
    assert.equal(feet.update({ ...frame, time: time - i / 16, z: z - (frame.speed * i) / 16 }), undefined)
  }
  const hit = feet.update({ ...frame, time, z })
  assert.ok(hit && typeof hit !== 'string')
  const bursts: number[][] = [],
    tones: number[][] = []
  foley()(
    {
      burst: (...args: number[]) => bursts.push(args),
      tone: (...args: number[]) => tones.push(args),
    },
    0,
    hit,
  )
  return { hit, bursts, tones }
}

test('the same sand dries, compacts and splashes with each wave at Guadalmina and Calle 12', () => {
  const sea = sampleSea(game.streets)
  for (const [x, low, ebb, high] of [
    [-1460, 4, 6, 1],
    [-1100, 6, 2, 4],
  ]) {
    const z = game.streets.shore(x) - 1
    const depth = (time: number) => sea(x, z, time) - game.streets.surface(x, z)
    const dry = beachStep(x, 1, low)
    const damp = beachStep(x, 1, ebb)
    const wet = beachStep(x, 1, high)
    assert.ok(depth(low) < -0.1 && depth(ebb) < 0 && depth(high) > 0)
    assert.deepEqual(dry, beachStep(x, 12, high))
    assert.equal(dry.hit.surface, 'sand')
    assert.equal(damp.hit.depth, depth(ebb))
    assert.equal(wet.hit.depth, depth(high))
    assert.deepEqual(damp.tones, [])
    assert.ok(dry.bursts[2][1] > damp.bursts[2][1] && damp.bursts[2][1] > wet.bursts[2][1])
    assert.ok(wet.bursts[1][2] > damp.bursts[1][2])
    assert.equal(wet.tones.length, 1)
    assert.ok([...wet.bursts, ...wet.tones].every(([t, length, gain]) => t + length < 0.2 && gain > 0))
    const deeper = beachStep(x, -0.5, high)
    assert.ok(deeper.tones[0][2] > wet.tones[0][2])
  }
})

test('a deck above the wash and sand outside the two beach walks retain their original sounds', () => {
  const deck = beachStep(-1460, 1, 1, 1.5)
  assert.equal(deck.hit.surface, 'bridge')
  assert.equal(deck.hit.depth, undefined)
  assert.deepEqual(beachStep(-800, 1, 1), beachStep(-800, 12, 1))
})
