import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshLambertMaterial, Raycaster, Texture, Triangle, Vector3 } from 'three'
import { createAzotea, isAzotea } from '../src/azotea/index.ts'
import { across, floor, houses } from '../src/azotea/plan.ts'
import { at, type Side } from '../src/villas/plan.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const buildings = streets.data.buildings.filter(isAzotea)
const row = houses(buildings[0].slice(2), streets)
const material = () => new MeshLambertMaterial({ side: DoubleSide, map: new Texture() })
const stone = material(),
  flat = material(),
  facades = material()
const { root, solids, update } = createAzotea({ streets }, { stone, flat, facades })
const [shell, glass, trim] = root.children as Mesh[]
const cast = (s: Side, u: number, y: number, d: number) =>
  new Raycaster(new Vector3(...at(s, u, y, d)), new Vector3(s.uz, 0, -s.ux), 0, 4).intersectObjects(
    root.children,
  )[0]

test('the thirteen houses share one collision ring and three culled batches', () => {
  assert.equal(buildings.length, 1)
  assert.equal(row.length, 13)
  assert.equal(buildings[0][0], 3)
  assert.deepEqual(solids, [])
  assert.equal(root.children.length, 3)
  assert.equal(shell.material, stone)
  assert.equal(glass.material, facades)
  assert.equal(trim.material, flat)
  assert.equal(glass.geometry.attributes.position.count, glass.geometry.attributes.roomAddress.count)
  update(-1413, 901, 0, 220, false, 64)
  assert.ok(root.visible && trim.visible)
  update(-1520, 911, 1, 220, true, 64)
  assert.ok(root.visible && !trim.visible)
  update(0, 0, 2, 220, true, 64)
  assert.ok(!root.visible)
  update(-1413, 901, 3, 220, false, 64)
})

test('each recessed door clears its approach and each garden loggia has a guarded deck above', () => {
  // Approach centres in game metres, from the traffic island to the far return.
  const approaches = [
    [-1387.56, 894.06],
    [-1378.75, 888.93],
    [-1373.92, 880],
    [-1367.15, 874.37],
    [-1360.52, 867.7],
    [-1354.33, 860.29],
    [-1349.74, 851.51],
    [-1344.77, 842.76],
    [-1339.03, 836.63],
    [-1333.22, 833.27],
    [-1319.58, 837.12],
    [-1307.5, 841.53],
    [-1295, 845.88],
  ]
  for (const h of row) {
    const [x, z] = approaches[h.i]
    const [px, , pz] = at(h.street, h.door, 0, 0)
    assert.ok(Math.hypot(px - x, pz - z) < 0.012)
    const grade = streets.surface(px, pz)
    // The threshold should stay clear at both jambs and inside the recess.
    let clearance = Infinity
    for (const du of [-0.59, -0.295, 0, 0.295, 0.59]) {
      for (const d of [0, -0.21, -0.42]) {
        const [sx, , sz] = at(h.street, h.door + du, 0, d)
        const rise = h.base - streets.surface(sx, sz)
        assert.ok(rise >= 0.044 && rise < 0.1, 'sill rise ' + rise + ' at house ' + (h.i + 1))
        clearance = Math.min(clearance, rise)
      }
    }
    assert.ok(Math.abs(clearance - 0.045) < 0.001)
    const door = cast(h.street, h.door, grade + 1.55, 1)
    assert.ok(door?.object === shell && Math.abs(door.distance - 1.398) < 0.005)
    const step = new Raycaster(
      new Vector3(x + h.street.uz * 0.19, grade + 1, z - h.street.ux * 0.19),
      new Vector3(0, -1, 0),
      0,
      1.5,
    ).intersectObject(shell)[0]
    assert.ok(step && Math.abs(step.point.y - h.base) < 0.005)
    const garden = h.lower.find((s) => across(s.ux, s.uz) > 0.9 && s.w > 4.45)!
    const slider = cast(garden, garden.w / 2, h.base + 0.88, 0.65)
    assert.ok(slider?.object === glass && Math.abs(slider.distance - 2.035) < 0.01)
    const parapet = cast(garden, garden.w / 2, h.base + 3.54, 0.65)
    assert.ok(parapet?.object === shell && Math.abs(parapet.distance - 0.65) < 0.005)
    const rail = cast(garden, garden.w / 2, h.base + 4.28, 0.65)
    assert.ok(rail?.object === shell && Math.abs(rail.distance - 0.704) < 0.005)
  }
})

