import assert from 'node:assert/strict'
import test from 'node:test'
import { loadMap } from '../scripts/map/placements.ts'
import { contact } from '../src/car/suspension.ts'
import { alamedaRings, alamedaSolids } from '../src/estates/alameda.ts'
import { layout, type Solid } from '../src/estates/layout.ts'
import { pools } from '../src/estates/pools.ts'
import { fixedDt, neutral, type Input } from '../src/game/physics.ts'
import { Session } from '../src/game/session.ts'
import { clamp, distance, heading, inside, turn } from '../src/math.ts'
import { layout as roadLayout } from '../src/roads/layout.ts'
import { parking } from '../src/traffic/parking.ts'
import { plantings } from '../src/trees/planting.ts'
import { urbanLayout } from '../src/urban/layout.ts'

test('drive from Calle 13 over the curved kerb and park in each arm of the Alameda court', (t) => {
  const { streets, projection } = loadMap()
  const game = new Session(streets)
  const { car, physics } = game
  const solids: Solid[] = []
  const gate = layout(solids).find((p) => p.gate?.x === -1042.42 && p.gate.z === 1497.05)?.gate
  assert.ok(gate?.open)
  pools(streets, solids)
  const nearby = [
    solids,
    alamedaSolids,
    plantings(streets).solids,
    roadLayout(streets, projection.pavedLane).solids,
    urbanLayout(streets).solids,
    parking(streets).solids,
  ].flatMap((row) => row.filter(({ x, z }) => x > -1065 && x < -995 && z > 1486 && z < 1540))
  physics.add(nearby)
  game.roam()
  game.navigate()

  // Aim a little to the right of centre as the car swings around the turning head.
  const approach = [
    [-1049, 1496],
    [-1042.64, 1497.39],
    [-1038.9, 1499.2],
    [-1033.3, 1501.8],
    [-1029.5, 1504.6],
    [-1026.9, 1508.1],
    [-1025.27, 1512.3],
  ]
  const west = [
    [-1025.18, 1516.4],
    [-1026, 1520.2],
    [-1028.7, 1524.1],
    [-1033.75, 1527.8],
  ]
  const east = [
    [-1024.65, 1517.28],
    [-1021, 1521.12],
    [-1016.5, 1522.98],
    [-1012.6, 1524.12],
    [-1009.5, 1526.2],
    [-1007.1, 1529.9],
    [-1003.44, 1534.1],
  ]
  const inward = (x: number, z: number) => (x - gate.x) * gate.uz - (z - gate.z) * gate.ux
  const paved = (x: number, z: number) => alamedaRings.some((ring) => inside(x, z, ring))
  const hit = { kind: 0 }
  const wheels = ['fl', 'fr', 'bl', 'br'] as const

  for (const arm of [west, east]) {
    // Each run starts in the traffic lane. From here on only the controls move the car.
    game.resetCar({ x: -1059, z: 1500, yaw: heading(1, -0.44) })
    const road = streets.nearest(car.x, car.z)!
    assert.equal(road.segment.road.name, 'Calle 13')
    assert.ok(road.edge < -1.4)
    const start = car.distance
    const tracks: number[][] = [[], [], [], []]
    let previous = contact(streets, car)
    let clearance = Infinity,
      rise = 0

    function step(input: Input) {
      const { x, z } = car
      game.step(fixedDt, input)
      // Detect slow collision corrections even when they don't register an impact.
      assert.ok(Math.hypot(car.x - x - car.vx * fixedDt, car.z - z - car.vz * fixedDt) < 1e-5)
      assert.equal(car.impact, 0)
      assert.ok(physics.clear(car))
      if (inward(x, z) > 0.01) assert.ok(!car.offroad && paved(x, z))
      const s = Math.sin(car.yaw),
        c = Math.cos(car.yaw)
      // Include the mirrors and overhangs beyond the three physics discs.
      for (const p of nearby) {
        const dx = p.x - car.x,
          dz = p.z - car.z
        if (Math.abs(dx) > 3 + p.r || Math.abs(dz) > 3 + p.r) continue
        const side = Math.max(0, Math.abs(dx * c - dz * s) - 1.03)
        const end = Math.max(0, Math.abs(dx * s + dz * c) - 2.2)
        clearance = Math.min(clearance, Math.hypot(side, end) - p.r)
      }
      for (const end of [-2.2, 2.2])
        for (const side of [-1.03, 1.03]) {
          const a = car.x - s * end + c * side,
            b = car.z - c * end - s * side
          if (inward(a, b) > 0.01) assert.ok(paved(a, b) && !streets.inBuilding(a, b))
        }

      const ground = contact(streets, car)
      for (let i = 0; i < wheels.length; i++) {
        const key = wheels[i]
        const end = i < 2 ? 1.3 : -1.31,
          side = i % 2 ? 0.76 : -0.76
        const a = car.x - s * end + c * side,
          b = car.z - c * end - s * side
        streets.index!.sample(a, b, hit)
        if (hit.kind === 2) {
          const across = (a - gate.x) * gate.ux + (b - gate.z) * gate.uz
          assert.ok(Math.abs(across) < gate.half - gate.post / 2, 'tyre missed the dropped kerb')
        }
        if (tracks[i].at(-1) !== hit.kind) tracks[i].push(hit.kind)
        if (inward(a, b) > 0.01) assert.ok(paved(a, b))
        rise = Math.max(rise, Math.abs(ground[key] - previous[key]))
      }
      previous = ground
    }

    const target = arm.at(-1)!
    for (const point of [...approach, ...arm]) {
      const [x, z] = point
      for (let i = 0; distance(car, { x, z }) > (point === target ? 0.36 : 1.8); i++) {
        assert.ok(i < 160, `could not reach ${x}, ${z}`)
        const steer = clamp(1.6 * turn(heading(x - car.x, z - car.z) - car.yaw), -1, 1)
        const input = { ...neutral(), steer, gas: car.speed < 1.9 ? 1 : 0 }
        for (let frame = 0; frame < 12; frame++) step(input)
      }
    }
    const brake = { ...neutral(), brake: 1 }
    for (let i = 0; i < 40 && car.speed > 0.05; i++) step(brake)
    assert.ok(Math.abs(car.speed) <= 0.05)
    assert.ok(distance(car, { x: target[0], z: target[1] }) < 0.4)
    const metres = car.distance - start
    assert.ok(Math.abs(metres - (arm === west ? 61 : 75)) < 1)
    // Every tyre must cross asphalt, cap and pavement before reaching private ground.
    for (const track of tracks) assert.deepEqual(track, [1, 2, 5, 0])
    assert.ok(rise > 0.01 && rise < 0.025, `wheel step of ${rise} m`)
    assert.ok(clearance > 0.1, `only ${clearance} m clear of a static obstacle`)
    t.diagnostic(
      `${metres.toFixed(2)} m, ${clearance.toFixed(2)} m body clearance, ${(rise * 1000).toFixed(1)} mm max wheel step`,
    )
  }
})
