import assert from 'node:assert/strict'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { type BufferGeometry, type Mesh, type MeshLambertMaterial, Raycaster, Texture, Vector3 } from 'three'
import { gardenDoor } from '../src/arcada/balcony.ts'
import { createArcadaPaths, inArcadaPath } from '../src/arcada/paths.ts'
import { nursery, STEP, STRIDE } from '../src/groundcover/sites.ts'
import { adelfasGardens, adelfasHedges } from '../src/trees/adelfas.ts'
import { at, walls } from '../src/villas/plan.ts'
import type { Assets } from '../src/world/assets.ts'
import { data, loadStreets } from './fixture.ts'

const streets = loadStreets()
const ground = new Int16Array(gunzipSync(data('surface.bin')).buffer)
const stone = new Texture()
const assets = {
  streets,
  ground,
  textures: { stone },
  fairways: new Uint8Array(data('fairways.bin')).buffer,
} as Assets
const { root, solids, update } = createArcadaPaths(assets)
const mesh = root.children[0] as Mesh<BufferGeometry, MeshLambertMaterial>
const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))

function paved(x: number, z: number) {
  ray.ray.origin.set(x, 60, z)
  const point = ray.intersectObject(mesh)[0]?.point
  assert.ok(point && Math.abs(point.y - streets.surface(x, z) - 0.006) < 0.0001 && inArcadaPath(x, z), x + ', ' + z)
}

test('the Calle 17 opening connects the lane, landing and pale courtyard', () => {
  for (const [x, z, xx, zz] of [
    [-1426.08, 782.7, -1462.4, 800.27],
    [-1440.16, 782.32, -1433.97, 786.55],
    [-1429.97, 756, -1430.81, 798],
    [-1481.75, 883.36, -1464.95, 877.1],
    [-1534.93, 863.71, -1536.59, 893.43],
    [-1482.61, 840.26, -1495.23, 847.92],
  ]) {
    for (let i = 0; i <= 80; i++) paved(x + ((xx - x) * i) / 80, z + ((zz - z) * i) / 80)
  }
  const north = streets.data.buildings.find((b) => b[2] === -1558.8 && b[3] === 890.79)!
  const entries = walls(north.slice(2), 7).filter((s) => s.id >= 126 && s.ux < -0.45 && s.uz > 0 && s.w > 6)
  assert.equal(entries.length, 8)
  for (const s of entries) {
    const n = Math.round(s.w / 4)
    for (const depth of [0.2, 1.2, 2.2]) {
      const [x, , z] = at(s, (s.w * (Math.floor(n / 2) + 0.5)) / n, 0, depth)
      paved(x, z)
    }
  }
})

test('the pool spur opens onto a flush turning space before the planted loggia', () => {
  const x = -1537.76,
    z = 845.12
  // A clear two-metre disc and an unbroken approach over the brick course.
  for (let i = 0; i < 48; i++) {
    const a = (Math.PI * i) / 24
    for (const r of [0.45, 1]) paved(x + r * Math.cos(a), z + r * Math.sin(a))
    const d = i / 12
    for (const w of [-0.51, 0, 0.51]) paved(x + 0.904 * d - 0.428 * w, z + 0.428 * d + 0.904 * w)
  }
  // Retain the lawn at the flowering shrubs and the low clipped border.
  assert.ok(!inArcadaPath(-1538.52, 842.29, 0.9))
  assert.ok(!inArcadaPath(-1540.6, 844.99, 0.9))
})

test('the south walk returns to the court and the service paving reaches the east wall', () => {
  for (let i = 0; i <= 48; i++) {
    const f = i / 48
    for (const off of [-0.5, 0, 0.5]) {
      paved(-1536.64 + off, 893 + f * 1.43)
      paved(-1536.64 - f * 5.25, 894.43 + off)
    }
  }
  const south = streets.data.buildings.find((b) => b[2] === -1525.13 && b[3] === 882.49)!
  const end = walls(south.slice(2), 7).find((s) => s.id === 70)!
  for (const u of [1, 3, 4.8])
    for (const depth of [0.01, 0.75, 1.5, 1.65]) {
      const [x, , z] = at(end, u, 0, depth)
      paved(x, z)
      assert.ok(!streets.inBuilding(x, z))
    }
})

