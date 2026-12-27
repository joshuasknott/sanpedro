import assert from 'node:assert/strict'
import test from 'node:test'
import { Ray, Triangle, Vector3 } from 'three'
import { centroid, edges, inside } from '../src/math.ts'
import { elevations, reveals } from '../src/villas/facades.ts'
import plates from '../src/villas/levels.json' with { type: 'json' }
import approaches from '../src/villas/approaches.json' with { type: 'json' }
import wings from '../src/villas/wings.json' with { type: 'json' }
import { at, estate, houseSurvey, plan, porchLevels } from '../src/villas/plan.ts'
import { terraces } from '../src/villas/porches.ts'
import { roof } from '../src/villas/roof.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

function clockwiseArea(p: number[]) {
  let area = 0
  edges(p, (x, z, xx, zz) => (area += xx * z - x * zz))
  return area / 2
}

const streets = loadStreets()
const sites = streets.data.buildings.flatMap(([floors, style, ...p]) => {
  if (!houseSurvey(p)) return []
  const heights = p.flatMap((x, i) => (i % 2 ? [] : [streets.height(x, p[i + 1])]))
  const min = Math.min(...heights)
  const base = min + (Math.max(...heights) - min) * 0.43 + 0.12
  const lot = { ...centroid(p), floors, style, p, base, area: clockwiseArea(p) }
  const key = Math.round(-p[0] * 100) + ',' + Math.round(p[1] * 100)
  return [{ key, lot, villa: plan(lot, streets) }]
})

test('the Calle 14 outbuilding cannot displace the main roof or obstruct the lap pool', () => {
  const homes = sites.filter(({ lot }) => inside(-1209.4, 1337.5, lot.p))
  assert.equal(homes.length, 1)
  assert.equal(homes[0].lot.floors, 2)
  assert.ok(Math.abs(homes[0].lot.area - 742) < 2)
  assert.ok(sites.some(({ lot }) => inside(-1189.8, 1365.8, lot.p) && lot.area < 30))
  const pool = streets.data.pools.find((p) => inside(-1198.7, 1359.8, p))
  assert.ok(pool && Math.abs(Math.abs(clockwiseArea(pool)) - 150) < 2)
  assert.ok(!sites.some(({ lot }) => inside(-1198.7, 1359.8, lot.p)))
})

test('the five Calle 3 homes keep separate roofs and both Calle 7D courtyards remain open', () => {
  const homes = sites.filter(({ lot }) =>
    [
      [-494.2, 1212.6],
      [-489.3, 1220.2],
      [-483.1, 1226.3],
      [-478.3, 1233.8],
      [-472.1, 1239.9],
    ].some(([x, z]) => inside(x, z, lot.p)),
  )
  assert.equal(homes.length, 5)
  assert.ok(homes.every(({ lot }) => lot.floors === 2))
  for (const [x, z] of [
    [-943.9, 921.5],
    [-931.4, 908.2],
  ]) {
    assert.ok(!streets.data.buildings.some((b) => inside(x, z, b.slice(2))))
    for (const side of [-4.5, 4.5]) assert.ok(sites.some(({ lot }) => inside(x + side, z, lot.p)))
  }
})

test('each surveyed footprint selects one villa with clockwise walls and continuous storeys', () => {
  const keys = new Set(sites.map(({ key }) => key))
  assert.equal(keys.size, sites.length)
  assert.deepEqual(keys, new Set(Object.keys(plates)))
  for (const { key, lot, villa: v } of sites) {
    assert.ok(estate(lot) && !v.pueblo && !v.upper && lot.area > 0, key)
    assert.equal(v.floors, lot.floors, key)
    const [tone, rows] = houseSurvey(lot.p)!
    if (tone) assert.equal(v.modern, tone === 4, key)
    assert.equal(v.tiers?.length ?? 0, rows.length, key)
    if (!v.tiers) continue
    assert.equal(v.tiers[0].p, lot.p, key)
    assert.equal(porchLevels(v), v.tiers[0].count, key)
    const areas = Array<number>(v.floors).fill(0)
    for (const { start, count, p, sides, rim } of v.tiers) {
      const area = clockwiseArea(p)
      assert.ok(area > 0 && sides.length * 2 === p.length, key)
      assert.ok(
        Number.isInteger(start) && start >= 0 && Number.isInteger(count) && count > 0 && start + count <= v.floors,
        key,
      )
      if (start + count === v.floors) assert.equal(rim, undefined, key)
      for (const s of [...sides, ...(rim ?? [])]) {
        assert.ok(Number.isFinite(s.x + s.z + s.w) && s.w > 0 && Math.abs(Math.hypot(s.ux, s.uz) - 1) < 1e-6, key)
      }
      // Probe on either side of the edge beyond the survey grid.
      for (const s of rim ?? []) {
        const [x, , z] = at(s, s.w / 2, 0, -0.1)
        const [u, , w] = at(s, s.w / 2, 0, 0.1)
        assert.ok(inside(x, z, p) && !inside(u, w, p), key)
        assert.ok(!v.tiers.some((t) => t.start === start + count && inside(u, w, t.p)), key)
      }
      for (let i = start; i < start + count; i++) areas[i] += area
    }
    assert.ok(
      areas.every((a, i) => a > 0 && (!i || a <= areas[i - 1] + 1)),
      key,
    )
  }
})

