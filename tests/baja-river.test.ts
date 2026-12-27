import assert from 'node:assert/strict'
import test from 'node:test'
import { clamp, edges } from '../src/math.ts'
import { deposits } from '../src/mouth/banks.ts'
import { reeds } from '../src/mouth/plants.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

test('Guadalmina gravel and canes keep the mapped shore paths open at walking height', () => {
  const streets = loadStreets()
  const bed = new Batch(),
    stones = new Batch(),
    grit = new Batch()
  const canes = new Batch(),
    blades = new Batch()
  deposits(streets, bed, stones, grit)
  reeds(streets, canes, blades)
  const paths: number[][] = []
  for (const path of streets.data.paths) {
    edges(
      path.slice(1),
      (x, z, xx, zz) => {
        if (Math.max(x, xx) < -1580 || Math.min(x, xx) > -1490 || Math.max(z, zz) < 2020 || Math.min(z, zz) > 2200)
          return
        paths.push([x, z, xx - x, zz - z])
      },
      false,
    )
  }
  assert.ok(paths.length)
  for (const batch of [bed, stones, grit, canes, blades]) {
    const p = batch.build().attributes.position
    assert.ok(p.count)
    let nearest = Infinity
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i)
      assert.ok(Number.isFinite(x + p.getY(i) + z))
      for (const [a, b, dx, dz] of paths) {
        const t = clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1))
        nearest = Math.min(nearest, (x - a - t * dx) ** 2 + (z - b - t * dz) ** 2)
      }
    }
    assert.ok(nearest > 2.5 ** 2)
  }
})
