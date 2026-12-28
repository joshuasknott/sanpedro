import assert from 'node:assert/strict'
import test from 'node:test'
import { enclosureAccess } from '../src/azotea/enclosures.ts'
import { Session } from '../src/game/session.ts'
import { Footfalls, footSound } from '../src/sound/foley.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()

test('the Calle 17 entrance, garden paths and Azotea gate aprons override the underlying soil', () => {
  const g = new Session(streets)
  g.roam()
  g.walking = true
  function step(x: number, z: number) {
    // Start three tenths of a second before the first heel strike.
    const feet = new Footfalls()
    for (let i = 0; i <= 3; i++) {
      Object.assign(g.walker, { x: x - (3 - i) * 0.23, z, speed: 2.3 })
      g.time += 0.1
      const hit = feet.update(footSound(g))
      if (hit && typeof hit !== 'string') {
        assert.equal(i, 3)
        return hit.surface
      }
    }
    assert.fail('missing heel strike')
  }
  for (const [x, z] of [
    [-1426.42, 782.65],
    [-1430.81, 798],
    [-1457.46, 807.51],
    [-1495.23, 847.92],
    [-1525.18, 870.72],
    [-1536.59, 893.43],
  ]) {
    assert.equal(step(x, z), 'asphalt')
  }
  for (const { x, z, ux, uz } of enclosureAccess) assert.equal(step(x + uz * 0.5, z - ux * 0.5), 'asphalt')
  assert.equal(step(-1454, 856), 'ground')
})

test('Adelfas leaves follow the palm and low borders, fall away in the open and respect mute', () => {
  const g = new Session(streets)
  g.roam()
  g.walking = true
  function at(x: number, z: number, yaw = 0) {
    Object.assign(g.walker, { x, z, yaw })
    return footSound(g)!.listener!
  }
  const entrance = at(-1426.42, 782.65)
  const palm = at(-1430, 782)
  assert.ok(palm.garden > entrance.garden && entrance.garden > 0.2)
  assert.ok(palm.gardenPan < -0.4)
  assert.ok(Math.abs(palm.gardenPan + at(-1430, 782, Math.PI).gardenPan) < 1e-6)
  const border = at(-1525.18, 870.72)
  assert.ok(border.garden > 0.1 && border.garden < 0.3)
  assert.equal(border.water, 0)
  assert.equal(at(-1384, 822).garden, 0)
  for (const { x, z } of enclosureAccess) assert.ok(at(x, z).garden > 0.4)
  g.options.muted = true
  assert.equal(at(-1430, 782), undefined)
})
