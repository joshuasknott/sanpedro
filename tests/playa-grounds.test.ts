import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, Matrix4, Mesh, Texture } from 'three'
import { clamp, edges } from '../src/math.ts'
import { apron, gardenEdges } from '../src/playa/gardenSite.ts'
import { gardenLayout } from '../src/playa/grounds.ts'
import { parkingClearance } from '../src/playa/parkingSite.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const { root, plants, solids, update } = gardenLayout(streets, new Texture(), new Texture())

test('Guadalmina gardens keep the bays, stair approaches and routes clear', () => {
  assert.ok(solids.filter((p) => p.z < 1739 && p.x < -1236).length >= 15)
  const hit = { kind: 0 }
  for (const { x, z, width, kind } of plants) {
    const pad = kind === 'carob' ? width * 0.28 : width * 0.78
    streets.index!.sample(x, z, hit)
    assert.equal(hit.kind, 0)
    assert.ok(!parkingClearance(x, z, pad))
    assert.ok((streets.nearest(x, z)?.edge ?? Infinity) > 2 + pad)
    for (let i = 0; i < 12; i++) {
      const angle = (i * Math.PI) / 6
      assert.ok(!streets.inBuilding(x + (1.6 + pad) * Math.cos(angle), z + (1.6 + pad) * Math.sin(angle)))
    }
  }
  for (const [w, ...line] of gardenEdges) {
    if (!w) continue
    edges(
      line,
      (x, z, a, b) => {
        const dx = a - x,
          dz = b - z,
          d = Math.hypot(dx, dz)
        for (let i = 0; i <= Math.ceil(d * 2); i++) {
          const t = i / Math.ceil(d * 2)
          const u = x + t * dx - (w * 0.5 * dz) / d,
            v = z + t * dz + (w * 0.5 * dx) / d
          for (const trunk of solids) assert.ok(Math.hypot(trunk.x - u, trunk.z - v) > trunk.r + w * 0.5 + 0.45)
        }
      },
      false,
    )
  }
})

test('three grounded batches, with only trunks solid and early paving culling', () => {
  const transform = new Matrix4()
  let triangles = 0
  assert.equal(root.children.length, 3)
  assert.equal(solids.length, plants.filter((p) => p.kind === 'carob').length)
  for (const mesh of root.children) {
    assert.ok(mesh instanceof Mesh)
    const p = mesh.geometry.attributes.position
    triangles += (mesh.geometry.index!.count / 3) * (mesh instanceof InstancedMesh ? mesh.count : 1)
    if (mesh instanceof InstancedMesh) {
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, transform)
        const [x, y, z] = transform.elements.slice(12, 15)
        assert.ok(Math.abs(y - streets.surface(x, z)) < 0.001)
      }
    } else {
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          z = p.getZ(i)
        const h = p.getY(i) - streets.surface(x, z)
        assert.ok(h >= -0.036 && h <= 0.096)
        assert.ok(!parkingClearance(x, z, 0.025))
        assert.ok(!streets.inBuilding(x, z))
      }
    }
  }
  assert.ok(triangles < 30000)
  update(-1275, 1715, 0, 350, false, 77)
  assert.ok(root.visible && root.children.every((m) => m.visible))
  update(-1010, 1738, 0, 350, false, 77)
  assert.ok(root.visible && !root.children.at(-1)!.visible)
  update(0, 0, 0, 350, false, 77)
  assert.ok(!root.visible)
})

test('Calle 10 shade stays inside the white return, clear of the hotel and vehicle entrance', () => {
  const trees = solids.filter((p) => p.x < -1339 && p.z < 1767)
  assert.ok(trees.length >= 4)
  const wall = (x: number, z: number) => (x + 1339.29) * 20.01 + (z - 1744.59) * 23.28
  for (const { x, z, kind, width } of plants) {
    // Keep the parallel lane from Pueblo free even at the edge of the beds.
    const u = x + 1338.19,
      v = z - 1729.68
    const t = clamp((u * 78.57 - v * 69.25) / (78.57 ** 2 + 69.25 ** 2))
    assert.ok(Math.hypot(u - t * 78.57, v + t * 69.25) > 6 + width)
    if (x < -1339 && z < 1767) {
      const pad = kind === 'carob' ? width * 0.28 : width
      assert.ok(wall(x, z) > Math.hypot(20.01, 23.28) * (pad + 0.45))
      assert.ok(z + pad < 1767 && x > -1362.57)
    }
  }
  const route = apron.map(([a, b, c, d]) => [(a + c) / 2, (b + d) / 2])
  for (const [x, z] of route) {
    for (const trunk of [...solids, { x: -1319.2, z: 1750.4, r: 0.17 }])
      assert.ok(Math.hypot(x - trunk.x, z - trunk.z) > 2.05 + trunk.r)
  }
  assert.ok(solids.some((p) => Math.hypot(p.x + 1215, p.z - 1695) < 1 && p.r > 0.42))
})

test('the short turn around the existing carob has no folded paving', () => {
  const path = root.children.find((m) => !(m instanceof InstancedMesh))
  assert.ok(path instanceof Mesh)
  const {
    index,
    attributes: { position: p },
  } = path.geometry
  let area = 0
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i),
      b = index.getX(i + 1),
      c = index.getX(i + 2)
    const x = p.getX(a),
      z = p.getZ(a)
    if (x < -1336 || x > -1315 || z < 1742 || z > 1759) continue
    const signed = (p.getZ(b) - z) * (p.getX(c) - x) - (p.getX(b) - x) * (p.getZ(c) - z)
    assert.ok(signed >= -0.0001)
    area += signed * 0.5
  }
  assert.ok(area > 100)
})
