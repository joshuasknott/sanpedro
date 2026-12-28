import assert from 'node:assert/strict'
import test from 'node:test'
import { MeshLambertMaterial } from 'three'
import { generate, loadMap } from '../scripts/map/placements.ts'
import { layout, type Solid } from '../src/estates/layout.ts'
import { pools } from '../src/estates/pools.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { Session } from '../src/game/session.ts'
import { clamp, distance, heading, turn } from '../src/math.ts'
import { createRecent } from '../src/recent/index.ts'
import { ink } from '../src/roads/atlas.ts'
import { parking } from '../src/traffic/parking.ts'

const map = loadMap()
const { streets } = map
const { roads, trees, urban } = generate(map)
const game = new Session(streets)
const { car, physics, walker } = game
const solids: Solid[] = []
layout(solids)
pools(streets, solids)
const m = new MeshLambertMaterial()
const recent = createRecent({ streets }, { stone: m, flat: m, facades: m })
const rows = [solids, recent.solids, roads.solids, urban.solids, trees.solids, parking(streets).solids]
const nearby = rows.flatMap((ss) => ss.filter(({ x, z }) => x > -1660 && x < -1550 && z > 996 && z < 1110))
physics.add(nearby)
game.roam()
game.navigate()

const junction = { x: -1603.53, z: 1037.2 }
const hit = { kind: 0 }
function surface(x: number, z: number) {
  streets.index!.sample(x, z, hit)
  return hit.kind
}

function rightLane(name: string) {
  const snap = streets.nearest(car.x, car.z)!
  assert.equal(snap.segment.road.name, name)
  assert.ok(snap.offset * Math.cos(snap.yaw - car.yaw) > 0.5, 'expected the right-hand lane')
}

function drive(from: string, to: string, route: number[][]) {
  const [[x, z], [u, v]] = route
  game.resetCar({ x, z, yaw: heading(u - x, v - z) })
  rightLane(from)
  let maxEdge = -Infinity
  for (const [a, b] of route.slice(1)) {
    // Aim about one car length ahead and hold each input for 50 ms.
    for (let i = 0; distance(car, { x: a, z: b }) > 4.7; i++) {
      assert.ok(i < 160, `missed turn towards ${a}, ${b}`)
      const steer = clamp(3 * turn(heading(a - car.x, b - car.z) - car.yaw), -1, 1)
      const input = { ...neutral(), gas: car.speed < 5.5 ? 1 : 0, steer }
      for (let j = 0; j < 6; j++) {
        const { x, z } = car
        game.step(fixedDt, input)
        assert.ok(!car.offroad, `lost grip on asphalt at ${x}, ${z}`)
        assert.ok(
          Math.hypot(car.x - x - car.vx * fixedDt, car.z - z - car.vz * fixedDt) < 1e-5,
          `contact at ${x}, ${z}`,
        )
        if (distance(car, junction) < 17) assert.ok(car.speed > 4.5, 'slowed below cornering speed')
        maxEdge = Math.max(maxEdge, car.edge)
        const s = Math.sin(car.yaw),
          c = Math.cos(car.yaw)
        // Three overlapping discs cover the full 4.4 m by 2.06 m envelope, including mirrors.
        for (const along of [-1.31, 0, 1.3]) {
          const cx = car.x - s * along,
            cz = car.z - c * along
          assert.ok(!physics.test(cx, cz, 1.37), `body clearance at ${cx}, ${cz}`)
          if (along === 0) continue
          for (const across of [-0.76, 0.76]) {
            assert.equal(surface(cx + c * across, cz - s * across), 1, `tyre left asphalt at ${x}, ${z}`)
          }
        }
      }
    }
  }
  rightLane(to)
  return maxEdge
}

const southwest = [-1622.5, 1053.6],
  northeast = [-1585, 1020.4]
const northbound = [-1600.7, 1062.1],
  southbound = [-1604.1, 1062.3]

test('Calle 4 right onto Calle 8 keeps road grip across the rounded apron', () => {
  const edge = drive('Calle 4', 'Calle 8', [
    southwest,
    [-1614.2, 1047.4],
    [-1611.2, 1046.2],
    [-1608, 1046.7],
    [-1605.6, 1048.8],
    [-1604.6, 1051.9],
    [-1604.4, 1057],
    southbound,
  ])
  assert.ok(edge > 0.55, 'route must use the new asphalt beyond both straight road widths')
})

test('Calle 4 left onto Calle 8 clears the opposite corner', () => {
  drive('Calle 4', 'Calle 8', [northeast, [-1601, 1033], [-1604, 1037], [-1605, 1042], southbound])
})

test('Calle 8 left onto Calle 4 clears the far kerb', () => {
  drive('Calle 8', 'Calle 4', [
    northbound,
    [-1601.5, 1045.3],
    [-1602.5, 1042.2],
    [-1605, 1040.2],
    [-1608, 1039.7],
    [-1612, 1041.5],
    [-1624.5, 1050.9],
  ])
})

test('Calle 8 right onto Calle 4 clears the give-way sign', () => {
  drive('Calle 8', 'Calle 4', [northbound, [-1601.6, 1042], [-1601, 1038.2], [-1598.7, 1035.4], [-1582.9, 1023]])
})

test('walk the connected pavement between the three posts and the transformer, past the lamp and back', () => {
  const sign = roads.posts.find((p) => p.slot === ink.bend && distance(p, junction) < 20)
  assert.ok(sign)
  assert.equal(roads.solids.filter((p) => distance(p, sign) < 1.5).length, 3)
  const path = [
    [-1621, 1056],
    [-1613.5, 1050.5],
    [-1610.6, 1051.45],
    [-1607.85, 1052.5],
    [-1607.2, 1057],
    [-1607.05, 1062],
    [-1607.41, 1064.8],
    [-1606.75, 1068],
    [-1606.6, 1071],
  ]

  const [[x, z], [u, v]] = path
  game.walking = true
  const w = walker
  Object.assign(w, { x, z, yaw: heading(u - x, v - z), speed: 0 })
  for (const [a, b] of [...path.slice(1), ...path.slice(0, -1).reverse()]) {
    for (let i = 0; distance(w, { x: a, z: b }) > 0.15; i++) {
      assert.ok(i < 120, `walk blocked towards ${a}, ${b}`)
      const delta = turn(heading(a - w.x, b - w.z) - w.yaw)
      const input = { ...neutral(), steer: clamp(8 * delta, -1, 1), gas: Math.abs(delta) < 0.22 ? 1 : 0 }
      for (let j = 0; j < 6; j++) {
        game.step(fixedDt, input)
        assert.equal(surface(w.x, w.z), 5, `left pavement at ${w.x}, ${w.z}`)
        // Require clearance beyond the walker's 31 cm collision radius so sliding along a wall fails.
        assert.ok(!physics.test(w.x, w.z, 0.35), `obstructed pavement at ${w.x}, ${w.z}`)
      }
    }
  }
})
