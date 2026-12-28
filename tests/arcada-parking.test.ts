import assert from 'node:assert/strict'
import test from 'node:test'
import { adelfasEntry } from '../src/arcada/entry.ts'
import { adelfasCars } from '../src/arcada/parking.ts'
import { inArcadaPath } from '../src/arcada/paths.ts'
import { Collision, type Disc } from '../src/game/collision.ts'
import { distance, edges } from '../src/math.ts'
import { parking } from '../src/traffic/parking.ts'
import { bounds, models } from '../src/traffic/vehicles.ts'
import { adelfasGardens, adelfasSolids } from '../src/trees/adelfas.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const { cars, solids } = parking(streets)
const fixed = adelfasSolids()
adelfasEntry({ shell: new Batch(), glass: new Batch(), fine: new Batch() }, streets, fixed)
for (const [, x, z] of adelfasGardens) fixed.push({ x, z, r: 0.6 })

test('Las Adelfas cars sit between the north court stripes with room for doors and palms', () => {
  const court = cars
    .at(-1470, 767)
    .filter(({ pose }) => pose.x > -1495 && pose.x < -1425 && pose.z > 744 && pose.z < 777)
  assert.deepEqual(court, adelfasCars)
  assert.equal(court.length, 6)
  const obstacles = new Collision(streets)
  obstacles.add(fixed)
  for (const car of court) {
    const { x, z, dx, dz } = car.pose
    const { w, l, axle } = models[car.kind]
    // Perpendicular distance from the nearest painted separator centre line.
    const [a, b, u, v, count] =
      x < -1480 ? [-1493.06, 771.33, 9.95, -5.59, 4] : [-1479.25, 764.48, 26.09, -9.71, 10]
    const pitch = Math.abs(u * dz - v * dx) / count
    const bay = Math.abs((x - a) * dz - (z - b) * dx) / pitch
    assert.ok(bay < count && Math.min(bay % 1, 1 - (bay % 1)) * pitch > w + 0.12)
    for (const i of [-1, 1])
      for (const j of [-1, 1])
        for (const [along, across] of [
          [axle, w - 0.12],
          [l, w],
        ]) {
          const px = x + i * along * dx - j * across * dz
          const pz = z + i * along * dz + j * across * dx
          assert.ok(inArcadaPath(px, pz) && !streets.inBuilding(px, pz))
          assert.ok(!obstacles.test(px, pz, 0.1))
        }
    const body: Disc[] = []
    bounds(body, 0, car)
    for (const disc of body) {
      assert.ok(solids.some((p) => distance(p, disc) < 0.001 && p.r === disc.r))
      assert.ok(!obstacles.test(disc.x, disc.z, disc.r + 0.31))
    }
    obstacles.add(body)
  }
})

test('the aisle connects to the private lane and leaves the Calle 17 garden walk open', () => {
  const collision = new Collision(streets)
  collision.add(fixed)
  collision.add(solids)
  function clear(path: number[], radius: number) {
    edges(
      path,
      (x, z, xx, zz) => {
        const n = Math.ceil(distance({ x, z }, { x: xx, z: zz }) * 5)
        for (let i = 0; i <= n; i++) {
          const a = x + ((xx - x) * i) / n
          const b = z + ((zz - z) * i) / n
          assert.ok(inArcadaPath(a, b) && !collision.test(a, b, radius))
        }
      },
      false,
    )
  }
  clear([-1489, 776, -1477, 772, -1465, 767.3, -1450, 761, -1439, 755, -1430, 754, -1430, 780], 1.45)
  clear([-1426.08, 782.7, -1462.4, 800.27], 0.31)
})
