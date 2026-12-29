import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { Shutter } from '../src/view/shutter.ts'

function setup() {
  const camera = new PerspectiveCamera(62, 16 / 9, 0.075, 24500)
  const body = new Group()
  const rival = new Group()
  const shutter = new Shutter()
  const u = shutter.uniforms
  camera.position.set(-1052, 3, 870)
  const advance = (dt = 1 / 60, speed = 36, reset = false, steer = 0, travel?: number[]) => {
    camera.updateMatrixWorld()
    body.position.copy(camera.position)
    body.position.y -= 2.8
    body.position.z -= 6.8
    body.rotation.y = 0.32
    body.updateMatrixWorld()
    rival.position.copy(body.position)
    rival.position.x += 3
    rival.updateMatrixWorld()
    shutter.frame(camera, body, rival, dt, speed, 0, reset, steer, travel)
    return u.exposure.value
  }
  return { camera, body, rival, shutter, u, advance }
}

test('a moving lens projects points onto the previous frame and identifies both cars in eye space', () => {
  const { camera, body, rival, u, advance } = setup()
  assert.equal(advance(), 0)
  const sign = new Vector3(-1046, 2, 841)
  const prior = sign.clone().project(camera)
  camera.position.z -= 0.6
  camera.rotation.y = 0.012
  assert.ok(advance() > 0)
  const eye = sign.clone().applyMatrix4(camera.matrixWorldInverse)
  assert.ok(eye.applyMatrix4(u.fromEye.value).distanceTo(prior) < 1e-9)
  assert.ok(u.hasOpponent.value)
  for (const [car, matrix] of [
    [body, u.toBody],
    [rival, u.toOpponent],
  ] as const) {
    const wheel = new Vector3(0.84, 0.32, -1.2)
    const view = wheel.clone().applyMatrix4(car.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
    assert.ok(view.applyMatrix4(matrix.value).distanceTo(wheel) < 1e-9)
  }
  rival.visible = false
  advance()
  assert.ok(!u.hasOpponent.value)
})

test('wheel exposure uses the steering axis, live spring travel and distance independent of frame rate', () => {
  const { advance, u } = setup()
  advance()
  const lift = [0.018, -0.01, 0.03, -0.016]
  advance(1 / 30, 32, false, 0.3, lift)
  assert.deepEqual(u.wheelLift.value.toArray(), lift)
  const [cs, sn, travel] = u.wheelMotion.value.toArray()
  assert.equal(cs, Math.cos(0.3))
  assert.equal(sn, Math.sin(0.3))
  assert.ok(Math.abs(travel - 32 * 0.007) < 1e-8)
  advance(1 / 60, -32)
  assert.equal(u.wheelMotion.value.z, -travel)
  assert.deepEqual(u.wheelLift.value.toArray(), [0, 0, 0, 0])
})

test('the shutter closes on camera cuts, resets, visibility gaps, low speed and a stopped clock', () => {
  const { advance, camera, shutter } = setup()
  advance()
  assert.equal(advance(1 / 60, 3), 0)
  assert.equal(advance(1 / 60, 11), 0)
  const rising = advance(1 / 60, 17)
  assert.ok(rising > 0 && rising < advance(1 / 60, 26))
  assert.equal(advance(0), 0)
  assert.equal(advance(), 0)
  assert.ok(advance() > 0)
  assert.equal(advance(0.12), 0)
  camera.rotation.y += Math.PI
  assert.equal(advance(), 0)
  camera.position.x += 25
  assert.equal(advance(), 0)
  camera.fov = 40
  camera.updateProjectionMatrix()
  assert.equal(advance(), 0)
  assert.equal(advance(1 / 60, 35, true), 0)
  const slow = advance(1 / 30)
  const fast = advance(1 / 60)
  assert.ok(slow > 0)
  assert.equal(slow * 2, fast)
  shutter.reset()
  assert.equal(advance(), 0)
})
