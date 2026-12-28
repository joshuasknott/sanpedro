import assert from 'node:assert/strict'
import test from 'node:test'
import { contactHeight, gardenFloor, pavingPoint } from '../src/azahar/floor.ts'
import { porch } from '../src/azahar/roofs.ts'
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

test('the setts reach the full width of the landing and run below both reflecting basins', () => {
  for (let k = -9; k <= 9; k++) {
    const [x, , z] = porch(k / 10, 0, 4.55)
    const step = at(x, z)
    assert.equal(step?.sound, 'asphalt')
    assert.ok(step && Math.abs(level + 0.148 - step.y - 0.168) < 0.012)
  }
  for (const side of [-1, 1]) {
    for (let i = 10; i < 32; i++) {
      const u = i / 10
      const end = 4.2 - 1.06 * ((u - 0.83) / 2.4) ** 2
      for (let d = 0.2; d <= end; d += 0.1) {
        const [x, , z] = porch(side * u, 0, d)
        const w = world(x, z)
        const y = streets.surface(w.x, w.z)
        assert.ok(y + 0.037 * 1.48 < level + 0.068, 'paving breaches water')
      }
    }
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
