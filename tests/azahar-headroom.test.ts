import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { frontage } from '../src/azahar/frontage.ts'
import { angle, cos, east, sin, south, world } from '../src/azahar/site.ts'
import { createCar } from '../src/car/index.ts'
import { Suspension } from '../src/car/suspension.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { Session } from '../src/game/session.ts'
import { Site, type Solid } from '../src/heritage/site.ts'
import { heading } from '../src/math.ts'
import { Rig } from '../src/view/rig.ts'
import { groundShadow } from '../src/view/shadow.ts'
import { createWalker } from '../src/walker/index.ts'
import { loadStreets } from './fixture.ts'

// Keep the road contact and suspended body transforms, omitting the canvas cockpit.
function chase(session: Session, aspect: number): Rig {
  const root = new Group()
  const body = new Group()
  const shadow = groundShadow()
  root.add(body, shadow.mesh)
  return Object.assign(Object.create(Rig.prototype), {
    session,
    root,
    shadow,
    suspension: new Suspension(),
    car: { root: body, update() {}, setPaint() {} },
    cockpit: { root: new Group() },
    walker: createWalker(session),
    pilot: { root: new Group(), update() {} },
    camera: new PerspectiveCamera(55, aspect, 0.075, 24500),
    target: new Vector3(),
    follow: new Vector3(),
    systemTime: 0,
    pitch: 0,
    roll: 0,
    sway: 0,
  })
}

const streets = loadStreets()
test('both portal returns use plaster throughout, including the blind slots', () => {
  const game = new Session(streets)
  const site = new Site(streets, [], 'portals', east, south, 54, angle)
  frontage(site, game.garden)
  const wall = site.lime.build()!
  // The shared masonry shader reserves U outside the unit interval
  // for plinths and roof tiles, even along a single long wall.
  const uv = wall.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1)
  wall.dispose()
})

for (const camera of [0, 1]) {
  test(`chase ${camera} passes below both lintels and clears the closing gates`, () => {
    const game = new Session(streets)
    game.roam()
    game.options.camera = camera
    const { garden, car } = game
    const solids: Solid[] = []
    const site = new Site(streets, solids, 'portals', east, south, 54, angle)
    const material = new MeshBasicMaterial({ side: DoubleSide })
    const doors = frontage(site, garden).map((batch) => new Mesh(batch.build(), material))
    game.physics.add(solids)
    site.root.add(...doors, new Mesh(site.lime.build(), material))
    const ray = new Raycaster()
    const dt = 1 / 30
    for (const gate of garden.gates) {
      const middle = gate.point(gate.length / 2)
      for (const direction of [-1, 1]) {
        const rig = chase(game, direction === 1 ? 16 / 9 : 390 / 844)
        const previous = new Vector3()
        // Crawl through the centre of the opening at 1.8 m/s. The sliding
        // leaf starts to close before a full-length chase boom gets through.
        for (let i = 0; i <= 310; i++) {
          const p = world(middle.x + direction * (i * 1.8 * dt - 5.7), middle.z)
          car.place({ ...p, yaw: heading(direction * cos, direction * sin) })
          car.speed = 1.8
          garden.step(dt, undefined, car)
          for (const [j, g] of garden.gates.entries()) doors[j].position.set(g.dx * g.offset, 0, g.dz * g.offset)
          site.root.updateMatrixWorld()
          rig.update(dt, dt, false)
          assert.ok(!rig.walker.root.visible && !rig.walker.tracks.visible)
          const eye = rig.camera.position
          if (i) assert.ok(previous.distanceTo(eye) < 0.2, 'camera jumped as the gate closed')
          previous.copy(eye)
          rig.camera.updateMatrixWorld()
          rig.root.updateMatrixWorld()
          for (const x of [-0.95, 0.95]) {
            const corner = new Vector3(x, 0.1, 2.15).applyMatrix4(rig.car.root.matrixWorld).project(rig.camera)
            assert.ok(Math.abs(corner.x) < 1 && Math.abs(corner.y) < 1, 'rear corner out of frame')
          }
          // Keep the roof and both wing mirrors visible under each lintel.
          for (const [x, y, z] of [
            [0, 0.75, 0],
            [0, 1.45, 0],
            [-1.025, 0.91, -0.44],
            [1.025, 0.91, -0.44],
          ]) {
            const target = new Vector3(x, y, z).applyMatrix4(rig.car.root.matrixWorld)
            ray.far = eye.distanceTo(target)
            ray.set(eye, target.sub(eye).normalize())
            assert.equal(ray.intersectObject(site.root).length, 0, 'portal cuts across the car')
          }
        }
      }
    }
  })
}

test('the walking camera clears both lintels from the street, the drive and the parked car', () => {
  const game = new Session(streets)
  game.roam()
  game.navigate()
  game.options.followOnFoot = true
  const { garden, car, walker } = game
  const solids: Solid[] = []
  const site = new Site(streets, solids, 'portals', east, south, 54, angle)
  frontage(site, garden)
  game.physics.add(solids)
  const material = new MeshBasicMaterial({ side: DoubleSide })
  site.root.add(new Mesh(site.lime.build(), material), new Mesh(site.main.build(), material))
  site.root.updateMatrixWorld()
  const ray = new Raycaster()
  const parkedCar = createCar().root
  for (const gate of garden.gates) {
    const middle = gate.point(gate.length / 2)
    const centre = world(middle.x, middle.z)
    for (const direction of [-1, 1]) {
      for (const approach of ['oblique', 'parked', 'turn']) {
        const parked = approach !== 'oblique'
        const rig = chase(game, 16 / 9)
        const goal = world(middle.x + direction * 5, middle.z + (parked ? 0 : 1.1))
        const yaw = heading(goal.x - centre.x, goal.z - centre.z)
        if (parked) {
          rig.car.root.add(parkedCar)
          game.walking = false
          car.place({ ...centre, yaw })
          garden.step(1, undefined, car)
          game.exitOrEnter()
          assert.ok(game.walking && game.carInReach)
          // Look back past the inner post as the camera rises over the car.
          if (approach === 'turn') walker.yaw += Math.PI + 0.43
        } else {
          car.place({ ...world(7, -12), yaw })
          game.walking = true
          Object.assign(walker, { x: 2 * centre.x - goal.x, z: 2 * centre.z - goal.z, yaw, pitch: -0.45, speed: 0 })
        }
        const input = { ...neutral(), gas: 1 }
        for (let i = 0; i < (parked ? 80 : 140); i++) {
          for (let k = 0; k < 4; k++) game.step(fixedDt, input)
          rig.update(1 / 30, 1 / 30, false)
          const eye = rig.camera.position
          // Near a post the boom can retract to first person for a few frames.
          if (approach !== 'turn') assert.ok(rig.walker.root.visible)
          rig.root.updateMatrixWorld()
          for (const height of [1.15, 1.75]) {
            const target = rig.walker.root.position.clone()
            target.y += height
            ray.far = eye.distanceTo(target)
            ray.set(eye, target.sub(eye).normalize())
            assert.equal(ray.intersectObject(site.root).length, 0, 'portal cuts across the walker')
            if (parked) assert.equal(ray.intersectObject(parkedCar).length, 0, 'camera dips behind parked car')
          }
        }
      }
    }
  }
})
