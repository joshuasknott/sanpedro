import assert from 'node:assert/strict'
import test from 'node:test'
import {
  Scene,
  OrthographicCamera,
  PerspectiveCamera,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Triangle,
  Vector3,
} from 'three'
import { apronCourses, apronFloor } from '../src/estates/apron.ts'
import { Work } from '../src/estates/finishes.ts'
import { galleryDrive } from '../src/estates/galerias-drive.ts'
import { galleryEntrance } from '../src/estates/galerias-gate.ts'
import { createEstates } from '../src/estates/index.ts'
import type { Assets } from '../src/world/assets.ts'
import { galleryGate, patioPoint } from '../src/estates/galerias-site.ts'
import { at, hinge, layout, type Solid } from '../src/estates/layout.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets(),
  solids: Solid[] = []
const matches = layout(solids).filter(({ gate }) => gate && galleryGate(gate.x, gate.z))
const g = matches[0].gate!,
  sill = apronCourses(streets, g, matches[0].style)[1]
const datum = Math.max(
  ...[-1, 1].map((sign) => {
    const { x, z } = hinge(g, sign)
    return apronFloor(streets, x, z)
  }),
)
const local = (u: number, h: number, d: number) => at(g, u, datum + h, d - g.inset)
const material = new MeshBasicMaterial({ side: DoubleSide })
const [main, detail] = [false, true].map((fine) => {
  const m = new Work()
  galleryEntrance(m, g, local, fine)
  return new Mesh(m.build(), material)
})
const drive = new Work()
galleryDrive(drive, streets, sill)
const court = new Mesh(drive.build(), material)
const up = new Vector3(0, 1, 0),
  down = new Vector3(0, -1, 0)
const ray = (u: number, h: number, d: number, dir: Vector3) => new Raycaster(new Vector3(...local(u, h, d)), dir)

test('only one closed entrance matches and its recessed leaves follow the original solid line', () => {
  assert.equal(matches.length, 1)
  assert.ok(!g.open)
  const nearby = solids.filter((s) => Math.hypot(s.x - g.x, s.z - g.z) < 5)
  let gaps = 0
  const inward = new Vector3(g.uz, 0, -g.ux)
  for (let i = 0; i < 240; i++) {
    const u = 5.5 * ((i + 0.5) / 240 - 0.5)
    const [x, , z] = local(u, 0, 0)
    assert.ok(nearby.some((s) => Math.hypot(s.x - x, s.z - z) < s.r))
    const hit = ray(u, 1.46, 1.1, inward).intersectObject(main)[0]
    if (!hit) gaps++
    else assert.ok(Math.abs(hit.distance - 1.1) < 0.07)
  }
  assert.ok(gaps > 240 * 0.34 && gaps < 240 * 0.5)
})

test('both graphite shoes clear the matched sill and the soffit is level above the approach', () => {
  const heights = []
  for (let i = 0; i <= 40; i++) {
    const u = 5.42 * (i / 40 - 0.5)
    const ground = ray(u, 0.4, -0.005, down).intersectObject(court)[0]
    assert.ok(ground)
    if (Math.abs(u) > 0.02) {
      const foot = ray(u, -0.25, 0, up).intersectObject(main)[0]
      const gap = foot.point.y - ground.point.y
      assert.ok(gap > 0.045 && gap < 0.08, `shoe clearance ${gap} at ${u}`)
    }
    // The turning court skews north from the sill, narrowing the south
    // shoulder. Follow its first course rather than assuming a rectangle.
    const [x, z] = patioPoint(-1.46, 31.5 + 6.55 * (0.08 + (0.84 * i) / 40))
    const next = new Vector3(x, datum + 0.4, z)
    for (const t of [0, 0.4, 0.8]) {
      const start = new Vector3(...local(u, 0.4, -0.005)).lerp(next, t)
      const floor = new Raycaster(start, down).intersectObject(court)[0]
      start.y = datum + 2.32
      const lintel = new Raycaster(start, up).intersectObject(main)[0]
      assert.ok(floor && lintel)
      assert.ok(lintel.point.y - floor.point.y >= 2.52)
      heights.push(lintel.point.y)
    }
  }
  assert.ok(Math.max(...heights) - Math.min(...heights) < 0.001)
  for (const u of [-2.4, -0.8, 0.8, 2.4]) {
    const probe = ray(u, 2.32, 0.585, up)
    const light = probe.intersectObject(detail)[0]
    assert.ok(light.point.y > heights[0] + 0.02)
    assert.ok(light.point.y < probe.intersectObject(main)[0].point.y)
  }
})

