import assert from 'node:assert/strict'
import test from 'node:test'
import { distance } from '../src/math.ts'
import { Flow } from '../src/traffic/flow.ts'
import { loadStreets } from './fixture.ts'

const flow = new Flow(loadStreets())
const pavement = { x: -1421.045, z: 967.044 }
const yaw = -2.506494
// A parallel parked car and a pedestrian about 2.9 m from the lane centre.
const parked = { x: pavement.x - 12 * Math.sin(yaw), z: pavement.z - 12 * Math.cos(yaw), yaw }

test('Calle 16 visitors can pass the occupied pavement without queuing or jumping', () => {
  const { x, z } = pavement
  flow.reset(x, z, parked)
  const arrivals = new Map<number, number>()
  let last = -Infinity
  for (let i = 0; i < 3000; i++) {
    flow.update(x, z, 0.1, undefined, 0, parked)
    for (const a of flow.drivers) {
      if (distance(a.path, pavement) > 12 || a.path.points[1].road.name !== 'Calle 16') continue
      assert.ok(a.speed > 3 && a.speed < 5.6 && !a.braking)
      if (arrivals.has(a.id)) continue
      assert.ok(i - last > 100, 'arrivals less than ten seconds apart')
      assert.ok(distance(a.path, pavement) > 11.4, 'appeared inside the frontage')
      arrivals.set(a.id, a.origin)
      last = i
    }
  }
  assert.ok(new Set(arrivals.values()).size >= 2)
})

test('a parked car angled into the lane still stops traffic while the walker is above it', () => {
  const { x, z } = pavement
  const across = { ...parked, yaw: yaw + Math.PI / 2 }
  flow.reset(x, z, across)
  let slowing = false
  for (let i = 0; i < 600; i++) {
    flow.update(x, z, 0.1, undefined, 7, across)
    for (const a of flow.drivers) {
      if (distance(a.path, across) > 12 || a.path.points[1].road.name !== 'Calle 16') continue
      if (a.braking) slowing = true
      if (slowing) assert.ok(a.braking, 'brakes released during the final crawl')
      assert.ok(distance(a.path, across) > 6)
    }
  }
  assert.ok(slowing && flow.drivers.some((a) => a.waiting > 5 && distance(a.path, across) < 10))
})

test('a walker entering Calle 16 from the pavement stops the visitor until the lane clears', () => {
  const { x, z } = pavement
  flow.reset(x, z, parked)
  for (let i = 1; i <= 240; i++) {
    const t = i / 4
    const step = Math.max(0, Math.min(2.9, (t - 39) * 1.45)) + Math.max(0, Math.min(2.9, (t - 51) * 1.45))
    const walker = { x: x - step * Math.cos(yaw), z: z + step * Math.sin(yaw) }
    flow.update(walker.x, walker.z, 0.25, undefined, 0, parked)
    for (const disc of flow.moving) assert.ok(distance(disc, walker) > disc.r + 0.31)
    if (t === 51) assert.ok(flow.drivers.some((a) => a.waiting > 1 && distance(a.path, walker) < 10))
  }
  assert.ok(flow.drivers.some((a) => a.path.points[1].road.name === 'Calle 16' && a.path.z > z + 12 && a.speed > 4))
})

test('a relocation on foot cannot spawn traffic inside the car left behind', () => {
  const { x, z } = { x: -1400.753, z: 994.325 }
  flow.reset(x, z)
  const seed = flow.drivers.find(
    (a) => a.path.points[1].road.name === 'Calle 16' && distance(a.path, pavement) < 10,
  )
  assert.ok(seed)
  const left = { x: seed.path.x, z: seed.path.z, yaw }
  flow.reset(x, z, left)
  assert.ok(flow.drivers.every((a) => distance(a.path, left) > 23))
})
