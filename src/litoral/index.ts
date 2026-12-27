import * as THREE from 'three'
import { random, TAU } from '../math.ts'
import { treeAtlas } from '../trees/atlas.ts'
import { geometry } from '../trees/geometry.ts'
import type { Planting } from '../trees/planting.ts'
import type { Assets } from '../world/assets.ts'
import { Batch, colorMaterial, type V } from '../world/batch.ts'
import { bay, runs, terraces } from './terraces.ts'

// The hotel footprint is already suppressed by heritage/index.ts. This
// elevation attaches to that model. Keep both neighbouring apartment blocks.
// Hotel Guadalmina, east wing. Outward-facing terraces and refurbishment:
// https://urbanplan.es/guadalmina-spa-golf-resort/
// https://www.almarconsulting.com/en/our-work/guadalmina-hotel
// The gallery treatment, shade positions and planting are interpretations.
// Checked against PNOA Máxima Actualidad, CC BY 4.0 scne.es (see guadalmina.md).
export function createLitoral({ streets, textures }: Assets) {
  const root = new THREE.Group()
  root.name = 'Guadalmina · ala de levante'
  // Same slab datum as the heritage Site, with local X running from the
  // seaward end back towards the elbow and Z facing northeast.
  const base = streets.surface(-1360, 1860) - 0.08
  root.position.set(-1297, base, 1909)
  root.rotation.y = (3 * Math.PI) / 4
  function world(u: number, d: number) {
    return { x: -1297 + (d - u) * Math.SQRT1_2, z: 1909 - (u + d) * Math.SQRT1_2 }
  }
  function grade(u: number, d: number) {
    const { x, z } = world(u, d)
    return streets.surface(x, z) - base
  }
  const solids: { x: number; z: number; r: number }[] = []
  const stone = new Batch(),
    trim = new Batch(),
    close = new Batch(),
    glass = new Batch()
  terraces(stone, trim, close, glass)
  // Tie the projecting plinth into the existing hotel end discs. The public
  // path runs diagonally beyond the flower beds, starting at local Z = 12.6.
  for (const [start, span, depth] of runs) {
    for (let i = 0; i < span * 6; i++) {
      const u = (start + (i + 0.5) / 6) * bay
      solids.push({ ...world(u, depth - 0.4), r: 0.53 })
    }
  }
  for (const u of [0.35, 42.08]) {
    for (let d = 4.6; d <= 7.5; d += 0.68) solids.push({ ...world(u, d), r: 0.53 })
  }

  const rand = random(40851)
  type Species = 'date' | 'fan' | 'oleander' | 'hedge' | 'bougainvillea'
  const groups = new Map<Species, THREE.Matrix4[]>()
  const plants: Planting[] = []
  function plant(kind: Species, u: number, d: number, width: number, height: number, y = grade(u, d)) {
    const yaw = rand() * TAU
    const matrix = new THREE.Matrix4().makeRotationY(yaw)
    matrix.scale(new THREE.Vector3(width, height, width)).setPosition(u, y, d)
    if (!groups.has(kind)) groups.set(kind, [])
    groups.get(kind)!.push(matrix)
    if (y < 0) plants.push({ ...world(u, d), kind, width, height, yaw: yaw + root.rotation.y, tone: rand() })
    if (kind === 'date' || kind === 'fan') {
      solids.push({ ...world(u, d), r: (kind === 'date' ? 0.44 : 0.3) * width })
    }
  }

  // Taper the planted edge down into the lawn. Sample each point on the
  // actual rendered ground triangles, including at the steeper beach end.
  function bed(u: number, d: number, rx: number, rz: number, angle: number) {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    function point(t: number, r: number, lift: number): V {
      const x = Math.cos(t) * rx * r,
        z = Math.sin(t) * rz * r
      const a = u + x * c - z * s,
        b = d + z * c + x * s
      return [a, grade(a, b) + lift, b]
    }
    const center = point(0, 0, 0.09)
    for (let k = 0; k < 20; k++) {
      const a = (k * TAU) / 20,
        b = ((k + 1) * TAU) / 20
      const p = point(a, 0.94, 0.062),
        q = point(b, 0.94, 0.062)
      trim.triangle(trim.vertex(center, 0x4a3829), trim.vertex(q, 0x72513c), trim.vertex(p, 0x72513c))
      trim.quad(p, q, point(b, 1, -0.065), point(a, 1, -0.065), 0x94745a)
      if (k % 2) continue
      const [x, , z] = point(a, 0.74, 0)
      plant(k % 6 ? 'hedge' : 'oleander', x, z, 0.51 + rand() * 0.25, 0.42 + rand() * 0.39)
    }
  }
  // Stagger the palms to keep the centre of the lawn and both public routes
  // open, and stay outside the apartment garden, pool and courts to the east.
  bed(-8.4, 21.5, 5.2, 2.5, -0.28)
  plant('date', -9.5, 21.7, 1.04, 1.06)
  plant('fan', -5.7, 20.9, 0.85, 1.11)
  bed(17.7, 22.1, 4.3, 2.1, 0.18)
  plant('fan', 18.8, 22.3, 0.92, 0.87)
  bed(-15.8, 5.1, 3.2, 2.4, 0.41)
  plant('date', -15.6, 5.3, 0.87, 0.79)
  plant('fan', 34, 11.9, 0.85, 1.03)

  // Stepped flower borders at the foot of the high plinth. Each section
  // has a buried skirt so there are no gaps on the crossfall.
  for (let i = 0; i < 9; i++) {
    const u = (i + 0.5) * bay,
      d = 9.05,
      y = grade(u, d)
    const h = 0.47 + (8 - i) * 0.051
    stone.box(u, y + h / 2 - 0.15, d, 4.67, h + 0.3, 1.29, 0xd6bda1)
    trim.box(u, y + h, d, 4.7, 0.083, 1.37, 0xffebce, 1, 0, true)
    trim.box(u, y + h + 0.048, d, 4.44, 0.027, 1.12, 0x51402e)
    for (let k = -2; k <= 2; k++) {
      const x = u + k * 0.91
      const bloom = (i + k + 3) % 4 === 0
      plant(
        bloom ? 'bougainvillea' : 'hedge',
        x,
        d + rand() * 0.14,
        0.65 + rand() * 0.22,
        bloom ? 0.54 + rand() * 0.26 : 0.95 + rand() * 0.33,
        y + h + 0.06,
      )
      solids.push({ ...world(x, d), r: 0.72 })
    }
  }

  const plaster = colorMaterial(textures.plaster)
  plaster.color.setRGB(3.6, 3.9, 4.4)
  stone.addTo(root, plaster, true)
  const paint = colorMaterial()
  trim.addTo(root, paint, true)
  const fine = close.addTo(root, paint)!
  const screens = colorMaterial()
  screens.transparent = true
  screens.depthWrite = false
  screens.opacity = 0.45
  screens.forceSinglePass = true
  glass.addTo(root, screens)
  const leaves = new THREE.MeshLambertMaterial({
    map: treeAtlas(textures),
    vertexColors: true,
    side: THREE.DoubleSide,
    alphaTest: 0.29,
    shadowSide: THREE.DoubleSide,
  })
  // Share instance transforms and the tree atlas across both levels. Only
  // switch the source geometries on crossing the garden's detail boundary.
  const foliage: { mesh: THREE.InstancedMesh; near: THREE.BufferGeometry; far: THREE.BufferGeometry }[] = []
  const tint = new THREE.Color()
  for (const [kind, group] of groups) {
    const mesh = new THREE.InstancedMesh(geometry(kind, 0), leaves, group.length)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.name = kind
    group.forEach((matrix, i) => {
      mesh.setMatrixAt(i, matrix)
      const tone = rand()
      mesh.setColorAt(i, tint.setRGB(0.84 + tone * 0.27, 0.88 + tone * 0.21, 1 - tone * 0.23))
    })
    foliage.push({ mesh, near: mesh.geometry, far: geometry(kind, 1) })
    root.add(mesh)
  }

  const centre = world(12, 11)
  function update(x: number, z: number, _time: number, range: number, _evening = false, detail = 110) {
    const distance = Math.hypot(x - centre.x, z - centre.z)
    root.visible = distance < Math.min(350, range) + 39
    const near = distance < Math.min(122, detail + 33)
    if (near === fine.visible) return
    fine.visible = near
    for (const item of foliage) {
      item.mesh.geometry = near ? item.near : item.far
      item.mesh.boundingSphere = null
    }
  }
  return { root, update, solids, plants }
}
