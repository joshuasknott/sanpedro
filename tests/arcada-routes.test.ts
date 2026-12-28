import assert from 'node:assert/strict'
import test from 'node:test'
import { MeshLambertMaterial, Texture } from 'three'
import { loadMap } from '../scripts/map/placements.ts'
import { followTrail } from '../scripts/qa/baja-walk.ts'
import { gardenDoor } from '../src/arcada/balcony.ts'
import { createArcada, isArcada } from '../src/arcada/index.ts'
import { inArcadaPath } from '../src/arcada/paths.ts'
import { landingHeight } from '../src/arcada/steps.ts'
import { createAzahar } from '../src/azahar/index.ts'
import { createEnclosures } from '../src/azotea/enclosures.ts'
import { layout, type Solid } from '../src/estates/layout.ts'
import { pools } from '../src/estates/pools.ts'
import { fixedDt, neutral } from '../src/game/physics.ts'
import { Session } from '../src/game/session.ts'
import { canWalkTo } from '../src/game/walk-route.ts'
import { chapel } from '../src/heritage/chapel.ts'
import { Site } from '../src/heritage/site.ts'
import { clamp, distance, heading, mix, turn, type Point } from '../src/math.ts'
import { layout as roads } from '../src/roads/layout.ts'
import { startFromSearch } from '../src/start.ts'
import { parking } from '../src/traffic/parking.ts'
import { plantings } from '../src/trees/planting.ts'
import { urbanLayout } from '../src/urban/layout.ts'
import { at, walls } from '../src/villas/plan.ts'
import type { Assets } from '../src/world/assets.ts'

const { streets, projection } = loadMap()
const texture = new Texture()
const assets = { streets, textures: { setts: texture, tile: texture, plaster: texture, azahar: texture } } as Assets
const material = new MeshLambertMaterial()
const { solids } = createArcada({ streets }, { facades: material, stone: material, flat: material })
const gate = { x: -1426.42, z: 782.65 }
const estates: Solid[] = []
layout(estates)
pools(streets, estates)

// Keep the fixed street furniture and parked vehicles along both approaches.
chapel(new Site(streets, estates, 'Capilla', -1432.609, 868.816, 36, (-50 * Math.PI) / 180))
const neighbourhood = [
  parking(streets),
  roads(streets, projection.pavedLane),
  urbanLayout(streets),
  plantings(streets),
  createEnclosures(assets),
].flatMap((system) => system.solids.filter(({ x, z }) => x > -1700 && x < -1250 && z > 620 && z < 1080))

// Only fixed solids are shared. Each Session registers its own moving gates.
let azahar: Solid[] | undefined
function visit() {
  const game = new Session(streets)
  game.physics.add(neighbourhood)
  game.physics.add(estates)
  game.physics.add(solids)
  azahar ??= createAzahar(assets, game.garden, { value: 0 }).solids
  game.physics.add(azahar)
  game.title()
  assert.ok(startFromSearch(game, '?start=calle16'))
  return game
}

test('walk from Calle 16 through the Calle 17 gate to the far garden landing and back to the car', () => {
  const game = visit()
  const landing = { x: -1525.18, z: 870.72 }
  assert.ok(canWalkTo(game.physics, landing))
  for (const pin of [landing, game.parkedPin]) {
    game.navigate(undefined, pin)
    assert.ok(game.trail?.some((p) => distance(p, gate) < 1))
    assert.ok(followTrail(game).metres < 400)
    if (pin === landing) assert.ok(distance(game.walker, pin) <= 3)
  }
  assert.ok(game.carInReach)
})

test('stay on the recessed lane instead of detouring through the roadside hedge', () => {
  const game = visit()
  Object.assign(game.walker, { x: -1429.97, z: 756 })
  const goal = { x: -1430.81, z: 798 }
  game.navigate(undefined, goal)
  assert.ok(game.trail?.every((p) => inArcadaPath(p.x, p.z)))
  assert.ok(followTrail(game).metres <= 43)
  assert.ok(distance(game.walker, goal) <= 3)
})

test('a blocked Calle 17 opening never becomes a shortcut through a solid', () => {
  const game = visit()
  game.physics.add([{ ...gate, r: 1.5 }])
  game.navigate(undefined, { x: -1535, z: 863.7 })
  if (!game.trail) return assert.ok(game.returnToCar)
  for (let i = 1; i < game.trail.length; i++) {
    const a = game.trail[i - 1],
      b = game.trail[i]
    const n = Math.ceil(distance(a, b) * 10)
    for (let j = 0; j <= n; j++) {
      const x = mix(a.x, b.x, j / n),
        z = mix(a.z, b.z, j / n)
      assert.ok(!game.physics.test(x, z, 0.31, false))
    }
  }
})