test('one stone batch follows the soil and stops at existing kerbs and buildings', () => {
  assert.equal(root.children.length, 1)
  assert.equal(mesh.material.map, stone)
  assert.ok(!mesh.castShadow && mesh.receiveShadow)
  assert.deepEqual(solids, [])
  update(-1421.5, 784.4, 0, 265)
  assert.ok(root.visible)
  update(0, 0, 0, 265)
  assert.ok(!root.visible)
  const { position: p, normal } = mesh.geometry.attributes
  const index = mesh.geometry.index!
  assert.ok(index.count / 3 < 2100)
  const hit = { kind: 0 }
  let area = 0
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i),
      b = index.getX(i + 1),
      c = index.getX(i + 2)
    const x = (p.getX(a) + p.getX(b) + p.getX(c)) / 3
    const z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3
    const y = (p.getY(a) + p.getY(b) + p.getY(c)) / 3
    const d = (p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a)) - (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a))
    assert.ok(d > 0 && normal.getY(a) > 0.98)
    area += d / 2
    assert.ok(Math.abs(y - streets.index!.sample(x, z, hit) - 0.006) < 0.0001)
    assert.equal(hit.kind, 0)
    assert.ok(inArcadaPath(x, z) && !streets.inBuilding(x, z))
  }
  assert.ok(area > 2730 && area < 2734)
})

test('slots stay open for trees, both pool decks and the garden between the paths', () => {
  for (const [, x, z, width] of adelfasGardens) assert.ok(!inArcadaPath(x, z, width * 0.48))
  for (const p of adelfasHedges()) assert.ok(!inArcadaPath(p.x, p.z, p.depth * 1.13))
  const pools = streets.data.pools.filter((p) => p[0] === -1522.37 || p[0] === -1526.75)
  assert.equal(pools.length, 2)
  for (const p of pools) for (let i = 0; i < p.length; i += 2) assert.ok(!inArcadaPath(p[i], p[i + 1], 2.5))
  const grow = nursery(assets)
  let count = 0
  for (let i = Math.floor(-1571 / STEP); i <= Math.floor(-1424 / STEP); i++)
    for (let j = Math.floor(745 / STEP); j <= Math.floor(911 / STEP); j++) {
      const row = grow(i, j)
      for (let k = 0; k < row.length; k += STRIDE) {
        assert.ok(!inArcadaPath(row[k], row[k + 2], row[k + 7] * 0.72 + 0.025))
        count++
      }
    }
  assert.ok(count > 1000)
})

test('eight southern walks reach the full width of the garden steps without clipping a return', () => {
  const south = streets.data.buildings.find((b) => b[2] === -1525.13 && b[3] === 882.49)!
  const sides = walls(south.slice(2), 7)
  assert.equal(sides.filter((s) => gardenDoor(s) !== undefined).length, 8)
  // Side and its surveyed junction on the garden walk.
  for (const [id, x0, z0] of [
    [92, -1459.3, 805.45],
    [104, -1466.695, 816.79],
    [116, -1475.49, 830.605],
    [124, -1482.215, 840.685],
    [136, -1494.75, 848.44],
    [148, -1508.07, 854.075],
    [160, -1523.78, 860.105],
    [168, -1534.005, 864.855],
  ]) {
    const s = sides.find((side) => side.id === id)!
    const u = gardenDoor(s)
    if (u === undefined) throw new Error('missing garden door on side ' + id)
    for (const d of [0.01, 0.44, 0.88, 1.19])
      for (const off of [-0.74, 0, 0.74]) {
        const [x, , z] = at(s, u + off, 0, d)
        paved(x, z)
        assert.ok(!streets.inBuilding(x, z))
      }
    const [x1, , z1] = at(s, u, 0, 1.2)
    const len = Math.hypot(x1 - x0, z1 - z0)
    for (let i = 0; i <= 40; i++)
      for (const off of [-0.31, 0, 0.31]) {
        const x = x0 + ((x1 - x0) * i) / 40 - ((z1 - z0) * off) / len
        const z = z0 + ((z1 - z0) * i) / 40 + ((x1 - x0) * off) / len
        paved(x, z)
        assert.ok(!streets.inBuilding(x, z))
      }
  }
})
