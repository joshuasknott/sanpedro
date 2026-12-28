import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshLambertMaterial, Raycaster, Texture, Triangle, Vector3 } from 'three'
import { lampUV } from '../src/world/windows.ts'
import { inArcadaPath } from '../src/arcada/paths.ts'
import { landingHeight } from '../src/arcada/steps.ts'
import { contactHeight } from '../src/azahar/floor.ts'
import { urbanLayout } from '../src/urban/layout.ts'
import { createArcada, isArcada } from '../src/arcada/index.ts'
import { third, fourth } from '../src/arcada/plates.ts'
import { inside } from '../src/math.ts'
import { at, walls } from '../src/villas/plan.ts'
import { Collision } from '../src/game/collision.ts'
import { adelfasHedges, adelfasSolids } from '../src/trees/adelfas.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const wings = streets.data.buildings.filter(isArcada)
const b = wings.find((b) => b[2] === -1525.13)!
const north = wings.find((b) => b[2] === -1558.8)!
const northRing = walls(north.slice(2), 7)
const northBase = Math.max(...northRing.map((s) => streets.height(s.x, s.z))) + 0.02
const southOutline = b.slice(2)
const ring = walls(southOutline, 7)
const high = Math.max(...ring.map((s) => streets.height(s.x, s.z)))
const material = () => new MeshLambertMaterial({ side: DoubleSide, map: new Texture() })
const facades = material(),
  stone = material(),
  flat = material()
const { root, solids, update } = createArcada({ streets }, { facades, stone, flat })
const [shell, glass, trim] = root.children as Mesh[]

test('walkers and cars hit the six planted screens, with the Calle 17 approach kept clear', () => {
  const collision = new Collision(streets)
  const hedge = adelfasSolids()
  assert.ok(hedge.length > 300 && hedge.length < 480)
  assert.deepEqual(solids.slice(0, hedge.length), hedge)
  collision.add(solids)
  for (const p of adelfasHedges()) {
    for (const r of [0.31, 0.91]) assert.ok(collision.test(p.x, p.z, r, false))
  }
  assert.ok(collision.test(-1428.1, 798.5, 0.31, false))
  for (const r of [0.31, 0.91]) {
    let touches = 0
    for (let k = 0; k <= 160; k++) if (collision.test(-1432 - 0.05 * k, 834 - 0.025 * k, r, false)) touches++
    assert.ok(touches >= 19)
  }
  for (let i = 0; i <= 100; i++) {
    assert.ok(!collision.test(-1424 - 0.1 * i, 782.62, 0.31, false))
  }
})

test('each of the sixteen front doors has hall glass, a lit fascia, downlight and fading spill on its stairs', () => {
  const door = glass.geometry.attributes.uv
  let halls = 0
  for (let i = 0; i < door.count; i += 4) if (door.getY(i) === 36 * 16) halls++
  assert.equal(halls, 16)

  // The detail batch also contains triangles. Only the lamp and
  // tread quads reserve four consecutive vertices at lampUV.
  const { uv } = trim.geometry.attributes
  let top = 0,
    lights = 0,
    down = 0
  for (let i = 0; i < uv.count; i++) {
    if (uv.getX(i) !== lampUV) continue
    for (let j = 1; j < 4; j++) assert.equal(uv.getX(i + j), lampUV)
    const front = uv.getY(i),
      back = uv.getY(i + 2)
    assert.equal(front, uv.getY(i + 1))
    assert.equal(back, uv.getY(i + 3))
    if (Math.abs(front - 0.74) < 0.001) lights++
    else if (Math.abs(front - 1.16) < 0.001) down++
    else {
      assert.ok(back > front && front > 0 && back <= 0.191)
      if (Math.abs(back - 0.19) < 0.001) top++
    }
    i += 3
  }
  assert.deepEqual([lights, down, top], [16, 16, 16])
})

