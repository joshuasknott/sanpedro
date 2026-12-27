import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, Matrix4, Mesh, Texture } from 'three'
import { edges } from '../src/math.ts'
import { gardenEdges } from '../src/playa/gardenSite.ts'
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
