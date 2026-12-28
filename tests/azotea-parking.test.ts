import assert from 'node:assert/strict'
import test from 'node:test'
import { createEnclosures, enclosureAccess } from '../src/azotea/enclosures.ts'
import { azoteaCars } from '../src/azotea/parking.ts'
import { inAzoteaPaving } from '../src/azotea/paving.ts'
import { Collision } from '../src/game/collision.ts'
import { distance, edges, mix } from '../src/math.ts'
import { parking } from '../src/traffic/parking.ts'
import { models } from '../src/traffic/vehicles.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const { cars, solids } = parking(streets)
const gates = createEnclosures({ streets } as Assets).solids

test('the three terrace cars use the shared fleet and sit entirely on their private drives', () => {
  assert.equal(azoteaCars.length, 3)
  for (const car of azoteaCars) {
    const { x, z, dx, dz } = car.pose
    const { l, w, axle } = models[car.kind]
    assert.ok(cars.at(x, z).includes(car))
    const body = solids.filter((p) => distance(p, car.pose) < l)
    assert.equal(body.length, 3)
    for (const p of body) assert.ok(gates.every((g) => distance(g, p) > g.r + p.r + 3))
    for (const i of [-1, 1])
      for (const j of [-1, 1])
        for (const [along, across] of [
          [axle, w - 0.12],
          [l, w],
        ]) {
          const a = x + i * along * dx - j * across * dz
          const b = z + i * along * dz + j * across * dx
          assert.ok(inAzoteaPaving(a, b) && !streets.inBuilding(a, b))
          assert.ok(streets.nearest(a, b)!.edge > 6)
        }
  }
})

test('walkers have a paved path past each car from inside the closed gate to the porch', () => {
  const collision = new Collision(streets)
  collision.add(gates)
  collision.add(solids)
  for (const [number, ...path] of [
    [3, -1382.28, 871.64, -1378.58, 876.02, -1375, 878.09, -1374.19, 879.52],
    [7, -1357.99, 840.03, -1353.6, 845.31, -1350.86, 849.62, -1350.02, 851.04],
    [8, -1354.27, 830.47, -1349.28, 836.14, -1345.88, 840.86, -1345.05, 842.28],
  ]) {
    const g = enclosureAccess[number - 1]
    path.unshift(mix(g.x, g.door.x, 0.06), mix(g.z, g.door.z, 0.06))
    edges(
      path,
      (x, z, xx, zz) => {
        const n = Math.ceil(Math.hypot(x - xx, z - zz) * 10)
        for (let i = 0; i <= n; i++) {
          const a = mix(x, xx, i / n),
            b = mix(z, zz, i / n)
          assert.ok(inAzoteaPaving(a, b) && !collision.test(a, b, 0.31))
        }
      },
      false,
    )
  }
})
