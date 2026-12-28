import assert from 'node:assert/strict'
import test from 'node:test'
import { Work } from '../src/estates/finishes.ts'
import { fronts, profiles } from '../src/estates/fronts.ts'
import { entrance } from '../src/estates/gates.ts'
import { layout } from '../src/estates/layout.ts'
import { dressNeighbour, gardenTrim, gateTrim } from '../src/estates/neighbours.ts'
import { walls } from '../src/estates/walls.ts'
import { loadStreets } from './fixture.ts'

const selected = new Map([
  [15013, 'pyramids'],
  [14597, 'railings'],
  [49696, 'planter'],
  [50415, 'ochre'],
  [60646, 'fluted'],
  [35976, 'portico'],
  [458, 'courtyard'],
])

const plots = layout([])
// Two street walls belong to the through plot and two more to the
// stepped row. The latter retains its short Calle 5 return. The fifth
// retired segment served a former house on the Calle 9 car park.
const standard = profiles.filter(([key, era], i) => {
  const [, , start, z] = fronts[fronts.length - profiles.length + i]
  if (start === -1428.41 && z === 1708.74) return false
  return !(key === 53967 && era > 0) && !(key === 25579 && start !== -1395)
})
const surveyed = plots.slice(fronts.length - profiles.length)

test('only the seven street elevations receive custom joinery, including their corner returns', () => {
  assert.equal(surveyed.length, standard.length)
  assert.equal(profiles.length - standard.length, 5)
  assert.ok(!plots.some(({ points }) => points[0].x === -1428.41 && points[0].z === 1708.74))
  assert.deepEqual(
    surveyed.filter((_, i) => standard[i][0] === 25579).map((p) => p.points[0]),
    [{ x: -1395, z: 898.5 }],
  )
  assert.ok(plots.slice(0, -standard.length).every((p) => p.style.frontage === undefined))
  const gates = new Set<number>()
  for (const [i, { style, gate }] of surveyed.entries()) {
    const [key, era, , width] = standard[i]
    const expected = era > 0 ? selected.get(key) : undefined
    assert.equal(style.frontage, expected, String(key))
    if (!selected.has(key) && !(key === 30188 && gate)) {
      // A previously unselected key must leave even the random finishes
      // and gate crown intact. This includes the separately built home.
      const original = structuredClone({ style, gate })
      dressNeighbour(key, original.style, original.gate)
      assert.deepEqual(original, { style, gate })
    }
    if (!expected || !gate) continue
    assert.ok(!gates.has(key))
    gates.add(key)
    assert.ok(Math.abs(2 * gate.half - gate.post - width / 10) < 1e-6)
    const copy = { ...gate, x: gate.x + 1, inset: gate.inset + 0.21, height: 0, crown: 1 }
    const expectedGate = { ...copy, height: gate.height, crown: gate.crown }
    dressNeighbour(key, { ...style }, copy)
    assert.deepEqual(copy, expectedGate)
  }
  assert.deepEqual(gates, new Set(selected.keys()))
  assert.ok(profiles.some(([key]) => key === 53967))
})

test('the corner drive opens onto the roundabout clear of the raised Calle 16 zebra', () => {
  const corner = surveyed.filter((_, i) => standard[i][0] === 50415)
  const gate = corner.find((p) => p.gate)?.gate
  assert.ok(gate && Math.hypot(gate.x + 1419.3, gate.z - 902.7) < 1.1)
  const hedge = corner.find((p) => p.points.some(({ z }) => z > 960))
  assert.ok(hedge && !hedge.gate)
  assert.deepEqual(hedge.points, [
    { x: -1441.69, z: 925.33 },
    { x: -1413.1, z: 963.75 },
  ])
})