test('both wings share three batches and keep the original collision rings', () => {
  assert.equal(wings.length, 2)
  assert.deepEqual([b[0], north[0]], [3, 4])
  assert.ok(!isArcada(streets.data.buildings.find((a) => a[2] === -1501.08 && a[3] === 763.11)!))
  assert.ok(solids.length > 0)
  assert.equal(root.children.length, 3)
  assert.equal(shell.material, stone)
  assert.equal(glass.material, facades)
  assert.equal(trim.material, flat)
  update(-1462, 905, 0, 300, false, 100)
  assert.ok(root.visible && trim.visible)
  update(-1462, 1080, 1, 300, true, 100)
  assert.ok(root.visible && !trim.visible)
  update(0, 0, 2, 300, true, 100)
  assert.ok(!root.visible)
  update(-1462, 905, 3, 300, false, 100)
})

test('the flat roof has eight separated volumes above an open terrace and stays under the camera limit', () => {
  // Interior probes in the surveyed high rooms and the intervening roof gardens.
  const tops = [
    [-1518.8, 876.6],
    [-1505, 869.9],
    [-1491.4, 864.6],
    [-1478, 859.4],
    [-1466.9, 850.6],
    [-1460.4, 837.4],
    [-1453.6, 824.2],
    [-1445.4, 811.1],
  ]
  const gaps = [
    [-1511.3, 873.5],
    [-1497.9, 868.1],
    [-1484.4, 862.8],
    [-1471.4, 856.5],
    [-1462.9, 844.3],
    [-1456, 831.3],
    [-1449.3, 818],
  ]
  for (const p of [...tops, ...gaps]) {
    const ray = new Raycaster(new Vector3(p[0], high + 14, p[1]), new Vector3(0, -1, 0))
    const hits = ray.intersectObject(shell)
    const roofAt = (h: number) =>
      hits.some((hit) => hit.face!.normal.y > 0.99 && Math.abs(hit.point.y - high - h) < 0.02)
    assert.ok(hits.every((hit) => hit.point.y < high + 10.1))
    assert.ok(roofAt(6.14))
    assert.equal(roofAt(9.2), tops.includes(p))
  }
})

test('both wings stay below the camera limit with bounded, non-degenerate detail', () => {
  let triangles = 0
  const t = new Triangle()
  for (const mesh of [shell, glass, trim]) {
    const g = mesh.geometry,
      index = g.index!,
      p = g.attributes.position
    g.computeBoundingBox()
    assert.ok(g.boundingBox!.max.y < northBase + 13.1)
    for (let i = 0; i < index.count; i += 3) {
      t.setFromAttributeAndIndices(p, index.getX(i), index.getX(i + 1), index.getX(i + 2))
      assert.ok(t.getArea() > 1e-6)
      triangles++
    }
  }
  assert.ok(triangles < 27500)
  assert.ok((shell.geometry.index!.count + glass.geometry.index!.count) / 3 < 17500)
})

test('all sixteen loggias have recessed room glass behind waist-high guards, visible from the cleared plot', () => {
  const pos = glass.geometry.attributes.position
  const attrs = glass.geometry.attributes
  assert.equal(attrs.roomAddress.count, pos.count)
  assert.equal(attrs.wallRise.count, pos.count)
  const eye = new Vector3(-1466.06, 27.659, 932.62)
  const seen = [0, 0, 0]
  for (let i = 0; i < pos.count; i += 4) {
    const a = new Vector3().fromBufferAttribute(pos, i)
    const c = new Vector3().fromBufferAttribute(pos, i + 2)
    const n = new Vector3().fromBufferAttribute(attrs.normal, i)
    if (n.x < 0.45 || n.z < 0.5 || !inside(a.x, a.z, southOutline)) continue
    assert.ok(attrs.uv.getY(i) >= 32 * 16 && attrs.uv.getY(i) < 36 * 16)
    // Some centres fall behind a mullion, railing or partly lowered blind.
    for (const f of [0.68, 0.4, 0.78, 0.23]) {
      const pt = a.clone().lerp(c, f)
      const d = eye.distanceTo(pt)
      const hit = new Raycaster(eye, pt.sub(eye).normalize(), 0, d + 0.01).intersectObjects([shell, glass, trim])[0]
      if (hit?.object === glass && Math.abs(hit.distance - d) < 0.01) {
        seen[Math.floor((a.y - high) / 3.06)]++
        break
      }
    }
  }
  assert.ok(seen[0] >= 10 && seen[1] >= 10 && seen[2] >= 3, String(seen))
  let bay = 0
  for (const s of ring) {
    if (s.id < 8 || s.id > 64 || s.id % 4) continue
    const count = s.id === 36 ? 2 : 1
    for (let j = 0; j < count; j++) {
      const u = (s.w * (j + 0.5)) / count + (bay++ % 2 ? 0.99 : -0.99)
      const cast = (h: number) =>
        new Raycaster(
          new Vector3(...at(s, u, high + 0.02 + 3.06 + h, 0.5)),
          new Vector3(s.uz, 0, -s.ux),
          0,
          3,
        ).intersectObjects([glass, shell, trim])[0]
      const pane = cast(0.89)
      assert.ok(pane?.object === glass, 'expected a recessed slider on bay ' + bay)
      assert.ok(Math.abs(pane.distance - 2.556) < 0.005)
      assert.ok(Math.abs(cast(0.55).distance - 0.5) < 0.005)
    }
  }
  assert.equal(bay, 16)
})

