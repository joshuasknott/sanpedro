import assert from 'node:assert/strict'
import test from 'node:test'
import { contactHeight, gardenFloor, pavingPoint } from '../src/azahar/floor.ts'
import { level, world } from '../src/azahar/site.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const at = (u: number, v: number) => {
  const { x, z } = world(u, v)
  return gardenFloor(x, z, streets)
}

test('feet and wheels follow both sloped entrances and the dressed cobbles', () => {
  for (const u of [-41.69, -39.38, -32, -5, 3.57, 5.905]) {
    const v = -6.73
    const { x: a, raise } = pavingPoint(u, v)
    const { x, z } = world(a, v)
    const inside = world(a - Math.sign(a) * 0.001, v)
    assert.equal(gardenFloor(inside.x, inside.z, streets)?.sound, 'asphalt')
    assert.ok(Math.abs(contactHeight(streets, inside.x, inside.z) - streets.surface(x, z) - raise) < 0.001)
    assert.ok(Math.abs(raise - (u === -41.69 || u === 5.905 ? 0.008 : 0.037)) < 0.00001)
  }
})

test('the entry bridge and pool deck sound like timber, with separate stone and soil levels', () => {
  assert.deepEqual(at(-8.75, -2.76), { y: level + 0.148, sound: 'bridge' })
  assert.deepEqual(at(-18.34, 13.27), { y: level + 0.035, sound: 'asphalt' })
  assert.deepEqual(at(-28.89, 22.67), { y: level, sound: 'bridge' })
  for (const [x, z] of [
    [-24, 22],
    [-3, 23],
    [1.55, 19],
    [-44, -7],
    [8, -6],
    [-5.33, 30.9],
  ]) {
    assert.equal(at(x, z), undefined)
  }
})