test('the neighbouring walls and recessed gates fit behind the footway at both detail levels', () => {
  const streets = loadStreets()
  const rim: number[][] = []
  let triangles = 0,
    paired = 0
  for (const [index, plot] of surveyed.entries()) {
    const south = standard[index][0] === 30188 && !!plot.gate
    if (!plot.style.frontage && !south) continue
    if (south) {
      assert.equal(plot.style.base, 'ashlar')
      assert.ok(Math.abs(2 * plot.gate!.half - plot.gate!.post - standard[index][3] / 10) < 1e-6)
    }
    for (const fine of [false, true]) {
      const work = new Work()
      walls(streets, plot, work, fine)
      if (plot.gate) entrance(streets, plot.gate, plot.style, work, fine)
      if (south) paired += work.count
      else triangles += work.count
      const geometry = work.build()
      const p = geometry.getAttribute('position')
      assert.ok(p.count > 0)
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          z = p.getZ(i),
          h = p.getY(i) - streets.height(x, z)
        assert.ok(h > -0.3 && h < 3.8, plot.style.frontage)
        const road = streets.nearest(x, z)
        if (!fine && standard[index][0] === 50415 && plot.gate && road && road.edge < 1.75) {
          // Only the flush edge of the corner apron may meet the footway.
          rim.push([x, p.getY(i), z])
        } else assert.ok(road && road.edge >= 1.75, plot.style.frontage)
      }
      assert.ok(geometry.getAttribute('uv').array.every(Number.isFinite))
      geometry.dispose()
    }
  }
  // Both branches of the pavement should meet the apron all the way
  // around the bend, with no strip of turf or paving over the road.
  rim.sort((a, b) => a[0] - b[0])
  assert.ok(rim.length >= 3 && rim[0][0] < -1422.4 && rim.at(-1)![0] > -1416.12)
  for (let i = 1; i < rim.length; i++) {
    const a = rim[i - 1],
      b = rim[i]
    for (let j = 0; j <= 64; j++) {
      const [x, y, z] = a.map((v, k) => v + ((b[k] - v) * j) / 64)
      const hit = { kind: 0 }
      const lift = y - streets.index!.sample(x, z, hit)
      assert.equal(hit.kind, 5)
      assert.ok(lift > 0.002 && lift < 0.01 && streets.nearest(x, z)!.edge >= 1.6)
      streets.index!.sample(x, z + 0.05, hit)
      assert.equal(hit.kind, 0)
    }
  }
  assert.ok(paired > 0 && paired <= 1578) // Keep the existing budget on the two-drive frontage.
  // The previous generic fronts used roughly 7,800 triangles in total.
  assert.ok(triangles > 0 && triangles <= 7800, String(triangles))
})

test('wall relief follows the grade and the gate rails stay inside the jambs', () => {
  const { style, gate } = surveyed.find((p) => p.style.frontage === 'courtyard' && p.gate)!
  assert.ok(gate)
  // Sweep the long frontage through small changes of bearing. Check in
  // its own frame, so a projection onto either world axis cannot pass.
  for (const angle of [0.82, 0.94, 1.06]) {
    const dx = Math.cos(angle),
      dz = Math.sin(angle)
    const point = (u: number, y: number, d: number): [number, number, number] => [
      u * dx - d * dz,
      y + u * 0.04,
      u * dz + d * dx,
    ]
    const work = new Work()
    gardenTrim(
      work,
      style,
      (y, d) => point(0, y, d),
      (y, d) => point(6, y, d),
      6,
    )
    const geometry = work.build()
    const p = geometry.getAttribute('position')
    let post = false,
      foliage = false
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * dx + p.getZ(i) * dz
      const d = p.getZ(i) * dx - p.getX(i) * dz
      const h = p.getY(i) - u * 0.04
      assert.ok(u >= -0.001 && u <= 6.001 && d >= -0.77 && d <= 0.196)
      if (d > 0.185 && h > 1.5 && h < style.height) post = true
      if (d < 0 && h > style.height + 0.6) foliage = true
    }
    assert.ok(post && foliage)
    geometry.dispose()
  }
  const work = new Work()
  const half = gate.half - gate.post / 2
  gateTrim(work, style, (x, y, z) => [x, y, z], half, gate.height, true)
  const leaves = work.build()
  leaves.computeBoundingBox()
  const { min, max } = leaves.boundingBox!
  assert.ok(min.x > -half && max.x < half && min.y > 0 && max.y < gate.height)
  assert.ok(max.z - min.z > 0.03 && max.z < gate.post / 2)
  leaves.dispose()
})