test('gate and fittings stay within the return width and off the footway in both batches', () => {
  assert.ok(main.geometry.index!.count / 3 < 480)
  assert.ok(detail.geometry.index!.count / 3 < 180)
  for (const { geometry } of [main, detail]) {
    const idx = geometry.index!,
      p = geometry.attributes.position
    const vertex = (i: number) => new Vector3().fromBufferAttribute(p, idx.getX(i))
    for (let i = 0; i < idx.count; i += 3) {
      assert.ok(new Triangle(vertex(i), vertex(i + 1), vertex(i + 2)).getArea() > 0.0001)
    }
    const hit = { kind: 0 }
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i)
      assert.ok(Math.abs((x - g.x) * g.ux + (z - g.z) * g.uz) < g.span)
      streets.index!.sample(x, z, hit)
      assert.equal(hit.kind, 0)
      assert.ok(streets.nearest(x, z)!.edge > 2.3)
    }
  }
})

test('the packed estate retains every gate triangle for the street view and the shadow camera', () => {
  const scene = new Scene()
  const estate = createEstates({ streets } as Assets)
  estate.update(g.x, g.z, 0, 45, false, 56)
  scene.add(estate.root)
  scene.updateMatrixWorld()
  const eye = new PerspectiveCamera(66, 16 / 9, 0.075, 120)
  eye.position.set(...local(0, 1.45, 9))
  const sun = new OrthographicCamera(-8, 8, 8, -8, 1, 140)
  sun.position.set(...local(-34, 65, 33))
  for (const camera of [eye, sun]) {
    camera.lookAt(...local(0, 1.5, 0))
    camera.updateMatrixWorld()
  }

  // Match world positions after batching, independent of the chunk
  // assigned to each level of detail or the selected draw range.
  function keys(mesh: Mesh, visit: (key: string) => void) {
    const { index, drawRange, attributes } = mesh.geometry,
      p = attributes.position
    const key = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].join()
    const end = Math.min(index!.count, drawRange.start + drawRange.count)
    for (let i = drawRange.start; i < end; i += 3) {
      const a = index!.getX(i)
      if (Math.abs(p.getX(a) - g.x) > 5 || Math.abs(p.getZ(a) - g.z) > 5) continue
      visit([key(a), key(index!.getX(i + 1)), key(index!.getX(i + 2))].join('/'))
    }
  }
  for (const shadow of [false, true]) {
    const missing = new Set<string>()
    for (const part of [main, detail]) keys(part, (key) => missing.add(key))
    assert.equal(missing.size, (main.geometry.index!.count + detail.geometry.index!.count) / 3)
    estate.root.traverseVisible((mesh) => {
      if (!(mesh instanceof Mesh) || !mesh.castShadow) return
      const { geometry, material } = mesh
      if (shadow) mesh.onBeforeShadow(null!, scene, eye, sun, geometry, material, null!)
      else mesh.onBeforeRender(null!, scene, eye, geometry, material, null!)
      keys(mesh, (key) => missing.delete(key))
      if (shadow) mesh.onAfterShadow(null!, scene, eye, sun, geometry, material, null!)
      else mesh.onAfterRender(null!, scene, eye, geometry, material, null!)
    })
    assert.equal(missing.size, 0, shadow ? 'shadow pass' : 'street view')
  }
})