test('five triangular north light wells reach the first slab and the entrance steps back twice', () => {
  const down = (x: number, z: number) =>
    new Raycaster(new Vector3(x, 46, z), new Vector3(0, -1, 0)).intersectObject(shell)
  for (const [x, z] of [
    [-1557.74, 875.74],
    [-1555.71, 840.66],
    [-1535.5, 811.16],
    [-1503.77, 796.92],
    [-1473.36, 781.25],
  ]) {
    const hits = down(x, z)
    assert.equal(hits.length, 1)
    assert.ok(Math.abs(hits[0].point.y - northBase - 3.06) < 0.01)
    assert.ok(hits[0].face!.normal.y > 0.99)
  }
  const end = northRing.find((s) => s.id === 112)!
  for (const [depth, storeys] of [
    [0.55, 2],
    [2.1, 3],
    [4, 4],
  ]) {
    const [x, , z] = at(end, 4, 0, -depth)
    // Awnings can shade a deck, so select the highest horizontal slab.
    const first = down(x, z).find((hit) => hit.face!.normal.y > 0.99)
    assert.ok(first && Math.abs(first.point.y - northBase - 3.06 * storeys) < 0.01)
  }
})

test('Calle 17 sees recessed sliders and stepped parapets across four storeys', () => {
  const eye = new Vector3(-1421.5, 28.362, 784.4)
  const rows = [northRing, northRing, walls(third, 7), walls(fourth, 7)]
  update(eye.x, eye.z, 0, 120, false, 24)
  assert.ok(root.visible && trim.visible)
  for (const [level, row] of rows.entries()) {
    const s = row.find((s) => s.id === [112, 112, 100, 76][level])!
    const y = northBase + level * 3.06
    let visible = 0
    // Clear the centre rail posts when probing the panes.
    for (const u of [s.w * 0.25 + 0.11, s.w * 0.75 + 0.11]) {
      const normal = (h: number) =>
        new Raycaster(new Vector3(...at(s, u, y + h, 3)), new Vector3(s.uz, 0, -s.ux), 0, 6).intersectObjects([
          shell,
          glass,
          trim,
        ])[0]
      const pane = normal(0.89)
      assert.ok(pane?.object === glass, 'expected a slider on floor ' + level)
      assert.ok(Math.abs(pane.distance - (level < 2 ? 4.917 : 4.247)) < 0.005)
      if (level) {
        const guard = normal(0.52)
        assert.ok(guard?.object === shell)
        assert.ok(Math.abs(guard.distance - (level === 1 ? 3 : 1.5)) < 0.18)
      }
      for (const h of [0.9, 1.45, 1.9, 2.25]) {
        const target = pane.point.clone().setY(y + h)
        const d = eye.distanceTo(target)
        const first = new Raycaster(eye, target.sub(eye).normalize(), 0, d + 0.01).intersectObjects([
          shell,
          glass,
          trim,
        ])[0]
        if (first?.object === glass && Math.abs(first.distance - d) < 0.01) {
          visible++
          break
        }
      }
    }
    assert.ok(visible >= 1, 'no entrance glazing visible on floor ' + level)
  }
})

