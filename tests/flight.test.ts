import test from 'node:test'
import assert from 'node:assert/strict'
import { clubs, simulate, type Shot } from '../src/links/flight.ts'

const point = (x = 0, z = 0) => ({ x, z })
const green = { y: 3, dx: 0, dz: 0, kind: 3 }
const flat = () => green
const base: Shot = {
  start: point(),
  pin: point(200),
  yaw: 0,
  wind: point(),
  club: 0,
  power: 1,
  tee: false,
}
const putt = { ...base, club: 5, power: 0.5 }
const chip = { ...base, club: 4 }
const end = (path: ReturnType<typeof simulate>) => path.frames.at(-1)!
const total = (shot: Shot, sample: Parameters<typeof simulate>[1] = flat) => -end(simulate(shot, sample)).z

test('club ranges describe carry plus roll and increase smoothly with power', () => {
  assert.deepEqual(
    clubs.map((c) => c.range),
    [175, 140, 100, 55, 25, 14],
  )
  for (const [club, { range, name }] of clubs.entries()) {
    let previous = 0
    for (let i = 1; i <= 100; i++) {
      const power = i / 100
      const metres = total({ ...base, club, power })
      assert.ok(metres > previous, name)
      assert.ok(Math.abs(metres - range * power) < 0.025, `${name} at ${i}% went ${metres}m`)
      previous = metres
    }
  }
})

test('flight launches from the tee, rebounds on contact and settles on the turf', () => {
  const shot = { ...base, tee: true, start: point(-1200, 300), yaw: Math.PI / 2 }
  const path = simulate(shot, flat)
  assert.deepEqual(path, simulate(shot, flat))
  const { frames, firstBounce } = path
  assert.deepEqual(frames[0], { ...shot.start, y: green.y + 0.038 })
  assert.ok(firstBounce > 4 * 120 && firstBounce < 6 * 120)
  const floor = green.y + 0.022
  assert.ok(frames.slice(0, firstBounce).every((p) => p.y > floor))
  assert.equal(frames[firstBounce].y, floor)
  assert.ok(frames[firstBounce + 1].y > floor)
  assert.ok(frames.every((p) => p.y >= floor && p.z === shot.start.z))
  assert.ok(Math.abs(end(path).x + 1375) < 0.1)
  assert.equal(end(path).y, floor)
  assert.ok(Math.abs(end(path).x - frames.at(-2)!.x) < 0.001)
})

test('wind moves airborne shots in world coordinates and leaves putts alone', () => {
  const wind = point(4)
  const drift = end(simulate({ ...base, wind }, flat)).x
  assert.ok(drift > 3 && drift < 12)
  assert.ok(total({ ...base, wind: point(0, 4) }) < 175)
  assert.ok(total({ ...base, wind: point(0, -4) }) > 175)
  assert.deepEqual(simulate({ ...putt, wind }, flat), simulate(putt, flat))
})

test('putts follow the surface, breaking downhill and respecting rolling resistance', () => {
  const plane = (dx: number, dz: number) => (x: number, z: number) => ({
    ...green,
    dx,
    dz,
    y: green.y + x * dx + z * dz,
  })
  const path = simulate(putt, plane(0.02, 0))
  assert.equal(path.firstBounce, 0)
  assert.ok(end(path).x < -0.5)
  assert.ok(path.frames.every((p) => Math.abs(p.y - (green.y + p.x * 0.02 + 0.022)) < 1e-8))
  assert.ok(total(putt, plane(0, -0.02)) < 6)
  assert.ok(total(putt, plane(0, 0.02)) > 8)
  const run = (kind: number) => total(putt, () => ({ ...green, kind }))
  assert.ok(run(3) > run(4) && run(4) > run(1) && run(1) > run(0) && run(0) > run(5))
})

test('sand absorbs impact and reduces launch speed independently', () => {
  const path = simulate(chip, flat)
  const carry = -path.frames[path.firstBounce].z
  assert.ok(carry > 15 && carry < 17)
  const stopped = total(chip, (_, z) => (z < -10 ? { ...green, kind: 5 } : green))
  assert.ok(stopped >= carry && stopped < carry + 0.2)
  const fromSand = (_: number, z: number) => (z > -1 ? { ...green, kind: 5 } : green)
  assert.ok(total(chip, fromSand) < 18)
  assert.ok(total({ ...chip, tee: true }, fromSand) > 24)
})

test('the cup takes a dying edge putt, drops below ground and rejects excessive pace', () => {
  const pin = point(0.09, -7)
  const path = simulate({ ...putt, pin }, flat)
  assert.ok(path.holed && !path.hazard)
  assert.deepEqual(end(path), { ...pin, y: green.y - 0.08 })
  assert.ok(simulate({ ...putt, pin: point(0, -7.07) }, flat).holed)
  assert.ok(!simulate({ ...putt, pin: point(0, -7.2) }, flat).holed)
  const fast = simulate({ ...putt, pin: point(0, -3) }, flat)
  assert.ok(!fast.holed && end(fast).z < -4)
  const lip = simulate({ ...putt, pin: point(0.09, -6) }, flat)
  assert.ok(!lip.holed && end(lip).x > 0.1)
  assert.ok(!simulate({ ...chip, pin: point(0, -8) }, flat).holed)
})

test('a ball can clear water, land in it or roll out of bounds', () => {
  const strip = (kind: number, far: number) => (_: number, z: number) =>
    z < -3 && z > -far ? { ...green, kind } : green
  assert.ok(total(chip, strip(9, 12)) > 24)
  const pond = simulate(chip, strip(8, 20))
  assert.ok(pond.hazard && !pond.holed)
  assert.equal(pond.firstBounce, pond.frames.length - 1)
  assert.ok(simulate(putt, strip(9, 12)).hazard)
  const out = simulate(putt, strip(-1, 12))
  assert.ok(!out.hazard && end(out).z < -3 && end(out).z > -3.04)
})

test('zero power, malformed samples and runaway slopes terminate with finite frames', () => {
  assert.equal(simulate({ ...chip, power: 0 }, flat).frames.length, 1)
  assert.equal(total({ ...chip, power: 2 }), total(chip))
  for (const path of [
    simulate(putt, (_, z) => (z < -1 ? { ...green, y: NaN } : green)),
    simulate({ ...base, yaw: NaN, wind: point(Infinity, NaN) }, flat),
    simulate(putt, (_, z) => ({ ...green, dz: 0.15, y: green.y + 0.15 * z })),
  ]) {
    assert.ok(path.frames.length <= 18 * 120 + 1)
    assert.ok(path.frames.every((p) => Number.isFinite(p.x + p.y + p.z)))
  }
})
