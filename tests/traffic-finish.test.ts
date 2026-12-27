import assert from 'node:assert/strict'
import test from 'node:test'
import type { InstancedMesh } from 'three'
import { Grid } from '../src/math.ts'
import { parkingClearance } from '../src/parque/parkingSite.ts'
import { coachwork, wheel } from '../src/traffic/coachwork.ts'
import { parking } from '../src/traffic/parking.ts'
import { renderer } from '../src/traffic/render.ts'
import { models, type Car } from '../src/traffic/vehicles.ts'
import { loadStreets } from './fixture.ts'

test('the chapel cars stay on the pavers as the camera passes the 72 m sampling boundary', () => {
  const streets = loadStreets()
  const bays = parking(streets)
    .cars.at(-1418, 864)
    .filter(({ pose }) => parkingClearance(pose.x, pose.z))
  assert.equal(bays.length, 6)
  const grid = new Grid<Car>(135)
  for (const car of bays) grid.add(car.pose.x, car.pose.z, car, 225)
  const { root, update } = renderer(streets, grid)
  const shadows = root.getObjectByName('Contacto') as InstancedMesh
  for (const {
    pose: { x, z },
  } of bays) {
    for (const d of [71.99, 72, 73]) {
      update(x, z + d, [], 225, 100, false, 0)
      const m = shadows.instanceMatrix.array
      let found = false
      for (let i = 0; i < shadows.count * 16; i += 16) {
        if (Math.hypot(m[i + 12] - x, m[i + 14] - z) > 0.02) continue
        assert.ok(Math.abs(m[i + 13] - 0.034 - streets.surface(x, z)) < 0.015)
        found = true
      }
      assert.ok(found)
    }
  }
})

test('wheel and boot details fit the previous triangle budgets including lamp overlays', () => {
  const wheels = (4 * wheel().index!.count) / 3
  for (const kind of models.keys()) {
    const parts = Object.values(coachwork(kind, true))
    const triangles = wheels + parts.reduce((sum, g) => sum + g!.index!.count / 3, 0)
    assert.ok(triangles <= [4486, 4432, 4558][kind])
  }
})
