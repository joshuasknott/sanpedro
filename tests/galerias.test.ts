import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { apronCourses } from '../src/estates/apron.ts'
import { Work } from '../src/estates/finishes.ts'
import { galleryDrive } from '../src/estates/galerias-drive.ts'
import { galerias, galeriaSolids } from '../src/estates/galerias.ts'
import { casitas, cosine, galleryGate, patioPoint, sine, stepping } from '../src/estates/galerias-site.ts'
import { entrance } from '../src/estates/gates.ts'
import { createEstates } from '../src/estates/index.ts'
import { layout } from '../src/estates/layout.ts'
import { pavedGarden, tendedGround } from '../src/estates/paths.ts'
import { umbriaSolids } from '../src/estates/umbria.ts'
import { Collision } from '../src/game/collision.ts'
import { drivewayMask } from '../src/groundcover/driveways.ts'
import { parking } from '../src/traffic/parking.ts'
import { plantings } from '../src/trees/planting.ts'
import { urbanLayout } from '../src/urban/layout.ts'
import { at, walls } from '../src/villas/plan.ts'
import type { Assets } from '../src/world/assets.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const material = new MeshBasicMaterial({ side: DoubleSide })
const buildings = [false, true].map((fine) => {
  const m = new Work()
  galerias(streets, m, fine)
  return new Mesh(m.build(), material)
})
const { gate, style } = layout([]).find((row) => row.gate && galleryGate(row.gate.x, row.gate.z))!
const approach = new Work()
entrance(streets, gate!, style, approach, false)
const driveway = new Mesh(approach.build(), material)
const world = new Collision(streets)
const estate = createEstates({ streets } as Assets)
const local = [
  ...estate.solids,
  ...plantings(streets).solids,
  ...parking(streets).solids,
  ...urbanLayout(streets).solids,
].filter(({ x, z }) => Math.hypot(x + 1060, z - 1255) < 37)
world.add(local)
const clear = drivewayMask(streets, tendedGround)

test('two skew DGC walls are solid and their interior-facing bays have actual depth', () => {
  const expected = new Set([...galeriaSolids, ...umbriaSolids])
  assert.equal(local.filter((s) => expected.has(s)).length, expected.size)
  assert.equal(casitas.length, 2)
  const down = new Vector3(0, -1, 0)
  for (const [i, ring] of casitas.entries()) {
    let area = 0
    for (const [j, s] of walls(ring, 4).entries()) {
      area -= 0.5 * (s.x * s.uz - s.z * s.ux) * s.w
      const [x, , z] = at(s, s.w * 0.43, 0, 0.389)
      const ray = new Raycaster(
        new Vector3(x, streets.surface(x, z) + 1.44, z),
        new Vector3(s.uz, 0, -s.ux),
        0,
        1.28,
      )
      const wall = ray.intersectObject(buildings[0])[0]
      assert.ok(wall)
      if (j === (i ? 0 : 2)) assert.ok(wall.distance > 0.55 && wall.distance < 0.61)
      if (j === 1) assert.ok(Math.abs(wall.distance - 0.389) < 0.001)
      const [u, , v] = at(s, s.w * 0.5, 0, -0.42)
      const ground = streets.surface(u, v)
      const roof = new Raycaster(new Vector3(u, ground + 4, v), down, 0, 1.5).intersectObject(buildings[0])[0]
      assert.ok(roof && roof.point.y - ground > 2.89 && roof.point.y - ground < 3.2)
      for (let j = 0; j <= 40; j++) {
        const [a, , b] = at(s, (s.w * j) / 40, 0, 0.28)
        assert.ok(world.test(a, b, 0.31))
        assert.ok(clear(a, b, 0.17))
      }
    }
    assert.ok(area > 21.7 && area < 22.02)
  }
  for (const m of [driveway, ...buildings]) {
    const p = m.geometry.attributes.position,
      idx = m.geometry.index!
    const a = new Vector3(),
      b = new Vector3(),
      c = new Vector3()
    assert.ok(idx.count / 3 < 2100)
    for (let i = 0; i < idx.count; i += 3) {
      a.fromBufferAttribute(p, idx.getX(i))
      b.fromBufferAttribute(p, idx.getX(i + 1))
      c.fromBufferAttribute(p, idx.getX(i + 2))
      assert.ok(b.sub(a).cross(c.sub(a)).lengthSq() > 1e-13)
    }
  }
})

