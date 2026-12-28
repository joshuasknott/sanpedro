import assert from 'node:assert/strict'
import test from 'node:test'
import { distance, mix, type Point } from '../src/math.ts'
import { Flow } from '../src/traffic/flow.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const pavement = { x: -971.375, z: 1002.75 }
const parked = { x: -1425.556, z: 968.228, yaw: -2.506494 }

// Independently trace the road and both pavements at two-metre intervals.
function clear(p: Point) {
  const d = distance(p, pavement)
  for (let i = 4; i < d - 3; i += 2) {
    const x = mix(pavement.x, p.x, i / d)
    const z = mix(pavement.z, p.z, i / d)
    if ((streets.nearest(x, z, false)?.edge ?? Infinity) > 2 || streets.inBuilding(x, z)) return false
  }
  return true
}

test('Calle 7 trips round the corner before entering or leaving the long view', () => {
  const flow = new Flow(streets)
  flow.reset(pavement.x, pavement.z, parked)
  const side = new Set<number>()
  const nearby = new Set<number>()
  const live = new Set(flow.drivers)
  let cleared = 0
  for (let i = 0; i < 1800; i++) {
    flow.update(pavement.x, pavement.z, 0.1, undefined, 0, parked)
    for (const driver of live) {
      if (flow.drivers.includes(driver)) continue
      assert.ok(!clear(driver.path), 'car disappeared on the straight')
      if (distance(driver.path, pavement) > 350) cleared++
      live.delete(driver)
    }
    for (const driver of flow.drivers) {
      const road = driver.path.points[1].road.name
      if (!live.has(driver)) {
        assert.ok(!clear(driver.path), 'car appeared on the straight')
        if (road === 'Calle 7E') side.add(driver.id)
        live.add(driver)
      }
      if (road === 'Calle 7' && driver.speed > 1 && distance(driver.path, pavement) < 35) nearby.add(driver.id)
    }
  }
  assert.ok(cleared > 0)
  assert.ok(nearby.size >= 7)
  assert.ok(
    [...side].some((id) => nearby.has(id)),
    'side street never fed a passing car',
  )
})
