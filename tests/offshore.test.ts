import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { seaMesh } from '../src/world/horizon.ts'
import { loadStreets } from './fixture.ts'

test('inland sea draws retain every potentially visible triangle in its original order across passes', () => {
  const streets = loadStreets()
  const sea = seaMesh(streets, new THREE.ShaderMaterial())
  const g = sea.geometry,
    index = g.index!,
    position = g.getAttribute('position')
  const original = index.array.slice(),
    uploaded = original.slice()
  const camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.075, 24500)
  const point = new THREE.Vector4()
  function mask(i: number, y: number) {
    point
      .set(position.getX(i), y, position.getZ(i), 1)
      .applyMatrix4(camera.matrixWorldInverse)
      .applyMatrix4(camera.projectionMatrix)
    const { x, y: h, w } = point
    return (x < -w ? 1 : 0) | (x > w ? 2 : 0) | (h < -w ? 4 : 0) | (h > w ? 8 : 0)
  }

  function draw(x: number, y: number, z: number, yaw: number) {
    camera.position.set(x, y, z)
    camera.rotation.set(-0.055, yaw, 0, 'YXZ')
    camera.updateMatrixWorld()
    const version = index.version
    sea.onBeforeRender(null!, null!, camera, g, sea.material, null!)
    if (version !== index.version) {
      for (const { start, count } of index.updateRanges)
        uploaded.set(index.array.subarray(start, start + count), start)
      index.clearUpdateRanges()
    }
    assert.deepEqual(uploaded, index.array)
    const { start, count } = g.drawRange
    const outside = new Uint8Array(position.count)
    for (let i = 0; i < position.count; i++) outside[i] = mask(i, -0.221) & mask(i, 0.507)
    // Walk the original stream, independently of the packed margins. Any
    // triangle absent from the draw must fail a common homogeneous clip test.
    let cursor = start
    for (let i = 0; i < original.length; i += 3) {
      const a = original[i],
        b = original[i + 1],
        c = original[i + 2]
      if (
        cursor < start + count &&
        uploaded[cursor] === a &&
        uploaded[cursor + 1] === b &&
        uploaded[cursor + 2] === c
      )
        cursor += 3
      else if (!(outside[a] & outside[b] & outside[c])) assert.fail(`missing visible triangle ${i / 3}`)
    }
    assert.equal(cursor, start + count)
    return count / 3
  }

  const palms = () => draw(-1421.523, 26.872, 956.216, 2.995)
  const first = palms()
  assert.ok(first < 80000)
  const version = index.version
  assert.equal(draw(-1421.523, 26.872, 956.216, 2.995 - Math.PI), 0)
  assert.equal(palms(), first)
  assert.equal(index.version, version)
  assert.ok(draw(-1425.556, 26.785, 968.228, 2.46072) < 70000)
  draw(-1500, 1.6, streets.shore(-1500) - 2, -2.4)
  draw(-1417.169, 26.677, 961.702, 2.206)
  assert.deepEqual(index.array, original)
  assert.equal(palms(), first)
})

test('alternating cockpit and mirror draws keep two independent sea index buffers', () => {
  const streets = loadStreets()
  const sea = seaMesh(streets, new THREE.ShaderMaterial())
  const g = sea.geometry
  const main = new THREE.PerspectiveCamera(64, 16 / 9, 0.075, 24500)
  const mirror = new THREE.PerspectiveCamera(2 * THREE.MathUtils.radToDeg(Math.atan(0.36)), 512 / 144, 0.18, 24500)
  const yaw = THREE.MathUtils.degToRad(40)
  main.position.set(-1421, 1.5, streets.shore(-1421) - 2)
  main.rotation.set(-0.045, yaw, 0, 'YXZ')
  mirror.position.copy(main.position)
  mirror.rotation.y = yaw + Math.PI

  function draw(camera: THREE.Camera) {
    camera.updateMatrixWorld()
    sea.onBeforeRender(null!, null!, camera, g, sea.material, null!)
    assert.ok(g.drawRange.count > 0)
    return g.index!
  }

  const front = draw(main)
  const frontRange = { ...g.drawRange }
  const frontIndices = front.array.slice(frontRange.start, frontRange.start + frontRange.count)
  const rear = draw(mirror)
  const rearRange = { ...g.drawRange }
  assert.notEqual(front, rear)
  assert.notDeepEqual(frontRange, rearRange)
  const versions = [front.version, rear.version]
  assert.ok(front.version + rear.version > 0)
  for (let i = 0; i < 4; i++) {
    assert.equal(draw(main), front)
    assert.deepEqual(g.drawRange, frontRange)
    assert.equal(draw(mirror), rear)
    assert.deepEqual(g.drawRange, rearRange)
  }
  assert.deepEqual([front.version, rear.version], versions)

  // Extra cameras reuse a slot, even when they need different packed margins.
  const other = main.clone()
  other.rotation.y += 0.4
  const indices = new Set([front, rear, draw(other), draw(main)])
  assert.equal(indices.size, 2)
  assert.deepEqual(g.drawRange, frontRange)
  assert.deepEqual(g.index!.array.subarray(frontRange.start, frontRange.start + frontRange.count), frontIndices)
})