test('both wings have continuous visible steps to all sixteen ground-level entrances', () => {
  const approaches = [
    {
      sides: ring,
      doors: [
        [92, 0.5],
        [104, 0.5],
        [116, 0.5],
        [124, 0.6],
        [136, 0.8],
        [148, 0.8],
        [160, 0.8],
        [168, 0.8],
      ],
    },
    {
      sides: northRing,
      doors: [
        [140, 0.75],
        [148, 0.75],
        [156, 0.625],
        [164, 0.75],
        [176, 0.5],
        [192, 0.625],
        [194, 0.5],
        [204, 0.75],
      ],
    },
  ]
  const collision = new Collision(streets)
  collision.add(solids)
  for (const { sides, doors } of approaches)
    for (const [id, fraction] of doors) {
      const s = sides.find((q) => q.id === id)!
      const u = s.w * fraction
      let top = 0,
        previous = 0,
        count = 0
      // Stop just outside the player's collision radius. Sample the actual
      // mesh, including its outboard edges, and the rig's foot contacts.
      for (let i = 0; i <= 46; i++) {
        const d = 1.733 - 0.03 * i
        const [x, , z] = at(s, u, 0, d)
        const level = landingHeight(streets, x, z)
        assert.equal(!!collision.test(x, z, 0.31, false), false, 'approach ' + id + ' at ' + d)
        if (level === undefined) {
          assert.equal(count, 0)
          assert.ok(inArcadaPath(x, z))
          previous = streets.surface(x, z) + 0.006
          continue
        }
        if (level !== top) {
          const rise = level - previous
          assert.ok(rise > 0.027 && rise < 0.18, 'step ' + id + ' rise ' + rise)
          previous = top = level
          count++
          for (const offset of [-0.71, 0, 0.71]) {
            const [a, , b] = at(s, u + offset, 0, d)
            const point = new Vector3(a, level + 0.25, b)
            const ray = new Raycaster(point, new Vector3(0, -1, 0), 0, 0.4)
            const hit = ray.intersectObject(trim)[0]
            assert.ok(hit && Math.abs(hit.point.y - level) < 0.0001, 'edge ' + id + ' at ' + d)
            assert.equal(contactHeight(streets, a, b), level)
          }
        }
      }
      assert.ok(count > 0 && count <= 4)
      const door = new Raycaster(new Vector3(...at(s, u - 0.31, top + 1.4, 1.8)), new Vector3(s.uz, 0, -s.ux), 0, 2)
      assert.equal(door.intersectObjects([shell, glass, trim])[0]?.object === glass, true, 'glass door ' + id)
    }
})

test('every ground floor loggia gives the collision perimeter a visible garden parapet', () => {
  let guards = 0
  for (const sides of [ring, northRing]) {
    const south = sides === ring
    const y = south ? high + 0.02 : northBase
    for (const s of sides) {
      if (south ? s.id < 8 || s.id > 64 || s.id % 4 : s.id > 112 || s.ux <= 0.35 || s.uz >= -0.39 || s.w <= 4.45)
        continue
      const n = south ? (s.id === 36 ? 2 : 1) : s.bays
      for (let i = 0; i < n; i++) {
        for (const f of [0.15, 0.5, 0.85]) {
          const u = (s.w * (i + f)) / n
          const r = new Raycaster(new Vector3(...at(s, u, y + 0.29, 0.47)), new Vector3(s.uz, 0, -s.ux), 0, 0.6)
          const hit = r.intersectObject(shell)[0]
          assert.ok(hit && Math.abs(hit.distance - 0.482) < 0.001, 'low wall ' + s.id)
        }
        guards++
      }
    }
  }
  assert.equal(guards, 39)
})

test('the relocated Calle 17 light leaves the diagonal walkway clear of its base', () => {
  const { sites, solids } = urbanLayout(streets)
  const here = sites.filter((p) => Math.hypot(p.x + 1426.42, p.z - 782.65) < 14 && p.kind === 'villa')
  assert.equal(here.length, 1)
  assert.ok(!inArcadaPath(here[0].x, here[0].z, 0.48))
  for (let i = 0; i <= 80; i++) {
    const x = -1424.88 - i * 0.045,
      z = 782.3 + i * 0.021
    assert.ok(!solids.some((p) => Math.hypot(p.x - x, p.z - z) < 0.31 + p.r))
  }
})
