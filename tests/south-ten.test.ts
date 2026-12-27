import assert from 'node:assert/strict'
import test from 'node:test'
import { Collision } from '../src/game/collision.ts'
import type { Disc } from '../src/game/collision.ts'
import { placeBanks } from '../src/golf/river.ts'
import { pins } from '../src/golf/survey.ts'
import { createLie } from '../src/links/lie.ts'
import { Batch } from '../src/world/batch.ts'
import { data, loadStreets } from './fixture.ts'

test('South 10 garden collection stays in the stake batch and outside play and the pavement', () => {
  const streets = loadStreets()
  const lie = createLie(new Uint8Array(data('fairways.bin')).buffer, streets)
  const props = new Batch()
  const discs: Disc[] = []
  const near = (x: number, z: number) => Math.hypot(x + 1483.8, z - 1903.14) < 4
  const stakeCell = (x: number, z: number) =>
    Math.floor(x / 156) === Math.floor(-1481 / 156) && Math.floor(z / 156) === Math.floor(1895 / 156)
  let stake = false
  placeBanks({
    streets,
    main() {},
    text() {},
    solid(x, z, r) {
      if (near(x, z)) discs.push({ x, z, r })
    },
    close(x, z, build) {
      if (x === -1481 && z === 1895) stake = true
      if (near(x, z)) {
        assert.ok(stakeCell(x, z))
        build(props)
      }
    },
  })
  assert.ok(stake)
  assert.ok(props.count > 0 && props.count <= 400)
  const [px, pz, , , , tx, tz] = pins.find((p) => p[2] === 0 && p[3] === 10)!
  const geometry = props.build()
  const p = geometry.attributes.position
  let height = 0
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i)
    const lift = p.getY(i) - streets.surface(x, z)
    height = Math.max(height, lift)
    assert.ok(lift >= -0.06 && lift < 1.2)
    assert.ok(streets.nearest(x, z)!.edge > 2.2)
    assert.equal(lie(x, z).kind, 0)
    const right = ((z - tz) * (px - tx) - (x - tx) * (pz - tz)) / Math.hypot(px - tx, pz - tz)
    assert.ok(right > 38)
  }
  assert.ok(height > 1)
  const collision = new Collision(streets)
  collision.add(discs)
  for (const [x, z] of [
    [-1483.37, 1902.54],
    [-1484.23, 1903.74],
    [-1485.15, 1905.01],
  ]) {
    assert.ok(collision.test(x, z, 0.31))
    const snap = streets.nearest(x, z)!
    assert.ok(collision.clear(snap))
    const { dx, dz, road } = snap.segment
    const off = road.width / 2 + 1.3
    assert.equal(collision.test(snap.x - dz * off, snap.z + dx * off, 0.31), undefined)
  }
})
