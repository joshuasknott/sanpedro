import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { annex, annexes, annexSolids } from '../src/estates/annexes.ts'
import { Work } from '../src/estates/finishes.ts'
import { createEstates } from '../src/estates/index.ts'
import { Collision } from '../src/game/collision.ts'
import { drivewayMask } from '../src/groundcover/driveways.ts'
import { distance, inside } from '../src/math.ts'
import { parking } from '../src/traffic/parking.ts'
import { plantings } from '../src/trees/planting.ts'
import { urbanLayout } from '../src/urban/layout.ts'
import { at } from '../src/villas/plan.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const material = new MeshBasicMaterial({ side: DoubleSide })

test('Calle 3 walls meet the survey at grade and eye level, with two distinct roof profiles', () => {
  assert.deepEqual(
    annexes.map((s) => s.annex),
    [605, 604],
  )
  for (const site of annexes) {
    const { x, z, sides } = site
    const [shell, trim] = [false, true].map((fine) => {
      const m = new Work()
      annex(streets, m, site, fine)
      assert.ok(m.count > 0 && m.count < 600)
      const geo = m.build()
      const p = geo.attributes.position
      for (let i = 0; i < p.count; i++) {
        assert.ok(streets.nearest(p.getX(i), p.getZ(i))!.edge > 0.78)
        assert.ok(Number.isFinite(p.getY(i)))
      }
      return new Mesh(geo, material)
    })
    const roof = (u: number, v: number) => {
      const ray = new Raycaster(new Vector3(u, streets.surface(x, z) + 6, v), new Vector3(0, -1, 0), 0, 4)
      return ray.intersectObject(shell)[0].point.y
    }
    const centre = roof(x, z)
    let area = 0
    for (const s of sides) {
      area -= ((s.x * s.uz - s.z * s.ux) * s.w) / 2
      const out = new Vector3(-s.uz, 0, s.ux)
      const [u, , v] = at(s, s.w / 2, 0, 0.045)
      const rise = centre - roof(u, v)
      assert.ok(site.annex === 605 ? Math.abs(rise) < 0.07 : rise > 0.5)
      for (const f of [0.02, 0.5, 0.98]) {
        const [a, , b] = at(s, f * s.w, 0, 0)
        for (const h of [0.02, 1.58]) {
          const origin = new Vector3(a, streets.surface(a, b) + h, b).addScaledVector(out, -0.24)
          const ray = new Raycaster(origin, out, 0, 0.25)
          assert.ok(ray.intersectObject(shell).some((hit) => Math.abs(hit.distance - 0.24) < 0.002))
        }
      }
    }
    assert.ok(Math.abs(area - (site.annex === 605 ? 19.47582 : 10.01)) < 0.005)
    shell.geometry.dispose()
    trim.geometry.dispose()
  }
})

test('both outlines stop contact without obstructing the pavement, approach or parked cars', () => {
  const world = new Collision(streets)
  const estates = createEstates({ streets } as Assets)
  const annexDiscs = new Set(annexSolids)
  assert.equal(estates.solids.filter((s) => annexDiscs.has(s)).length, annexSolids.length)
  const drive = drivewayMask(streets)
  const local = [
    ...estates.solids.filter((s) => !annexDiscs.has(s)),
    ...plantings(streets).solids,
    ...parking(streets).solids,
    ...urbanLayout(streets).solids,
  ].filter((s) => annexes.some((site) => distance(s, site) < 15))
  for (const c of annexSolids) {
    assert.ok(annexes.some((site) => inside(c.x, c.z, site.p)))
    assert.ok(!drive(c.x, c.z, c.r))
    for (const other of local) assert.ok(distance(c, other) > c.r + other.r)
  }
  world.add(local)
  world.add(annexSolids)
  for (const { sides } of annexes) {
    for (const s of sides) {
      const n = Math.ceil(s.w / 0.06)
      for (let i = 0; i <= n; i++) {
        const [x, , z] = at(s, (i * s.w) / n, 0, 0.29)
        assert.ok(world.test(x, z, 0.31))
        // Follow the wall 53 cm out. Both shoulders stay off the asphalt.
        const [u, , v] = at(s, (i * s.w) / n, 0, 0.53)
        assert.ok(!world.test(u, v, 0.31), `blocked near ${u}, ${v}`)
        assert.ok(streets.nearest(u, v)!.edge > 0.31)
      }
    }
  }
})
