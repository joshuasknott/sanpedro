import assert from 'node:assert/strict'
import test from 'node:test'
import { CatmullRomCurve3, Mesh, Raycaster, Triangle, Vector3 } from 'three'
import { alameda, alamedaRings, alamedaSolids } from '../src/estates/alameda.ts'
import { Work } from '../src/estates/finishes.ts'
import { apronRows } from '../src/estates/apron.ts'
import { at, layout, type Solid } from '../src/estates/layout.ts'
import { pools } from '../src/estates/pools.ts'
import { Collision } from '../src/game/collision.ts'
import { edges, inside } from '../src/math.ts'
import { plantings } from '../src/trees/planting.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const main = new Work(),
  fine = new Work()
alameda(streets, main, false)
alameda(streets, fine, true)
const triangles = main.count + fine.count
const court = new Mesh(main.build())
const paved = (x: number, z: number) => alamedaRings.some((r) => inside(x, z, r))
function rise(x: number, z: number) {
  const hit = new Raycaster(new Vector3(x, 30, z), new Vector3(0, -1, 0)).intersectObject(court)[0]
  return hit?.point.y - streets.surface(x, z)
}

test('Calle 13 paving fits the graded ground and both masks up to the villa returns', () => {
  assert.ok(triangles < 1800)
  const points = court.geometry.getAttribute('position'),
    ids = court.geometry.getIndex()!.array
  let area = 0,
    target = 0
  for (const ring of alamedaRings) edges(ring, (x, z, u, v) => (target += (z * u - x * v) / 2))
  assert.ok(Math.abs(target - 597.25) < 0.1)
  for (let i = 0; i < ids.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(points, ids[i + k]))
    const t = new Triangle(a, b, c),
      n = t.getNormal(new Vector3())
    assert.ok(t.getArea() > 1e-6 && n.y >= 0)
    if (n.y < 0.01) continue
    const center = t.getMidpoint(new Vector3())
    if (center.y - streets.surface(center.x, center.z) > 0.2) continue
    assert.ok(n.y > 0.997 && paved(center.x, center.z) && !streets.inBuilding(center.x, center.z))
    area += t.getArea() * n.y
    for (const { x, y, z } of [center, a.clone().lerp(b, 0.5), b.clone().lerp(c, 0.5), c.clone().lerp(a, 0.5)]) {
      assert.ok(Math.abs(y - streets.surface(x, z) - 0.044) < 0.009)
    }
  }
  assert.ok(Math.abs(area - target) < 0.01)
  const villa = streets.data.buildings.find((b) => b[2] === -1039.85 && b[3] === 1545.8)!
  for (let i = 14; i <= 36; i += 2) {
    assert.ok(
      alamedaRings.some((r) => r.some((x, j) => j % 2 === 0 && x === villa[i] && r[j + 1] === villa[i + 1])),
    )
  }
  assert.ok(alamedaSolids.length > 0)
  for (const { x, z } of alamedaSolids) assert.ok(Math.abs(rise(x, z) - 0.384) < 0.01)
  assert.ok(!paved(-1022.84, 1535.64) && Number.isNaN(rise(-1022.84, 1535.64)))
})

test('car clearance from the gate to both ends of the court and pedestrian access along the entrance', () => {
  const solids: Solid[] = []
  const gate = layout(solids).find(({ gate }) => gate?.x === -1042.42 && gate.z === 1497.05)?.gate
  assert.ok(gate?.open)
  const joins: number[][] = []
  apronRows(gate, (d, w) => joins.push([d, w]))
  assert.equal(joins.length, 1)
  const [[depth, half]] = joins
  const ring = alamedaRings[0]
  for (const sign of [1, -1]) {
    const [x, , z] = at(gate, sign * half, 0, depth)
    const j = sign > 0 ? 0 : ring.length - 2
    assert.ok(Math.hypot(ring[j] - x, ring[j + 1] - z) < 0.0001)
  }
  pools(streets, solids)
  const collision = new Collision(streets)
  collision.add(solids)
  collision.add(alamedaSolids)
  collision.add(plantings(streets).solids)
  // Sample the centreline and both tyre margins at low-speed steering lock.
  const approach = [
    [-1042.42, 1497.05],
    [-1038.9, 1499.2],
    [-1033.3, 1501.8],
    [-1029.5, 1504.6],
    [-1026.9, 1508.1],
    [-1025.27, 1512.3],
  ]
  const turns = [
    [
      [-1025.18, 1516.4],
      [-1026, 1520.2],
      [-1028.7, 1524.1],
      [-1033.75, 1527.8],
    ],
    [
      [-1024.1, 1517.28],
      [-1021, 1521.12],
      [-1016.5, 1522.98],
      [-1012.6, 1524.12],
      [-1009.5, 1526.2],
      [-1007.1, 1529.9],
      [-1003.44, 1534.1],
    ],
  ]
  for (const turn of turns) {
    const line = new CatmullRomCurve3([...approach, ...turn].map(([x, z]) => new Vector3(x, 0, z)))
    let last = line.getTangentAt(0)
    for (let i = 0; i <= 240; i++) {
      const { x, z } = line.getPointAt(i / 240),
        dir = line.getTangentAt(i / 240)
      assert.ok((last.angleTo(dir) * 240) / line.getLength() < 0.24)
      last = dir
      assert.ok(!collision.touch({ x, z, yaw: Math.atan2(-dir.x, -dir.z) }), `blocked at ${x}, ${z}`)
      if (i === 0) continue
      for (const d of [-1.15, 0, 1.15]) {
        const u = x + dir.z * d,
          v = z - dir.x * d
        assert.ok(paved(u, v) && Math.abs(rise(u, v) - 0.044) < 0.009)
      }
    }
  }
  for (let i = 0; i <= 30; i++) {
    const x = -1028.2 - (7 * i) / 30 - 0.24,
      z = 1532.7 + (2.55 * i) / 30 - 0.66
    assert.ok(!collision.test(x, z, 0.31) && rise(x, z) > 0.03)
  }
})
