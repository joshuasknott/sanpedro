import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { drive } from '../src/azahar/drive.ts'
import { contactHeight, gardenFloor, pavedDrive } from '../src/azahar/floor.ts'
import { frontage } from '../src/azahar/frontage.ts'
import { angle, east, level, local, south, world } from '../src/azahar/site.ts'
import { GardenVisit } from '../src/azahar/visit.ts'
import { createEffects } from '../src/effects/index.ts'
import { Collision } from '../src/game/collision.ts'
import { fixedDt, neutral, Vehicle } from '../src/game/physics.ts'
import { Site, type Solid } from '../src/heritage/site.ts'
import { heading } from '../src/math.ts'
import { Footfalls } from '../src/sound/foley.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets, straight } from './fixture.ts'

const streets = loadStreets()
const physics = new Collision(streets)
const visit = new GardenVisit(physics.walls)
const solids: Solid[] = []
const site = new Site(streets, solids, '135B', east, south, 54, angle)
frontage(site, visit)
physics.add(solids)
const stone = new Batch()
drive(site, level - site.root.position.y, stone, new Batch())
const mesh = new Mesh(stone.build(), new MeshBasicMaterial({ side: DoubleSide }))
const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
function visibleStone(x: number, z: number) {
  const p = local(x, z)
  ray.ray.origin.set(p.x, 5, p.z)
  const [hit] = ray.intersectObject(mesh)
  assert.ok(hit)
  return hit.point.y + site.root.position.y
}

test('footsteps follow both wall-side sett strips without extending driveway handling', () => {
  for (const v of [-55, -11, 0.7, 23.3, 31]) {
    const u = 3.33 + v * 0.01035
    const { x, z } = world(u + 0.46, v)
    assert.equal(pavedDrive(x, z), false)
    const y = visibleStone(x, z)
    assert.ok(y > streets.surface(x, z))
    assert.ok(Math.abs(contactHeight(streets, x, z) - y) < 0.002)
    const steps = new Footfalls()
    let foot
    for (let i = -3; i <= 0; i++) {
      foot = steps.update({
        ...world(u + 0.46 + i * 0.00207, v + i * 0.2),
        time: (i + 3) * 0.1,
        speed: 2,
        walking: true,
        relocation: 0,
        deck: undefined,
        streets,
      })
    }
    assert.ok(foot && typeof foot === 'object' && foot.surface === 'setts')
    for (const offset of [0.06, 0.506, 0.55]) {
      const p = world(u + offset, v)
      assert.equal(gardenFloor(p.x, p.z, streets), undefined)
    }
  }
})

test('inner corners of all four gateposts stop pedestrians and vehicle contact discs', () => {
  for (const gate of visit.gates) {
    const sign = gate === visit.east ? 1 : -1
    for (const end of [0, gate.length]) {
      for (const r of [0.31, 0.91]) {
        // Approach the inside edge at the rear face of the 95 cm pier.
        const q = gate.point(end, -sign * (1.109 + r - 0.05))
        const p = world(q.x, q.z)
        assert.ok(physics.test(p.x, p.z, r, false))
      }
    }
    const mid = gate.point(gate.length / 2, -sign * 1.11)
    const p = world(mid.x, mid.z)
    assert.ok(!physics.test(p.x, p.z, 0.91, false))
  }
})

test('both entrances keep rolling tyres free of dirt and braking tracks above the rendered setts', () => {
  for (const gate of visit.gates) {
    const sign = gate === visit.east ? 1 : -1
    function at(d: number) {
      const q = gate.point(gate.length / 2, d * sign)
      return world(q.x, q.z)
    }
    const yaw = heading(at(-1).x - at(0).x, at(-1).z - at(0).z)
    const car = new Vehicle(physics)
    for (const braking of [false, true]) {
      const speed = braking ? 6 : 4
      car.place({ ...at(braking ? 1.12 : 0.42), yaw })
      car.speed = speed
      car.vx = -Math.sin(yaw) * speed
      car.vz = -Math.cos(yaw) * speed
      for (let i = 0; i < 120; i++) visit.step(fixedDt, undefined, car)
      const fx = createEffects(streets)
      const [tracks, , grit] = fx.root.children as Mesh[]
      const input = { ...neutral(), gas: braking ? 0 : 1, brake: braking ? 1 : 0 }
      for (let i = 0; i < 60 && car.speed > 0.2; i++) {
        for (let j = 0; j < 2; j++) {
          visit.step(fixedDt, undefined, car)
          car.step(fixedDt, input, false)
          assert.ok(!car.impact && !car.offroad)
        }
        fx.update(car, 1 / 60, false, 0, false)
        assert.ok(!grit.visible)
      }
      assert.equal(tracks.visible, braking)
      if (!braking) continue
      const pos = tracks.geometry.getAttribute('position')
      const vertices = (tracks.geometry.drawRange.count / 6) * 4
      assert.ok(vertices > 0)
      for (let i = 0; i < vertices; i++) {
        const h = pos.getY(i) - visibleStone(pos.getX(i), pos.getZ(i))
        assert.ok(h > 0 && h < 0.02, 'track clearance ' + h)
      }
    }
  }
})

test('dry rolling on a normal street samples only the rear axle and still detects loose ground', () => {
  const { street, car } = straight()
  let samples = 0
  street.surface = () => {
    samples++
    return 0
  }
  const fx = createEffects(street)
  car.edge = -1
  car.speed = 9
  car.vz = -9
  fx.update(car, 1 / 60, false, 0, false)
  assert.equal(samples, 2)
  car.x = 8
  for (let i = 0; i < 20; i++) {
    car.z -= 9 / 60
    fx.update(car, 1 / 60, false, 0, false)
  }
  assert.ok(fx.root.children[2].visible)
})
