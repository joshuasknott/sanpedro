// Run with node --experimental-strip-types --test scripts/car/check.test.ts
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  Color,
  DataTexture,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Vector2,
  Vector3,
} from 'three'
import { createCar } from '../../src/car/index.ts'
import { instruments } from '../../src/cockpit/instruments.ts'
import { Labels, print } from '../../src/cockpit/printing.ts'
import { Trim } from '../../src/cockpit/trim.ts'

test('the wheels roll in the direction of travel and steering pivots the front axle only', () => {
  const { root, update } = createCar()
  const transform = (name: string, i: number) => {
    const mesh = root.getObjectByName(name)
    assert(mesh instanceof InstancedMesh)
    const matrix = new Matrix4()
    mesh.getMatrixAt(i, matrix)
    return matrix
  }
  const wheel = (i: number) => transform('Tyres', i)
  const frontBrake = () => transform('Calipers', 1)
  const yaw = 0.28
  update(0, 0, yaw, false, false)
  const steered = frontBrake()
  update(0.05, 4, yaw, false, false)
  for (let i = 0; i < 4; i++) {
    const matrix = wheel(i)
    const side = Math.sign(matrix.elements[12])
    const front = matrix.elements[14] < 0
    const axle = new Vector3(side, 0, 0).transformDirection(matrix)
    assert(Math.abs(axle.z + (front ? Math.sin(yaw) : 0)) < 1e-6)
    // At the road, the surface of a forward-rolling tyre moves towards +Z.
    assert(new Vector3(0, -1, 0).transformDirection(matrix).z > 0)
    assert(matrix.equals(transform('Alloys and discs', i)))
  }
  assert(steered.equals(frontBrake()))
  update(0.05, -4, yaw, false, false)
  assert.equal(new Vector3(0, -1, 0).transformDirection(wheel(1)).y, -1)
})

test('paint and lighting are independent and omitting reverse clears the reversing lamps', () => {
  const { root, update, setPaint } = createCar(0x154455)
  const material = (name: string) => {
    const mesh = root.getObjectByName(name)
    assert(mesh instanceof Mesh && mesh.material instanceof MeshStandardMaterial)
    return mesh.material
  }
  const lamps = () =>
    ['Headlamps', 'Stop lamps', 'Reversing lights'].map((name) => material(name).emissiveIntensity > 0)
  const tail = material('Position lamps')
  const running = tail.emissiveIntensity
  const paint = material('Coachwork')
  assert.equal(paint.color.getHex(), 0x154455)
  assert.deepEqual(lamps(), [false, false, false])
  update(0, 0, 0, false, true, true)
  assert.deepEqual(lamps(), [true, false, true])
  assert(tail.emissiveIntensity > running)
  setPaint(0xac0219)
  assert.equal(paint.color.getHex(), 0xac0219)
  assert.deepEqual(lamps(), [true, false, true])
  update(0, 0, 0, true, false)
  assert.deepEqual(lamps(), [false, true, false])
  assert.equal(tail.emissiveIntensity, running)
})

test('only the selected amber front and rear lenses emit, independently on each Riviera', () => {
  const car = createCar()
  const rival = createCar(undefined, true)
  const amber = new Set([0xd95d16, 0xffaf37, 0xab3407, 0xf18d25])
  function check(rig: typeof car, signal: number) {
    const mesh = rig.root.getObjectByName('Reflectors')
    assert(mesh instanceof Mesh && mesh.material instanceof MeshStandardMaterial)
    const mask = mesh.material.emissiveMap
    assert(mask instanceof DataTexture && mask.image.data)
    mask.updateMatrix()
    const { position, color, uv } = mesh.geometry.attributes
    const ends = new Set<number>()
    const sample = new Vector2()
    const tint = new Color()
    for (let i = 0; i < position.count; i++) {
      const side = Math.sign(position.getX(i))
      const lens = amber.has(tint.fromBufferAttribute(color, i).getHex())
      mask.transformUv(sample.fromBufferAttribute(uv, i))
      const pixel = Math.min(mask.image.width - 1, Math.floor(sample.x * mask.image.width))
      const lit = mask.image.data[4 * pixel] > 0 && mesh.material.emissiveIntensity > 0
      assert.equal(lit, lens && side === signal)
      if (lit) ends.add(Math.sign(position.getZ(i)))
    }
    assert.deepEqual(ends, new Set(signal ? [-1, 1] : []))
  }
  car.update(0, 0, 0, true, true, true, -1)
  check(car, -1)
  check(rival, 0)
  car.update(0, 0, 0, false, false, false, 1)
  check(car, 1)
  car.update(0, 0, 0, false, false)
  check(car, 0)
})

test('the clock arrows follow each pulse and clear without changing the other warning lamps', () => {
  const labels = new Labels()
  const lamps = new Map<number, typeof print.off>()
  labels.add = (face, _w, _h, box) => {
    const x = face(0, 0, 0)[0]
    return (next) => {
      if (box === print.off) lamps.set(x, next)
    }
  }
  const update = instruments(new Group(), new Trim(), labels)
  update(0, 0, 7000, 1, true, -1)
  assert.equal(lamps.get(-0.078), print.left)
  assert.equal(lamps.get(0.078), print.off)
  update(0, 0, 7000, 1, true, 1)
  assert.equal(lamps.get(-0.078), print.off)
  assert.equal(lamps.get(0.078), print.right)
  update(0, 0, 7000, 1, true)
  assert.equal(lamps.get(-0.078), print.off)
  assert.equal(lamps.get(0.078), print.off)
  assert.equal(lamps.get(-0.013), print.shift)
  assert.equal(lamps.get(0.013), print.beam)
})