test('party walls close the steps between adjoining floors', () => {
  for (let i = 0; i < row.length - 1; i++) {
    const h = row[i],
      next = row[i + 1]
    const drop = h.base - next.base
    assert.ok(drop > 0 && drop < 0.4)
    // Probe close to both ends and midway along the shared wall, below
    // the higher deck and immediately above it on the narrower upper cut.
    for (const [ring, y] of [
      [h.lower, h.base + floor - drop / 2],
      [h.upper, h.base + floor + 0.05],
    ] as const) {
      const side = ring.find((s) => s.id === -2)!
      for (const u of [0.08, side.w / 2, side.w - 0.08]) {
        // The upper survey can step slightly ahead of the lower one.
        // Limit the probe to the plane of the cut under test.
        const ray = new Raycaster(
          new Vector3(...at(side, u, y, 0.04)),
          new Vector3(side.uz, 0, -side.ux),
          0.039,
          0.041,
        )
        assert.ok(ray.intersectObject(shell).length, 'gap after house ' + (i + 1))
      }
    }
  }
})

test('the two roof pitches follow the graded row and cover the surveyed upper floor', () => {
  const down = (x: number, z: number) =>
    new Raycaster(new Vector3(x, 45, z), new Vector3(0, -1, 0)).intersectObject(shell)[0]
  for (const h of row) {
    const [x, , z] = at(h.street, h.door, 0, 0)
    const heights = [3, 6.1, 8].map((d) => down(x + 0.4909 * d, z + 0.8712 * d).point.y - h.base)
    assert.ok(heights[1] > 9.4 && heights[1] < 9.6)
    assert.ok(heights[0] < 8.35 && heights[2] < 8.8)
    assert.ok(heights[0] > 8 && heights[2] > 8.5)
  }
  const stacks = [
    [-1384.2, 896.24],
    [-1378.57, 892.9],
    [-1373.59, 883.89],
    [-1366.92, 878.32],
    [-1360.56, 871.79],
    [-1354.32, 864.36],
    [-1349.22, 855.29],
    [-1344.41, 846.63],
    [-1338.11, 840.19],
    [-1328.61, 834.75],
    [-1316.12, 839.25],
    [-1304.06, 843.66],
    [-1291.66, 848.07],
  ]
  for (const [i, [x, z]] of stacks.entries()) {
    assert.ok(Math.abs(down(x, z).point.y - row[i].base - 10.26) < 0.015)
  }
  let area = 0,
    total = 0
  const t = new Triangle()
  const n = new Vector3()
  for (const mesh of [shell, glass, trim]) {
    const g = mesh.geometry,
      index = g.index!,
      pos = g.attributes.position
    assert.ok(g.boundingSphere!.radius < 70)
    for (let i = 0; i < index.count; i += 3) {
      t.setFromAttributeAndIndices(pos, index.getX(i), index.getX(i + 1), index.getX(i + 2))
      assert.ok(t.getArea() > 1e-6)
      total++
      if (mesh !== shell) continue
      const ny = t.getNormal(n).y
      if (g.attributes.uv.getX(index.getX(i)) > 1.5) {
        assert.ok(ny > 0.92 && ny < 0.95)
        area += ny * t.getArea()
      }
    }
  }
  assert.ok(Math.abs(area - 1356.6) < 1, String(area))
  assert.ok(total < 19000)
  assert.ok((shell.geometry.index!.count + glass.geometry.index!.count) / 3 < 8500)
})

test('the traffic island has a sight line into the recessed end windows', () => {
  const eye = new Vector3(-1413, 26.55, 901)
  const pos = glass.geometry.attributes.position
  let ground = 0,
    upper = 0
  for (let i = 0; i < pos.count; i += 4) {
    const p = new Vector3().fromBufferAttribute(pos, i).lerp(new Vector3().fromBufferAttribute(pos, i + 2), 0.4)
    if (p.x > -1386) continue
    const ray = new Raycaster(eye, p.clone().sub(eye).normalize(), 0, eye.distanceTo(p) + 0.01)
    const first = ray.intersectObjects(root.children)[0]
    if (first?.object === glass && first.point.distanceTo(p) < 0.01) {
      if (p.y < 28) ground++
      else upper++
    }
  }
  assert.ok(ground && upper >= 2, String([ground, upper]))
})
