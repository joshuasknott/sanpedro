import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { frontage } from '../src/azahar/frontage.ts'
import { angle, cos, east, sin, south, world } from '../src/azahar/site.ts'
import { Session } from '../src/game/session.ts'
import { Site, type Solid } from '../src/heritage/site.ts'
import { heading } from '../src/math.ts'
import { Rig } from '../src/view/rig.ts'
import { createWalker } from '../src/walker/index.ts'
import { loadStreets } from './fixture.ts'

// Run the chase rig without the canvas cockpit or shadow, as in framing.test.
function chase(session: Session, aspect: number): Rig {
  return Object.assign(Object.create(Rig.prototype), {
    session,
    root: new Group(),
    car: { root: new Group(), update() {}, setPaint() {} },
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
            const corner = new Vector3(x, 0.1, 2.15).applyMatrix4(rig.root.matrixWorld).project(rig.camera)
            assert.ok(Math.abs(corner.x) < 1 && Math.abs(corner.y) < 1, 'rear corner out of frame')
          }
          for (const y of [0.75, 1.45]) {
            const target = rig.root.position.clone()
            target.y += y
            ray.far = eye.distanceTo(target)
            ray.set(eye, target.sub(eye).normalize())
            assert.equal(ray.intersectObject(site.root).length, 0, 'portal cuts across the car')
          }
        }
      }
    }
  })
}
