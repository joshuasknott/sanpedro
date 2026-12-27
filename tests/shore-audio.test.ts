import assert from 'node:assert/strict'
import test from 'node:test'
import { GameApp } from '../src/app.ts'
import { Session } from '../src/game/session.ts'
import { stations } from '../src/skim/round.ts'
import { footSound, Footfalls } from '../src/sound/foley.ts'
import { loadStreets } from './fixture.ts'

test('touch and pen can unlock on release without a click, never during interruption', () => {
  const target = new EventTarget()
  const gestures: string[] = []
  let gesture = ''
  const app = Object.assign(Object.create(GameApp.prototype), {
    sound: {
      async unlock() {
        gestures.push(gesture)
      },
    },
  })
  app.bindAudioGestures(target)
  function pointer(type: string, pointerType: string) {
    gesture = pointerType + ':' + type
    target.dispatchEvent(Object.assign(new Event(type), { pointerType }))
  }
  pointer('pointerdown', 'touch')
  pointer('pointerup', 'touch')
  pointer('pointerup', 'pen')
  pointer('pointerup', 'mouse')
  pointer('pointercancel', 'touch')
  app.interrupted = true
  pointer('pointerup', 'touch')
  assert.deepEqual(gestures, ['touch:pointerdown', 'touch:pointerup', 'pen:pointerup'])
})

test('both skimming sites keep wave motion and aim-relative surf without footsteps', () => {
  const game = new Session(loadStreets())
  game.roam()
  game.exitOrEnter()
  const feet = new Footfalls()
  for (const site of stations(game.streets)) {
    Object.assign(game.walker, site)
    const beach = footSound(game)!
    feet.update(beach)
    game.startSkimming()
    assert.ok(game.skim)
    const aiming = footSound(game)!
    assert.equal(aiming.walking, false)
    assert.ok(aiming.listener)
    assert.deepEqual(aiming.listener, beach.listener)
    assert.equal(feet.update(aiming), undefined)
    game.skim.pan(0.32)
    const right = footSound(game)!.listener!.surf
    game.skim.pan(-0.64)
    const left = footSound(game)!.listener!.surf
    assert.ok(right - left > 0.55)
    const crests = new Set<number>()
    for (let i = 0; i < 180; i++) {
      game.time += 1 / 30
      const frame = footSound(game)!
      crests.add(frame.listener!.crest!)
      assert.equal(feet.update(frame), undefined)
    }
    assert.ok(crests.size > 1)
    game.options.muted = true
    assert.equal(footSound(game)?.listener, undefined)
    game.options.muted = false
    game.screen = 'skimPause'
    assert.equal(footSound(game), undefined)
    game.leaveBeachGame()
    assert.equal(feet.update(footSound(game)), undefined)
    assert.equal(footSound(game)?.walking, true)
  }
})
