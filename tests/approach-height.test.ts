import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { contactHeight } from '../src/azahar/floor.ts'
import { contact } from '../src/car/suspension.ts'
import { tyreSurface } from '../src/effects/tracks.ts'
import { alameda } from '../src/estates/alameda.ts'
import { approachHeight } from '../src/estates/approach-height.ts'
import { apronRows, driveLip } from '../src/estates/apron.ts'
import { azulejos } from '../src/estates/azulejos.ts'
import { Work } from '../src/estates/finishes.ts'
import { entrance } from '../src/estates/gates.ts'
import { at, layout } from '../src/estates/layout.ts'
import { heading, mix } from '../src/math.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const plots = layout([])
const work = new Work()
alameda(streets, work, false)
azulejos(streets, work, false)
const drives = [-1042.42, -1395.4, -1378.435].map((x) => {
  const { gate, style } = plots.find((p) => p.gate?.x === x)!
  assert.ok(gate)
  const apron = new Work()
  entrance(streets, gate, style, apron, false)
  return { gate, lip: driveLip(streets, gate, style), mesh: new Mesh(apron.build()) }
})
const paving = new Mesh(work.build())
// Cast below the gate hardware and above the actual paving.
const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 0.08)
const hit = { kind: 0 }

function check(x: number, z: number, mesh: Mesh, join = false) {
  const base = streets.surface(x, z)
  ray.ray.origin.set(x, base + 0.08, z)
  const top = ray.intersectObject(mesh)[0] ?? (join && ray.intersectObject(paving)[0])
  assert.ok(top, `missing paving at ${x},${z}`)
  const y = contactHeight(streets, x, z)
  assert.ok(Math.abs(y - top.point.y) < 0.0001, `contact differs from mesh at ${x},${z}`)
  assert.equal(tyreSurface(streets, x, z, hit), y)
  assert.equal(hit.kind, 5)
  return top.point.y - base
}

function outside(x: number, z: number) {
  const actual = { kind: 0 }
  const base = streets.index!.sample(x, z, actual)
  assert.equal(approachHeight(streets, x, z), undefined)
  assert.equal(contactHeight(streets, x, z), base)
  assert.equal(tyreSurface(streets, x, z, hit), base)
  assert.equal(hit.kind, actual.kind)
}

test('all three aprons clear the pavement, with a low lip across the entire mouth', (t) => {
  for (const { gate: g, lip, mesh } of drives) {
    const extent = g.span - 0.15
    const width = g.half - (g.open ? g.post / 2 : 0) - 0.07
    let low = Infinity,
      high = 0
    for (let j = -40; j <= 40; j++) {
      const u = j / 40.1
      const [a, , b] = at(g, u * extent, 0, lip + 0.001)
      outside(a, b)
      for (let i = 0; i <= 12; i++) {
        const d = mix(lip - 0.001, -g.inset + 0.001, i / 12)
        const [x, , z] = at(g, u * mix(extent, width, i / 12), 0, d)
        const gap = check(x, z, mesh)
        low = Math.min(low, gap)
        if (!i) high = Math.max(high, gap)
      }
    }
    assert.ok(low > 0.004 && high < 0.025)
    t.diagnostic(
      `${g.x} minimum clearance ${(low * 1000).toFixed(2)} mm, highest lip ${(high * 1000).toFixed(2)} mm`,
    )
  }
})

test('both tyre lines cross the jamb and driveway joins in either direction', () => {
  for (const { gate: g, lip, mesh } of drives) {
    for (const sign of [-1, 1]) {
      for (let i = -40; i <= 40; i++) {
        const d = mix(lip + 0.15, -g.inset - 0.6, (40 + sign * i) / 80)
        for (const u of [-0.76, 0, 0.76]) {
          const [x, , z] = at(g, u, 0, d)
          if (d > lip) outside(x, z)
          else check(x, z, mesh, true)
        }
      }
      if (g.open) continue
      const rows: number[][] = []
      apronRows(g, (d, w) => rows.push([d, w]))
      const edge = g === drives[1].gate ? -1 : 1
      for (let j = 1; j <= 2; j++) {
        const [d, w] = rows[j]
        for (let i = -20; i <= 20; i++) {
          const [x, , z] = at(g, edge * ((w + rows[j - 1][1]) / 2 + sign * i * 0.02), 0, (d + rows[j - 1][0]) / 2)
          if (i) check(x, z, mesh, true)
          else {
            // The two Float32 strips round independently at the join. Ray
            // probe each side 0.2 mm away and verify contact on the line.
            const a = check(x + 0.0002 * g.ux, z + 0.0002 * g.uz, mesh, true)
            const b = check(x - 0.0002 * g.ux, z - 0.0002 * g.uz, mesh, true)
            assert.ok(Math.abs(a - b) < 0.0001)
            assert.ok(Math.abs(contactHeight(streets, x, z) - streets.surface(x, z) - a) < 0.0001)
          }
        }
      }
    }
  }
})

test('both Alameda arms and the Calle 16 link support all four contact patches', () => {
  for (const [x, z, dx, dz] of [
    [-1033.3, 1501.8, 5, 3],
    [-1033.75, 1527.8, -5, 3],
    [-1003.44, 1534.1, 3, 4],
    [-1394.12, 1013.69, 0.6, 0.8],
  ]) {
    for (const sign of [-1, 1]) {
      const yaw = heading(sign * dx, sign * dz),
        s = Math.sin(yaw),
        c = Math.cos(yaw)
      const wheels = contact(streets, { x, z, yaw })
      for (const [i, key] of (['fl', 'fr', 'bl', 'br'] as const).entries()) {
        const u = i % 2 ? 0.76 : -0.76,
          d = i < 2 ? 1.3 : -1.31
        const a = x - s * d + c * u,
          b = z - c * d - s * u
        assert.ok(Math.abs(check(a, b, paving) - 0.044) < 0.009)
        assert.equal(wheels[key], tyreSurface(streets, a, b))
      }
    }
  }
  // Keep the central tree bed, both planting islands and unrelated pavement untouched.
  outside(-1022.84, 1535.64)
  outside(-1392.627, 1012.534)
  outside(-1386.095, 1020.548)
  outside(-1047.14, 1494.59)
})
