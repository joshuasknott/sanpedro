import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster } from 'three'
import { generate, loadMap } from '../scripts/map/placements.ts'
import { followTrail } from '../scripts/qa/baja-walk.ts'
import { layout, type Solid } from '../src/estates/layout.ts'
import { pools } from '../src/estates/pools.ts'
import { fixedDt, neutral, type Input } from '../src/game/physics.ts'
import { Session } from '../src/game/session.ts'
import { clamp, distance, heading, inside, turn } from '../src/math.ts'
import { aparcamiento, carPark } from '../src/recent/aparcamiento.ts'
import { parking } from '../src/traffic/parking.ts'
import { Batch } from '../src/world/batch.ts'

test('turn off Calle 9, park under the short shelter, walk to the pavement and drive back out', () => {
  const map = loadMap()
  const { streets } = map
  const { roads, trees, urban } = generate(map)
  const game = new Session(streets)
  const { car, physics, walker } = game
  const shell = new Batch()
  const solids: Solid[] = []
  layout(solids)
  pools(streets, solids)
  aparcamiento({ shell, fine: new Batch(), glass: new Batch() }, streets, solids)
  const nearby = [solids, roads.solids, urban.solids, trees.solids, parking(streets).solids].flatMap((row) =>
    row.filter(({ x, z }) => x > -1480 && x < -1400 && z > 1660 && z < 1740),
  )
  physics.add(nearby)
  game.roam()
  game.navigate()
  game.resetCar({ x: -1411, z: 1668, yaw: Math.PI })
  assert.equal(streets.nearest(car.x, car.z)?.segment.road.name, 'Calle 9')

  // Bound the full 4.4 m car, including the outer tips of both mirrors.
  const halfLength = 2.2,
    halfWidth = 1.03
  const wheels = [
    [1.3, -0.76],
    [1.3, 0.76],
    [-1.31, -0.76],
    [-1.31, 0.76],
  ]
  const heights: number[] = []
  function step(input: Input) {
    const { x, z } = car
    game.step(fixedDt, input)
    // At parking speed the collision solver can push the body without triggering an impact.
    assert.ok(
      Math.hypot(car.x - x - car.vx * fixedDt, car.z - z - car.vz * fixedDt) < 1e-5,
      `contact at ${x}, ${z}`,
    )
    assert.ok(physics.clear(car))
    assert.ok(!car.offroad, `lost driveway handling at ${x}, ${z}`)
    const s = Math.sin(car.yaw),
      c = Math.cos(car.yaw)
    // Transform each obstacle into the car frame to catch overhangs beyond the physics discs.
    for (const p of nearby) {
      const dx = p.x - car.x,
        dz = p.z - car.z
      if (Math.abs(dx) > 2.5 + p.r || Math.abs(dz) > 2.5 + p.r) continue
      const side = Math.max(0, Math.abs(dx * c - dz * s) - halfWidth)
      const end = Math.max(0, Math.abs(dx * s + dz * c) - halfLength)
      assert.ok(Math.hypot(side, end) > p.r, `body clips obstacle at ${p.x}, ${p.z}`)
    }
    for (const [i, [along, across]] of wheels.entries()) {
      const h = streets.surface(car.x - s * along + c * across, car.z - c * along - s * across)
      if (i in heights) assert.ok(Math.abs(h - heights[i]) < 0.03, 'wheel hit a high kerb')
      heights[i] = h
    }
  }

  function drive(points: number[][], reverse = false) {
    for (const point of points) {
      const [x, z] = point
      const tolerance = point === points.at(-1) && !reverse ? 0.36 : 1.8
      for (let i = 0; distance(car, { x, z }) > tolerance; i++) {
        assert.ok(i < 160, `could not reach ${x}, ${z}`)
        const delta = turn(heading(x - car.x, z - car.z) - car.yaw + (reverse ? Math.PI : 0))
        const steer = clamp(delta * (reverse ? -1.6 : 1.6), -1, 1)
        const throttle = Math.abs(car.speed) < 1.9 ? 1 : 0
        const input = { ...neutral(), steer, gas: reverse ? 0 : throttle, brake: reverse ? throttle : 0 }
        for (let j = 0; j < 12; j++) step(input)
      }
    }
    const stop = { ...neutral(), gas: reverse ? 1 : 0, brake: reverse ? 0 : 1 }
    for (let i = 0; i < 40 && Math.abs(car.speed) > 0.05; i++) step(stop)
    assert.ok(Math.abs(car.speed) <= 0.05)
  }

  // Turn south of the sign, then follow the bend into the second fabric bay.
  const aisle = [
    [-1419.5, 1681.5],
    [-1424, 1684],
    [-1430, 1690],
    [-1436, 1700],
    [-1443, 1706],
  ]
  drive([[-1412.4, 1677], ...aisle, [-1456, 1716.4], [-1465, 1723.25]])
  assert.ok(Math.abs(turn(car.yaw - heading(-0.795, 0.606))) < 0.15)
  const shelter = new Mesh(shell.build(), new MeshBasicMaterial({ side: DoubleSide }))
  const ray = new Raycaster()
  ray.ray.direction.set(0, 1, 0)
  for (const along of [-halfLength, halfLength])
    for (const across of [-halfWidth, halfWidth]) {
      const x = car.x - Math.sin(car.yaw) * along + Math.cos(car.yaw) * across
      const z = car.z - Math.cos(car.yaw) * along - Math.sin(car.yaw) * across
      assert.ok(inside(x, z, carPark))
      ray.ray.origin.set(x, streets.surface(x, z) + 0.1, z)
      const roof = ray.intersectObject(shelter)[0]
      assert.ok(roof && roof.distance > 2.2 && roof.distance < 3.4, 'entire car must fit under cover')
    }

  game.exitOrEnter()
  assert.ok(game.walking && game.carInReach && !physics.test(walker.x, walker.z, 0.35))
  const pavement = { x: -1415.65, z: 1680.35, walkRadius: 0.6 }
  for (const goal of [pavement, game.parkedPin]) {
    game.navigate(undefined, goal)
    assert.ok(followTrail(game).metres < 95)
    if (goal === pavement) {
      assert.ok(distance(walker, pavement) <= pavement.walkRadius)
      const hit = { kind: 0 }
      streets.index!.sample(walker.x, walker.z, hit)
      assert.equal(hit.kind, 5, 'reach the pavement beyond the gravel')
    }
  }
  assert.ok(game.carInReach)
  game.exitOrEnter()
  assert.ok(!game.walking)
  // Reverse into the turning area and leave nose first.
  drive(
    [
      [-1458.3, 1718.2],
      [-1454, 1719.4],
      [-1452, 1722],
    ],
    true,
  )
  drive([[-1455, 1717], [-1453, 1713], ...aisle.reverse(), [-1412.6, 1681.6]])
  const road = streets.nearest(car.x, car.z)!
  assert.equal(road.segment.road.name, 'Calle 9')
  assert.ok(road.edge < -1.5)
})
