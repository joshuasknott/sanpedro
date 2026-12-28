import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, MeshLambertMaterial, Vector3 } from 'three'
import { createEnclosures, enclosureAccess, enclosureRuns, nearEnclosure } from '../src/azotea/enclosures.ts'
import { houses } from '../src/azotea/plan.ts'
import { at } from '../src/villas/plan.ts'
import { distance, mix } from '../src/math.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const district = createEnclosures({ streets } as Assets)
const meshes = district.root.children as Mesh[]

test('each gate faces its street and reserves a clear approach to the corresponding recessed door', () => {
  const b = streets.data.buildings.find((b) => b[2] === -1384.95 && b[3] === 906.1)
  assert.ok(b)
  const row = houses(b.slice(2), streets)
  assert.equal(enclosureAccess.length, 13)
  assert.equal(enclosureAccess.length, row.length)
  for (const [i, g] of enclosureAccess.entries()) {
    const { street, door } = row[i]
    const [x, , z] = at(street, door, 0, 0)
    assert.ok(distance(g.door, { x, z }) < 0.01)
    assert.ok(g.width >= 3.6 && g.width <= 4)
    const outside = streets.nearest(g.x + g.uz, g.z - g.ux)!
    assert.ok(outside.edge < streets.nearest(g.x, g.z)!.edge)
    for (let step = 0; step <= 40; step++) {
      const t = step / 40
      const a = mix(g.x, x, t),
        c = mix(g.z, z, t)
      assert.ok(nearEnclosure(a, c))
      if (step < 40) assert.ok(!streets.inBuilding(a, c))
      if (step >= 5) assert.ok(district.solids.every((p) => distance(p, { x: a, z: c }) > p.r + 0.35))
    }
    for (const side of [-1, 1]) {
      const u = (side * g.width) / 2
      assert.ok(nearEnclosure(g.x + u * g.ux + 2 * g.uz, g.z + u * g.uz - 2 * g.ux, 0.05))
    }
  }
  assert.ok(!nearEnclosure(-1314, 890, 1))
})

test('solid wall and closed gates stay continuous, clear of kerbs and crossings even at the bends', () => {
  for (const line of enclosureRuns) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1],
        b = line[i],
        n = Math.ceil(distance(a, b) * 10)
      for (let j = 0; j <= n; j++) {
        const p = { x: mix(a.x, b.x, j / n), z: mix(a.z, b.z, j / n) }
        assert.ok(nearEnclosure(p.x, p.z))
        assert.ok(district.solids.some((s) => distance(s, p) <= s.r))
      }
    }
  }
  const hit = { kind: 0 }
  for (const mesh of meshes) {
    const geometry = mesh.geometry
    const pos = geometry.attributes.position
    const ix = geometry.index!.array
    for (const attr of Object.values(geometry.attributes)) assert.ok(attr.array.every(Number.isFinite))
    for (let i = 0; i < ix.length; i += 3) {
      const a = new Vector3().fromBufferAttribute(pos, ix[i])
      const b = new Vector3().fromBufferAttribute(pos, ix[i + 1])
      const c = new Vector3().fromBufferAttribute(pos, ix[i + 2])
      assert.ok(b.sub(a).cross(c.sub(a)).lengthSq() > 1e-14)
    }
    for (let i = 0; i < ix.length; i++) {
      const a = ix[i],
        b = ix[i % 3 === 2 ? i - 2 : i + 1]
      const n = Math.max(1, Math.ceil(Math.hypot(pos.getX(a) - pos.getX(b), pos.getZ(a) - pos.getZ(b)) * 4))
      for (let j = 0; j < n; j++) {
        const x = mix(pos.getX(a), pos.getX(b), j / n),
          z = mix(pos.getZ(a), pos.getZ(b), j / n)
        const h = mix(pos.getY(a), pos.getY(b), j / n) - streets.index!.sample(x, z, hit)
        assert.equal(hit.kind, 0)
        assert.ok(h > -0.25 && h < 2.6)
        assert.ok(streets.nearest(x, z)!.edge >= 2.2)
        assert.ok(!streets.inBuilding(x, z))
      }
    }
  }
})

test('one shared finish, two compact batches nearby and one at distance', () => {
  const [main, detail] = meshes
  assert.equal(meshes.length, 2)
  const material = main.material
  assert.ok(material instanceof MeshLambertMaterial)
  assert.equal(material, detail.material)
  assert.ok(main.geometry.index!.count <= 2200 * 3 && detail.geometry.index!.count <= 1500 * 3)
  assert.ok(main.castShadow && material.alphaTest > 0)
  district.update(-1398, 885, 0, 265, true, 54)
  assert.ok(district.root.visible && detail.visible && material.emissiveIntensity > 0)
  district.update(-1550, 850, 0, 265, false, 54)
  assert.ok(district.root.visible && !detail.visible && main.visible)
  assert.equal(material.emissiveIntensity, 0)
  district.update(-1800, 850, 0, 265, false, 54)
  assert.ok(!district.root.visible)
})