function house(key: string) {
  const site = sites.find((s) => s.key === key)
  assert.ok(site, key)
  return site.villa
}

// Inspect the Float32 coordinates actually uploaded, where nearly coincident hip vertices can collapse.
function mesh(batch: Batch) {
  assert.ok(batch.count > 0)
  const geometry = batch.build()
  const p = geometry.getAttribute('position')
  const index = geometry.getIndex()!
  const tri = new Triangle()
  for (let i = 0; i < index.count; i += 3) {
    tri.setFromAttributeAndIndices(p, index.getX(i), index.getX(i + 1), index.getX(i + 2))
    const area = tri.getArea()
    assert.ok(Number.isFinite(area) && area > 0)
  }
  return Array.from({ length: p.count }, (_, i) => new Vector3().fromBufferAttribute(p, i))
}

test('the Calle 16 upper facade and the walls below share surveyed corners', () => {
  const [ground, upper] = house('140915,101630').tiers!
  const corner = (s: { x: number; z: number }) => [s.x, s.z]
  for (const [a, b] of [
    [0, 6],
    [16, 22],
    [18, 24],
    [20, 26],
    [22, 36],
    [24, 38],
    [26, 40],
    [32, 46],
    [34, 0],
    [36, 2],
    [38, 4],
  ]) {
    assert.deepEqual(corner(upper.sides[a / 2]), corner(ground.sides[b / 2]))
  }
  // The garden wing sets back from that same floor plate.
  assert.ok(upper.sides.some((s) => !ground.sides.some((t) => s.x === t.x && s.z === t.z)))
})

test('the underside of the 43 mm return on Calle 16 is closed with plaster', () => {
  const v = house('140915,101630')
  const solid = new Batch()
  roof(v, solid, new Batch())
  const g = solid.build()
  const pos = g.getAttribute('position')
  const ix = g.getIndex()!
  const tri = new Triangle(),
    hit = new Vector3()
  const x = -1394.385,
    z = 1020.14
  // Midway between the misaligned faces, directly beneath the upper room.
  const ray = new Ray(new Vector3(x, v.base + v.floor - 1, z), new Vector3(0, 1, 0))
  let sealed = false
  for (let i = 0; i < ix.count; i += 3) {
    tri.setFromAttributeAndIndices(pos, ix.getX(i), ix.getX(i + 1), ix.getX(i + 2))
    if (ray.intersectTriangle(tri.a, tri.b, tri.c, true, hit) && Math.abs(hit.y - v.base - v.floor) < 0.001)
      sealed = true
  }
  assert.ok(sealed)
})

test('split wings keep their own wall tops and a separate roof above the top floor', () => {
  const v = house('109110,154200')
  const walls = new Batch(),
    caps = new Batch(),
    tiles = new Batch()
  elevations(v, walls, walls)
  roof(v, caps, tiles)
  const vertices = mesh(walls)
  // Catastro above-ground parts, rounded to square metres before encoding.
  for (const [level, expected] of [511, 371, 15].entries()) {
    const wings = v.tiers!.filter((t) => t.start === level)
    const area = wings.reduce((sum, t) => sum + clockwiseArea(t.p), 0)
    assert.ok(Math.abs(area - expected) < 1)
    for (const { p } of wings) {
      const corner = new Vector3(p[0], v.base + (level + 1) * v.floor, p[1])
      assert.ok(vertices.some((point) => point.distanceTo(corner) < 0.001))
    }
  }
  assert.equal(v.tiers!.filter((t) => t.start === 1 && !t.rim).length, 1)
  const roofline = mesh(tiles)
  for (const level of [1, 2]) {
    const eave = v.base + level * v.floor
    assert.ok(roofline.some((p) => Math.abs(p.y - eave) < 0.001))
    assert.ok(roofline.some((p) => p.y > eave + 0.2 && p.y < eave + 0.9))
  }
  assert.ok(roofline.some((p) => p.y > v.top))
  assert.ok(mesh(caps).some((p) => p.y < v.base + v.floor))
})

