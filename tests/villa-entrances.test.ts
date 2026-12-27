import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { isAzahar } from '../src/azahar/site.ts'
import { centroid, edges, inside } from '../src/math.ts'
import { at, houseSurvey, plan } from '../src/villas/plan.ts'
import { terraces } from '../src/villas/porches.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const homes = streets.data.buildings.flatMap((b) => {
  const [floors, style, ...p] = b
  if (isAzahar(b) || !houseSurvey(p)) return []
  let area = 0,
    min = Infinity,
    max = -Infinity
  edges(p, (x, z, xx, zz) => {
    area += (xx * z - x * zz) / 2
    const y = streets.height(x, z)
    min = Math.min(min, y)
    max = Math.max(max, y)
  })
  const base = min + (max - min) * 0.43 + 0.12
  const v = plan({ ...centroid(p), floors, style, p, base, area }, streets)
  const s = v.entry
  // Probe the actual entrance bay, which can sit off centre on an even frontage.
  const garage = v.annex && s.w > 3.7 && v.seed % 4 !== 1
  const u = garage ? s.w / 2 : (Math.floor((s.bays - 1) / 2) + 0.5) * (s.w / s.bays)
  return [{ v, s, u, garage }]
})

test('surveyed entrances face open ground, including adjoining homes and split wings', () => {
  const blocked = []
  for (const { v, s, u, garage } of homes) {
    const half = garage ? Math.min(5.4, s.w - 0.71) / 2 : 0.5
    const open = [-half, -half / 2, 0, half / 2, half].every((offset) => {
      for (let i = 1; i <= 15; i++) {
        const [x, , z] = at(s, u + offset, 0, i / 10)
        if (streets.inBuilding(x, z)) return false
      }
      return true
    })
    if (!open) blocked.push(v.p.slice(0, 2))
  }
  assert.deepEqual(blocked, [])
})

test('both Calle 7D wings open to the outside of the building, away from the enclosed patios', () => {
  const wings = homes.filter(({ v }) => inside(-948.4, 921.5, v.p) || inside(-939.4, 921.5, v.p))
  assert.equal(wings.length, 2)
  for (const { s, u } of wings) {
    for (let i = 1; i <= 32; i++) {
      const [x, , z] = at(s, u, 0, i / 4)
      assert.ok(!streets.inBuilding(x, z))
    }
  }
})

test('porch columns leave a metre-wide approach to covered entrances', () => {
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const covered = homes.filter(({ v, s }) => v.porches.some((p) => p.side === s))
  assert.ok(covered.length > 0)
  for (const { v, s, u } of covered) {
    const solid = new Batch()
    terraces(v, solid, solid)
    const mesh = new Mesh(solid.build(), material)
    for (let i = -5; i <= 5; i++) {
      const origin = new Vector3(...at(s, u + i / 10, v.base + 1, 0))
      const ray = new Raycaster(origin, new Vector3(-s.uz, 0, s.ux), 0, 2.6)
      assert.equal(ray.intersectObject(mesh).length, 0, v.p.slice(0, 2).join(','))
    }
    mesh.geometry.dispose()
  }
  material.dispose()
})
