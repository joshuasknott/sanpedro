import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Group, InstancedMesh, Matrix4, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { createCar } from '../src/car/index.ts'
import { groundShadow } from '../src/view/shadow.ts'
import { Rig } from '../src/view/rig.ts'
import { createWalker } from '../src/walker/index.ts'
import { straight, town } from './fixture.ts'

function photo(buildings: number[][] = []) {
  // Keep the tyre shadow out of the vertex bounds of the car.
  const root = new Group(),
    car = createCar()
  root.add(car.root)
  const session = {
    screen: 'photo',
    streets: town([], buildings),
    car: straight().car,
    walking: false,
    active: false,
    time: 0,
    relocation: 0,
  }
  const rig: Rig = Object.assign(Object.create(Rig.prototype), {
    root,
    car,
    orbit: {},
    shadow: groundShadow(),
    target: new Vector3(),
    camera: new PerspectiveCamera(55, 16 / 9, 0.075, 24500),
    cockpit: { root: new Group() },
    pilot: { root: new Group(), update() {} },
    walker: createWalker(session),
    session: Object.assign(session, { options: { paint: 0 } }),
    systemTime: 0,
    pitch: 0,
    roll: 0,
  })
  rig.enterPhoto()
  return rig
}

function frame(rig: Rig, aspect: number) {
  const { camera, root } = rig
  camera.aspect = aspect
  camera.updateProjectionMatrix()
  rig.update(1 / 60, 0, false)
  camera.updateMatrixWorld()
  root.updateMatrixWorld()
  const bounds = new Box3(),
    point = new Vector3(),
    instance = new Matrix4()
  root.traverse((mesh) => {
    if (!(mesh instanceof Mesh)) return
    const vertices = mesh.geometry.attributes.position
    for (let i = 0; i < (mesh instanceof InstancedMesh ? mesh.count : 1); i++) {
      if (mesh instanceof InstancedMesh) mesh.getMatrixAt(i, instance)
      else instance.identity()
      for (let j = 0; j < vertices.count; j++) {
        point.fromBufferAttribute(vertices, j).applyMatrix4(instance).applyMatrix4(mesh.matrixWorld)
        bounds.expandByPoint(point.project(camera))
      }
    }
  })
  return bounds
}

test('the whole Riviera fits on narrow phones and the open landscape shot stays unchanged', () => {
  const rig = photo()
  for (const aspect of [320 / 960, 390 / 844, 9 / 16, 3 / 4, 1, 16 / 9, 844 / 390]) {
    const { min, max } = frame(rig, aspect)
    assert.ok(min.x > -0.9 && max.x < 0.9 && min.y > -0.9 && max.y < 0.9)
    if (aspect < 1) assert.ok((max.x - min.x) / 2 > 0.7)
    else assert.equal(rig.camera.fov, 48)
    assert.deepEqual(rig.orbit, { angle: -0.94, elevation: 0.21, radius: 7, fov: 48 })
  }
  rig.scroll(-300)
  const close = frame(rig, 390 / 844)
  assert.ok(close.max.x > 1, 'deliberate close-ups can still crop the car')
  rig.scroll(10000)
  rig.drag(0, -1000)
  rig.update(1 / 60, 0, false)
  assert.equal(rig.orbit.radius, 58)
  assert.equal(rig.camera.position.y, 0.22)
})

test('entry chooses the open side, low orbits clear intervening walls and overhead views stay free', () => {
  const rig = photo([[1, 0, -5, -10, -4, -10, -4, 10, -5, 10]])
  assert.equal(rig.orbit.angle, 0.94)
  rig.orbit.angle = -0.94
  const { min, max } = frame(rig, 390 / 844)
  assert.ok(min.x > -0.9 && max.x < 0.9)
  const p = rig.camera.position
  assert.ok(p.x > -4 && p.x < -3)
  assert.ok(Math.abs(Math.hypot(p.x, p.y - 0.76, p.z) - 7) < 1e-6)
  assert.equal(rig.orbit.elevation, 0.21)
  // Follow a flat facade in small angular increments without a staircase in camera height.
  for (let i = 0; i < 100; i++) {
    const height = p.y
    rig.drag(-1 / 6, 0)
    rig.update(1 / 60, 0, false)
    assert.ok(Math.abs(p.y - height) < 0.02)
  }
  rig.scroll(10000)
  rig.drag(0, 220)
  rig.update(1 / 60, 0, false)
  assert.ok(p.x < -5)
  assert.equal(p.y, 0.76 + 58 * Math.sin(rig.orbit.elevation))
})

test('the wall guard remains continuous above 45 degrees and clears more distant towers', () => {
  const rig = photo([[6, 1, -2, 2, 2, 2, 2, 12, -2, 12]])
  rig.orbit.angle = 0
  for (const angle of [0.3, Math.PI / 4 - 0.001, Math.PI / 4, Math.PI / 4 + 0.001, 1.14]) {
    rig.orbit.elevation = angle
    rig.update(1 / 60, 0, false)
    assert.ok(Math.abs(rig.camera.position.z - 1.7) < 0.001)
  }
  const behind = photo([
    [1, 1, -4, 5, 4, 5, 4, 8, -4, 8],
    [10, 1, -4, 10, 4, 10, 4, 19, -4, 19],
  ])
  behind.orbit.angle = 0
  behind.orbit.radius = 25
  behind.orbit.elevation = 0.9
  behind.update(1 / 60, 0, false)
  assert.ok(Math.abs(behind.camera.position.z - 9.7) < 0.001)
})
test('on-foot photo refocus and export preserve pose after swinging free of a wall', () => {
  const rig = photo([[2, 1, -3, 1.6, 3, 1.6, 3, 7, -3, 7]])
  const game = Reflect.get(rig, 'session')
  new Group().add(rig.root)
  Object.assign(game, {
    walking: true,
    walker: { x: 0, z: 0, yaw: 0, pitch: 0, speed: 0, steps: 0 },
    physics: { test: () => false },
    time: 0,
    relocation: 0,
  })
  game.car.x = 3
  game.options.followOnFoot = true
  rig.enterPhoto()
  rig.update(1 / 60, 0, false)
  rig.orbit.angle = Math.PI / 2
  rig.update(1 / 60, 0, false)
  assert.ok(rig.camera.position.x > 2.5)
  const first = rig.camera.position.clone(),
    direction = rig.camera.quaternion.clone()
  for (const dt of [1 / 60, 0.095, 0]) {
    rig.update(dt, 0, false)
    assert.deepEqual(rig.camera.position, first)
    assert.ok(rig.camera.quaternion.equals(direction))
  }
})