test('stacked balconies stop at the setback below a flat rooftop room', () => {
  const v = house('122320,173215')
  const porches = new Batch(),
    caps = new Batch(),
    tiles = new Batch()
  terraces(v, porches, tiles)
  roof(v, caps, tiles)
  assert.equal(tiles.count, 0)
  assert.ok(Math.abs(Math.max(...mesh(porches).map((p) => p.y)) - (v.base + 3 * v.floor)) < 0.1)
  assert.ok(mesh(caps).some((p) => Math.abs(p.y - v.top) < 0.001))
})

test('a raised entrance has two descending treads', () => {
  const v = house('122465,101820')
  const trim = new Batch()
  reveals(v, trim)
  const points = mesh(trim)
  for (const drop of [0.09, 0.26]) assert.ok(points.some((p) => Math.abs(p.y - v.base + drop) < 0.001))
})

test('the surveyed gate approach selects the actual ground-floor doorway', () => {
  for (const [key, side] of Object.entries(approaches)) {
    const v = house(key)
    assert.equal(v.entry.id, side, key)
    assert.ok(v.sides.includes(v.entry))
    const rooms = new Batch()
    elevations(v, rooms, new Batch())
    const g = rooms.build()
    const pos = g.getAttribute('position')
    const uv = g.getAttribute('uv')
    const { x, z, ux, uz, w } = v.entry
    let doors = 0
    for (let i = 0; i < uv.count; i += 4) {
      if (uv.getY(i) >= 32 * 16 || uv.getY(i) % 16 !== 0) continue
      const dx = pos.getX(i) - x,
        dz = pos.getZ(i) - z
      assert.ok(Math.abs(dx * uz - dz * ux) < 0.001, key)
      const along = dx * ux + dz * uz
      assert.ok(along > -0.001 && along < w, key)
      doors++
    }
    assert.equal(doors, 1, key)
  }
})

test('upper openings clear the pitched wings, including a split second floor', () => {
  for (const [key, indices] of Object.entries(wings)) {
    const v = house(key)
    const tiers = v.tiers!
    assert.deepEqual(
      tiers.flatMap((t, i) => (t.tiled ? [i] : [])),
      indices,
      key,
    )
    const rooms = new Batch(),
      caps = new Batch(),
      tiles = new Batch()
    elevations(v, rooms, new Batch())
    roof(v, caps, tiles)
    mesh(tiles)
    const g = rooms.build()
    const pos = g.getAttribute('position')
    const uv = g.getAttribute('uv')
    for (const i of indices) {
      const lower = tiers[i]
      const ledge = v.base + v.floor * (lower.start + lower.count)
      const ridge = ledge + 0.215 * 3.85 + 0.067
      for (let j = 0; j < uv.count; j += 4) {
        if (Math.abs(pos.getY(j) - ledge) > 0.001) continue
        const row = uv.getY(j),
          span = uv.getX(j + 1) - uv.getX(j)
        assert.ok(row < 16 * 16 && row % 16 === 1 && Math.floor(row / 16) % 4 >= 2, key)
        assert.ok(uv.getX(j) === 0 && span <= 3 && uv.getY(j + 2) - row <= 2, key)
        assert.ok(ledge + 0.323 * v.floor - 0.05 > ridge, key)
      }
    }
  }
})

test('each pitched roof faces upwards after conversion to map-scale Float32 coordinates', () => {
  const tri = new Triangle(),
    normal = new Vector3()
  for (const { villa, key } of sites) {
    const tiles = new Batch()
    roof(villa, new Batch(), tiles)
    if (!tiles.count) continue
    const g = tiles.build()
    const pos = g.getAttribute('position')
    const ix = g.getIndex()!
    for (let i = 0; i < ix.count; i += 3) {
      tri.setFromAttributeAndIndices(pos, ix.getX(i), ix.getX(i + 1), ix.getX(i + 2))
      assert.ok(tri.getNormal(normal).y > 0, key)
    }
  }
})