test('the paving joints stay straight across flared courses and the palm bed has turf underfoot', () => {
  const down = new Vector3(0, -1, 0)
  // Isolate the stone from the base of the gate piers and sill.
  const paving = new Work()
  galleryDrive(paving, streets, apronCourses(streets, gate!, style)[1])
  const flags = new Mesh(paving.build(), material)
  let samples = 0
  for (let i = 0; i < 63; i++) {
    const u = -3.15 + i * 0.266
    for (let j = 0; j < 43; j++) {
      const v = 23.637 + j * 0.354
      const [x, z] = patioPoint(u, v)
      const origin = new Vector3(x, streets.surface(x, z) + 0.31, z)
      const hit = new Raycaster(origin, down, 0, 0.34).intersectObject(flags)[0]
      assert.equal(pavedGarden(x, z), !!hit, `footfall at ${u}, ${v}`)
      if (!hit) continue
      assert.ok(hit.uv)
      // 32 atlas rows span a whole pair of staggered courses.
      const rows = (11 * hit.uv.y - 6) * 128
      assert.ok(rows >= 8 && rows <= 111)
      const phase = (rows - 9 - u * 31) / 32
      assert.ok(Math.abs(phase - Math.round(phase)) < 0.0002)
      assert.ok(Math.abs(hit.uv.x * 4.2 - v) < 0.0003)
      samples++
    }
  }
  assert.ok(samples > 1300)
})

function checkGround(u: number, v: number) {
  const [x, z] = patioPoint(u, v)
  const base = streets.surface(x, z)
  const ray = new Raycaster(new Vector3(x, base + 0.35, z), new Vector3(0, -1, 0), 0, 0.37)
  const hit = ray.intersectObjects([buildings[0], driveway], false)[0]
  assert.ok(hit && hit.point.y - base > 0.018 && hit.point.y - base < 0.08, `grade ${u}, ${v}`)
  assert.ok(clear(x, z, 0.19), `scrub at ${u}, ${v}`)
  assert.ok(pavedGarden(x, z), `footfall at ${u}, ${v}`)
}
test('the open gallery, both paved links and the winding limestone path remain walkable', () => {
  const route = [
    [10.83, 32],
    [10.83, 21.25],
    [12, 21.25],
    [12, 5.51],
    [2.23, 5.51],
    [2.23, 17.53],
    [11.94, 17.53],
    [11.94, 2.74],
    [6.43, 2.74],
    [6.43, 0.28],
  ]
  for (let i = 1; i < route.length; i++) {
    const [a, b] = route[i - 1],
      [c, d] = route[i]
    const n = Math.ceil(Math.hypot(a - c, b - d) / 0.073)
    for (let k = 0; k <= n; k++) {
      const u = a + ((c - a) * k) / n,
        v = b + ((d - b) * k) / n
      const [x, z] = patioPoint(u, v)
      assert.ok(!world.test(x, z, 0.37), `blocked at ${u}, ${v}`)
      checkGround(u, v)
      const above = new Raycaster(new Vector3(x, streets.surface(x, z) + 0.45, z), new Vector3(0, 1, 0), 0, 1.8)
      assert.equal(above.intersectObjects(buildings, false).length, 0, `headroom at ${u},${v}`)
    }
  }
  for (const [u, v, r] of stepping) {
    for (let i = 0; i < 12; i++) {
      const a = u + 0.85 * r * Math.cos(i * 0.5236),
        b = v + 0.85 * r * Math.sin(i * 0.5236)
      assert.ok(!world.test(...patioPoint(a, b), 0.31))
      checkGround(a, b)
    }
  }
  assert.ok(!pavedGarden(...patioPoint(6.08, 12.89)))
  assert.ok(!pavedGarden(...patioPoint(4.94, 26.49)))
})
test('a whole car can round the palm bed under the cantilever and return', () => {
  function car(u: number, v: number, theta: number) {
    const [x, z] = patioPoint(u, v)
    const yaw = Math.atan2(
      -cosine * Math.cos(theta) - sine * Math.sin(theta),
      -sine * Math.cos(theta) + cosine * Math.sin(theta),
    )
    assert.ok(world.clear({ x, z, yaw }), `car ${u},${v}`)
    assert.ok(world.clear({ x, z, yaw: yaw + Math.PI }))
    checkGround(u, v)
  }
  for (let i = 0; i <= 68; i++) car(-0.2 + i * 0.1, 35.23, 0)
  for (let i = 0; i <= 90; i++) {
    const a = (i * Math.PI) / 180
    car(6.6 + 4.27 * Math.sin(a), 30.96 + 4.27 * Math.cos(a), a)
  }
  for (let i = 0; i <= 45; i++) car(10.87, 30.96 - i * 0.1, Math.PI / 2)
})
