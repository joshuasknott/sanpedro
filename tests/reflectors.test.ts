import assert from 'node:assert/strict'
import test from 'node:test'
import { pixels, Reflectors } from '../src/view/reflectors.ts'
import { town } from './fixture.ts'

function cell(field: Reflectors, x: number, z: number) {
  const i = Math.floor((x - field.x) * 2),
    j = Math.floor((z - field.z) * 2)
  const k = (i + j * pixels) * 4
  return Array.from(field.data.subarray(k, k + 4))
}

test('reflectors follow a concave house, leaving the courtyard and road visible', () => {
  const floor = [2, 0, -2, 2, 10, 2, 10, 5, 5, 5, 5, 12, -2, 12]
  const env = new Reflectors(town([], [floor]), [])
  assert.ok(env.move(0, 0))
  assert.deepEqual(cell(env, 2, 10), [64, 91, 42, 255])
  assert.equal(cell(env, 9, 10)[3], 0)
  assert.equal(cell(env, 9, 4)[3], 255)
  assert.equal(cell(env, 1, 1)[3], 0)
  assert.equal(env.move(9.88, 9.88), false)
  assert.equal(env.move(10.3, 0), true)
  assert.deepEqual(cell(env, 2, 10), [64, 91, 42, 255])
  env.move(135, 130)
  assert.equal(
    env.data.some((value) => value !== 0),
    false,
  )
})

test('pine crowns admit light below the branches and stay aligned across field refreshes', () => {
  const env = new Reflectors(town([]), [{ x: 5.25, z: -2.25, kind: 'pine', width: 1, height: 1, tone: 1, yaw: 0 }])
  env.move(-4, 0)
  const first = cell(env, 5.25, -2.25)
  assert.ok(first[0] / 4 + env.bottom > 4)
  assert.ok(first[1] / 4 + env.bottom > 10)
  assert.equal(first[3], 255)
  assert.equal(cell(env, 11, -2.25)[3], 0)
  assert.ok(env.move(12.25, 8.1))
  assert.deepEqual(cell(env, 5.25, -2.25), first)
})
