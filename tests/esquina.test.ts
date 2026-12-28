import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Triangle, Vector3 } from 'three'
import { layout, type Solid } from '../src/estates/layout.ts'
import { inside, mix } from '../src/math.ts'
import { esquina, esquinaFront, esquinaPaving } from '../src/recent/esquina.ts'
import plan from '../src/recent/triangulo.json' with { type: 'json' }
import { triangulo } from '../src/recent/triangulo.ts'
import { nearPolygon } from '../src/trees/siting.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const solids: Solid[] = []
const m = { shell: new Batch(), fine: new Batch(), glass: new Batch() }
esquina(m, streets, solids)
const shell = new Mesh(m.shell.build()),
  fine = new Mesh(m.fine.build())

test('corner closes both estate runs without extending over the neighbour divider', () => {
  const existing: Solid[] = []
  const plots = layout(existing)
  assert.ok(
    plots.some(({ points }) =>
      points.some(
        ({ x, z }, i) =>
          x === -1607.75 && z === 1083.77 && points[i + 1]?.x === -1608.28 && points[i + 1]?.z === 1071.71,
      ),
    ),
  )
  const start = existing.find((p) => p.x === -1640.38 && p.z === 1072.11)
  const end = existing.find((p) => p.x === -1608.28 && p.z === 1071.71)
  assert.ok(start && end)
  const chain = [start, ...solids, end]
  for (let i = 1; i < chain.length; i++) {
    const a = chain[i - 1],
      b = chain[i]
    const step = Math.hypot(a.x - b.x, a.z - b.z)
    assert.ok(step > 0.45 && step < a.r + b.r)
  }
  for (const { x, z, r } of solids) {
    assert.ok(streets.nearest(x, z)!.edge - r > 1.85)
    assert.ok(!existing.some((p) => Math.hypot(x - p.x, z - p.z) < 0.45))
  }
  // Check the rendered wall at chest height, including both closed gates.
  for (let i = 0; i < esquinaFront.length - 2; i += 2) {
    const [x, z, bx, bz] = esquinaFront.slice(i, i + 4)
    const out = new Vector3(bz - z, 0, x - bx).normalize()
    const steps = Math.ceil(Math.hypot(bx - x, bz - z) / 0.24)
    for (let j = 1; j < steps; j++) {
      const px = mix(x, bx, j / steps),
        pz = mix(z, bz, j / steps)
      const origin = new Vector3(px, streets.surface(px, pz) + 1.2, pz).add(out)
      const hit = new Raycaster(origin, out.clone().negate(), 0, 1.2).intersectObject(shell)[0]
      assert.ok(hit && hit.distance > 0.73, `missing or projecting wall at ${px},${pz}`)
    }
  }
})

test('both batches stay off the street, transformer and villa footprints', () => {
  assert.equal(m.glass.count, 0)
  assert.ok(shell.geometry.index!.count / 3 < 950)
  assert.ok(fine.geometry.index!.count / 3 < 150)
  const transformer = [
    -1609.536, 1055.987, -1609.619, 1056.349, -1614.392, 1055.257, -1613.695, 1052.228, -1613.383, 1052.292,
    -1608.932, 1053.31,
  ]
  const neighbour = streets.data.buildings.find((b) => b[2] === -1621.85 && b[3] === 1091.9)
  assert.ok(neighbour)
  const excluded = [transformer, neighbour.slice(2), plan.p, plan.pergola, plan.pool]
  // The back of the new public walk abuts the first two walls. It
  // can pass under their coping and the 53 × 48 cm caps at the turns.
  const returns = [esquinaFront.slice(0, 4), esquinaFront.slice(2, 6)]
  const hit = { kind: 0 }
  for (const { geometry } of [shell, fine]) {
    const idx = geometry.index!,
      p = geometry.attributes.position
    const vertex = (i: number) => new Vector3().fromBufferAttribute(p, idx.getX(i))
    for (let i = 0; i < idx.count; i += 3) {
      const t = new Triangle(vertex(i), vertex(i + 1), vertex(i + 2))
      assert.ok(t.getArea() > 0.0001)
      for (const [a, b] of [
        [t.a, t.b],
        [t.b, t.c],
        [t.c, t.a],
      ]) {
        const n = Math.max(1, Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.25))
        for (let j = 0; j < n; j++) {
          const x = mix(a.x, b.x, j / n),
            z = mix(a.z, b.z, j / n)
          streets.index!.sample(x, z, hit)
          const wall = hit.kind === 5 && returns.some((side) => nearPolygon(x, z, side, 0.36))
          assert.ok(hit.kind === 0 || wall, `public surface at ${x},${z}`)
          assert.ok(streets.nearest(x, z)!.edge > 1.65)
          assert.ok(!excluded.some((p) => nearPolygon(x, z, p, 0.2)))
        }
      }
    }
  }
})

test('planting exclusion follows the paved route from both Calle 8 gates to the villa tread', () => {
  function slab(x: number, z: number) {
    assert.ok(inside(x, z, esquinaPaving))
    const ground = streets.surface(x, z)
    const hits = new Raycaster(new Vector3(x, ground + 0.04, z), new Vector3(0, -1, 0), 0, 0.04).intersectObject(
      shell,
    )
    assert.ok(hits.length && hits[0].point.y > ground + 0.01, `missing slab at ${x},${z}`)
    return hits[0].point.y
  }
  const house = { shell: new Batch(), fine: new Batch(), glass: new Batch() }
  triangulo(house, streets)
  const villa = new Mesh(house.shell.build())
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    slab(mix(-1607.86, -1614.93, t), 1060.02)
    slab(mix(-1607.51, -1611, t), 1067.7)
    slab(-1611, mix(1067.7, 1060.02, t))
    const u = (t - 0.5) * 2.66
    const x = -1615.64 + u * 0.904,
      z = 1061.92 + u * 0.429
    const level = slab(x + 0.429 * 0.29, z - 0.904 * 0.29)
    // Probe the villa step 4 cm back from the exposed paving edge.
    const tread = new Raycaster(
      new Vector3(x + 0.429 * 0.25, level + 0.4, z - 0.904 * 0.25),
      new Vector3(0, -1, 0),
      0,
      0.4,
    ).intersectObject(villa)[0]
    assert.ok(tread)
    const rise = tread.point.y - level
    assert.ok(rise > 0.08 && rise < 0.21)
  }
  assert.ok(!inside(-1609.37, 1065, esquinaPaving))
  assert.ok(!inside(-1613, 1064, esquinaPaving))
})
