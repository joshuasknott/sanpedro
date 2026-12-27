import assert from 'node:assert/strict'
import test from 'node:test'
import { clamp, edges } from '../src/math.ts'
import type { Mesh } from 'three'
import type { Assets } from '../src/world/assets.ts'
import { createMouth } from '../src/mouth/index.ts'
import { bank, deposits, wash } from '../src/mouth/banks.ts'
import { gardens, reeds } from '../src/mouth/plants.ts'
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

test('rushes root on both edges of the pool and the sheltered spit, leaving the channel open', () => {
  const streets = loadStreets()
  const canes = new Batch(),
    blades = new Batch(),
    leaves = new Batch()
  reeds(streets, canes, blades)
  gardens(streets, new Batch(), leaves)
  const west = new Set<number>(),
    east = new Set<number>(),
    spit = new Set<number>()
  for (const batch of [canes, blades, leaves]) {
    const p = batch.build().attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i)
      if (z < 2114 || z >= 2177) continue
      const left = x - bank(z, -1),
        right = bank(z, 1) - x
      const inset = Math.min(left, right)
      assert.ok(inset < 1.1)
      if (batch === leaves || inset < -0.5 || p.getY(i) > streets.surface(x, z)) continue
      if (z < 2148) (left < right ? west : east).add(Math.floor(z))
      if (z >= 2156 && left < right) spit.add(Math.floor(z))
    }
  }
  // Count occupied metres so a single dense tuft cannot stand in for
  // separated stands, or expand into an unbroken wall.
  for (const side of [west, east]) assert.ok(side.size >= 10 && side.size <= 24)
  assert.ok(spit.size >= 4 && spit.size <= 12)
})

test('washed shoulders reach both water edges without filling the walking line', () => {
  const streets = loadStreets()
  const bed = new Batch(),
    grit = new Batch()
  wash(streets, bed, grit)
  const path = streets.data.paths.find((p) => p.includes(-1523.84))!
  const contacts = new Set<string>()
  for (const batch of [bed, grit]) {
    const p = batch.build().attributes.position
    assert.ok(p.count)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        lift = p.getY(i) - streets.surface(x, z)
      assert.ok(lift >= -0.19 && lift < 0.18)
      let lateral = Infinity
      edges(
        path.slice(1),
        (a, b, c, d) => {
          const dx = c - a,
            dz = d - b
          const u = clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1))
          const distance = Math.hypot(x - a - u * dx, z - b - u * dz)
          if (distance < Math.abs(lateral)) lateral = distance * Math.sign(dx * (z - b) - dz * (x - a))
        },
        false,
      )
      assert.ok(Math.abs(lateral) > 0.64)
      if (batch === bed && x > bank(z, -1) + 1 && x < bank(z, 1) - 1) {
        contacts.add(Math.sign(lateral) + '/' + (lift > 0.012 ? 'above' : 'below'))
      }
    }
  }
  assert.equal(contacts.size, 4)
})

test('Guadalmina detail fits the original seven batches and geometry budget', () => {
  const { root } = createMouth({ streets: loadStreets(), textures: {} } as Assets)
  let triangles = 0,
    bytes = 0
  for (const child of root.children) {
    const g = (child as Mesh).geometry
    triangles += g.index!.count / 3
    bytes += g.index!.array.byteLength
    for (const a of Object.values(g.attributes)) bytes += a.array.byteLength
    assert.ok(Number.isFinite(g.boundingSphere!.radius))
  }
  const bar = root.getObjectByName('Barra de grava') as Mesh
  const alpha = bar.geometry.attributes.coverage
  assert.equal(alpha.count, bar.geometry.attributes.position.count)
  assert.ok(alpha.normalized && alpha.array.includes(0) && alpha.array.includes(236))
  assert.equal(root.children.length, 7)
  assert.ok(triangles <= 41714)
  assert.ok(bytes <= 1584366)
})
