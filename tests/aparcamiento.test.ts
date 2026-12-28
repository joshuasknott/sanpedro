import assert from 'node:assert/strict'
import test from 'node:test'
import { Ray, Vector3 } from 'three'
import { edges, inside, mix } from '../src/math.ts'
import { aparcamiento, carPark } from '../src/recent/aparcamiento.ts'
import { Batch } from '../src/world/batch.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const m = { shell: new Batch(), glass: new Batch(), fine: new Batch() }
const solids: { x: number; z: number; r: number }[] = []
aparcamiento(m, streets, solids)
const shell = m.shell.build(),
  fine = m.fine.build()
const triangles: Vector3[][] = []
const ids = shell.index!.array
for (let i = 0; i < ids.length; i += 3) {
  triangles.push([0, 1, 2].map((j) => new Vector3().fromBufferAttribute(shell.attributes.position, ids[i + j])))
}

test('Calle 9 gravel covers the driveable polygon and stays in contact with the rendered ground', () => {
  let area = 0,
    coverage = 0
  edges(carPark, (x, z, a, b) => {
    area += (x * b - z * a) / 2
  })
  assert.ok(area > 1150 && area < 1200)
  for (const [a, b, c] of triangles) {
    if (![a, b, c].every((p) => Math.abs(p.y - streets.surface(p.x, p.z)) < 0.03)) continue
    const centre = a
      .clone()
      .add(b)
      .add(c)
      .multiplyScalar(1 / 3)
    const lift = centre.y - streets.surface(centre.x, centre.z)
    assert.ok(inside(centre.x, centre.z, carPark))
    assert.ok(lift > 0.004 && lift < 0.019)
    const up = b.clone().sub(a).cross(c.clone().sub(a)).y
    assert.ok(up > 0)
    coverage += up / 2
  }
  assert.ok(Math.abs(coverage - area) < 0.015)
  for (const g of [shell, fine]) {
    for (const attr of Object.values(g.attributes)) assert.ok(attr.array.every(Number.isFinite))
  }
  assert.ok(shell.index!.count / 3 <= 2800)
  assert.ok(fine.index!.count / 3 <= 4000)
  assert.equal(m.glass.count, 0)
})

function clearance(x: number, z: number) {
  return Math.min(...solids.map((p) => Math.hypot(x - p.x, z - p.z) - p.r))
}

test('The Calle 9 entrance opens onto the aisle and the two long dividers stop pedestrians', () => {
  const aisle = [
    [-1420.5, 1682],
    [-1424, 1684],
    [-1430, 1690],
    [-1435, 1699],
    [-1456, 1715],
    [-1459, 1717],
  ]
  for (let i = 1; i < aisle.length; i++) {
    const [x, z] = aisle[i - 1],
      [a, b] = aisle[i]
    const length = Math.hypot(a - x, b - z)
    for (let j = 0; j <= 20; j++) {
      const cx = mix(x, a, j / 20),
        cz = mix(z, b, j / 20)
      for (const d of [-1.7, 0, 1.7])
        assert.ok(inside(cx - (d * (b - z)) / length, cz + (d * (a - x)) / length, carPark))
      assert.ok(clearance(cx, cz) > 2)
    }
  }
  assert.ok(inside(-1417.5, 1680.25, carPark))
  assert.ok(!inside(-1422, 1694, carPark))
  for (const [x, z, a, b] of [
    [-1423.89, 1705, -1463.09, 1737.44],
    [-1456.17, 1698.75, -1477.15, 1711.85],
  ]) {
    for (let j = 0; j <= 300; j++) assert.ok(clearance(mix(x, a, j / 300), mix(z, b, j / 300)) < 0.27)
  }
  for (const p of solids) assert.ok(streets.nearest(p.x, p.z, true, true)!.edge > p.r + 1.5)
})

test('Both shelters have clear covered bays and collision at each steel post', () => {
  const ray = new Ray(new Vector3(), new Vector3(0, 1, 0))
  const hit = new Vector3()
  for (const [x, z, a, b, n, d] of [
    [-1466.6, 1713.4, -1449.2, 1702.5, 8, 2.36],
    [-1467.4, 1720.1, -1459.4, 1730.6, 5, 2.26],
  ]) {
    const length = Math.hypot(a - x, b - z),
      dx = (a - x) / length,
      dz = (b - z) / length
    for (let i = 0; i <= n; i++) {
      if (n === 8 ? i % 2 === 0 : [0, 2, 3, 5].includes(i)) {
        for (const t of [-d, d]) assert.ok(clearance(mix(x, a, i / n) - dz * t, mix(z, b, i / n) + dx * t) < 0)
      }
      if (i === n) break
      for (const t of [-2, 0, 2]) {
        const px = mix(x, a, (i + 0.5) / n) - dz * t,
          pz = mix(z, b, (i + 0.5) / n) + dx * t
        assert.ok(inside(px, pz, carPark))
        assert.ok(clearance(px, pz) > 1.08)
        const y = streets.surface(px, pz)
        ray.origin.set(px, y + 0.1, pz)
        let roof = Infinity
        for (const [l, r, s] of triangles) {
          if (ray.intersectTriangle(l, r, s, false, hit)) roof = Math.min(roof, hit.y - y)
        }
        assert.ok(roof > 2.3 && roof < 3.35)
      }
    }
  }
})