test('the Calle 17 footway connects to all eight garden landings', () => {
  const game = visit()
  Object.assign(game.walker, { x: -1424, z: 782 })
  // One metre in front of each door, east to west.
  for (const [x, z] of [
    [-1457.46, 807.51],
    [-1464.22, 820.8],
    [-1471.02, 834.14],
    [-1476.32, 847.17],
    [-1488.75, 855],
    [-1502.34, 860.33],
    [-1515.96, 865.75],
    [-1525.18, 870.72],
  ]) {
    const pin = { x, z }
    assert.ok(inArcadaPath(x, z) && canWalkTo(game.physics, pin))
    game.navigate(undefined, pin)
    assert.ok(game.trail && distance(game.trail.at(-1)!, pin) <= 3, JSON.stringify(pin))
  }
})

// Continue on foot after the map pin clears at three metres.
// Hold each steering and movement input for 50 ms, including on the steps.
function approach(game: Session, goal: Point) {
  const w = game.walker
  for (let i = 0; i < 300; i++) {
    if (distance(w, goal) <= 0.1) return
    const delta = turn(heading(goal.x - w.x, goal.z - w.z) - w.yaw)
    const input = { ...neutral(), steer: clamp(6 * delta, -1, 1), gas: Math.abs(delta) < 0.15 ? 1 : 0 }
    for (let j = 0; j < 6; j++) game.step(fixedDt, input)
  }
  assert.fail(`Blocked approaching ${goal.x}, ${goal.z} at ${w.x}, ${w.z}`)
}

test('walk from Calle 16 onto every Adelfas doorstep and back to the car', () => {
  const game = visit()
  const w = game.walker
  const wings = streets.data.buildings.filter(isArcada)
  assert.equal(wings.length, 2)
  for (const wing of wings) {
    const garden = wing[2] === -1525.13
    let count = 0
    for (const s of walls(wing.slice(2), 7)) {
      const n = Math.round(s.w / 4)
      const parkingDoor = s.id >= 126 && s.ux < -0.45 && s.uz > 0 && s.w > 6
      const u = garden ? gardenDoor(s) : parkingDoor ? (s.w * (Math.floor(n / 2) + 0.5)) / n : undefined
      if (u === undefined) continue
      count++
      game.title()
      assert.ok(startFromSearch(game, '?start=calle16'))
      const point = (out: number, offset = 0) => {
        const [x, , z] = at(s, u + offset, 0, out)
        return { x, z }
      }
      const pin = point(1)
      const label = `${garden ? 'garden' : 'parking'} door ${s.id}`
      assert.ok(canWalkTo(game.physics, pin) && inArcadaPath(pin.x, pin.z), label)
      game.navigate(undefined, pin)
      assert.ok(game.trail, label)
      followTrail(game)
      approach(game, point(0.46))
      const threshold = point(0.35)
      const top = landingHeight(streets, threshold.x, threshold.z)
      assert.ok(top !== undefined, label)
      assert.equal(landingHeight(streets, w.x, w.z), top, label)
      assert.ok(distance(w, point(0.107, 0.219)) < 0.55, label + ' pull')
      game.navigate(undefined, game.parkedPin)
      assert.ok(game.trail, label)
      followTrail(game)
      assert.ok(game.carInReach, label)
    }
    assert.equal(count, 8)
  }
})

test('walking past the Calle 17 gate replans to the same garden pin', () => {
  const game = visit()
  game.navigate(undefined, { x: -1424, z: 795 })
  followTrail(game)
  const pin = { x: -1525.18, z: 870.72 }
  game.navigate(undefined, pin)
  assert.ok(game.trail?.some((p) => distance(p, gate) < 1))
  approach(game, { x: -1424, z: 773 })
  assert.equal(game.destination, pin)
  assert.ok(game.trail && game.trail[0].z < gate.z && game.trail.some((p) => distance(p, gate) < 1))
  followTrail(game)
  assert.ok(distance(game.walker, pin) <= 3)
})

test('held forward input clears the Calle 17 opening on foot and at a sprint', () => {
  const game = visit()
  const w = game.walker
  for (const boost of [false, true]) {
    const input = { ...neutral(), gas: 1, boost }
    for (const direction of [-1, 1]) {
      const start = direction < 0 ? -1424 : -1433
      Object.assign(w, { x: start, z: gate.z, yaw: (-direction * Math.PI) / 2, speed: 0 })
      for (let i = 0; i < (boost ? 1.75 : 4) / fixedDt; i++) {
        const x = w.x
        game.step(fixedDt, input)
        assert.ok(Math.abs(w.x - x - direction * w.speed * fixedDt) < 1e-6 && Math.abs(w.z - gate.z) < 1e-6)
      }
      assert.ok((w.x - start) * direction > 9)
    }
  }
})
