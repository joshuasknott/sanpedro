import * as THREE from 'three'
import { random, TAU } from '../math.ts'
import { treeAtlas } from '../trees/atlas.ts'
import { geometry } from '../trees/geometry.ts'
import type { Planting } from '../trees/planting.ts'
import type { Assets } from '../world/assets.ts'
import { Batch, colorMaterial } from '../world/batch.ts'

// Obra derivada de PNOA Máxima Actualidad · CC BY 4.0 scne.es
// https://www.ign.es/wms-inspire/pnoa-ma · EPSG:25830, consulted 26 Dec 2026.
// Along the flats east of the hotel, u runs towards Calle 12, d towards the sea.
// The garden envelopes and gaps follow the aerial. Plant varieties, heights
// and the detailing of the white boundary and open pool gate are estimates.
const angle = 0.735
const c = Math.cos(angle),
  s = Math.sin(angle)
function world(u: number, d: number) {
  return { x: -1265 + c * u + s * d, z: 1868 - s * u + c * d }
}

export function createBeachfront({ streets, textures }: Assets) {
  const root = new THREE.Group()
  root.name = 'Guadalmina · jardines frente al mar'
  root.position.set(-1265, 0, 1868)
  root.rotation.y = angle
  const solids: { x: number; z: number; r: number }[] = []
  const plants: Planting[] = []
  const stone = new Batch(),
    iron = new Batch(),
    pickets = new Batch()
  const lime = 0xfff9e9,
    coping = 0xe5d2b8,
    bronze = 0x38514b
  function surface(u: number, d: number) {
    const { x, z } = world(u, d)
    return streets.surface(x, z)
  }

  // Short level bays, stepped with the terrain. Keep the through routes
  // beside both apartment blocks and a broad opening on the pool axis.
  function front(a: number, b: number, d: number) {
    const bays = Math.ceil((b - a) / 5.4),
      w = (b - a) / bays
    for (let i = 0; i <= bays; i++) {
      const u = a + i * w,
        base = surface(u, d)
      const gate = u === 82 || u === 87
      const h = gate ? 1.91 : 1.19,
        p = gate ? 0.64 : 0.37
      stone.box(u, base + h / 2 - 0.09, d, p, h + 0.18, p, lime)
      stone.box(u, base + h + 0.045, d, p + 0.09, 0.09, p + 0.09, coping)
      if (gate) {
        stone.box(u, base + 0.18, d, p + 0.08, 0.52, p + 0.08, 0xd8c6ab)
        stone.box(u, base + h + 0.15, d, p - 0.07, 0.12, p - 0.07, lime)
      }
      if (i === bays) break
      const mid = u + w / 2,
        y = surface(mid, d)
      stone.box(mid, y + 0.15, d, w, 0.62, 0.26, lime)
      stone.box(mid, y + 0.5, d, w, 0.08, 0.32, coping)
      iron.box(mid, y + 0.83, d, 0.056, 0.6, 0.056, bronze)
      for (const dy of [0.62, 1.12]) iron.box(mid, y + dy, d, w, 0.045, 0.06, bronze, 1, 0, true)
      const bars = Math.ceil((w - 0.4) / 0.32)
      for (let j = 1; j < bars; j++) {
        const gap = ((w - 0.4) * j) / (2 * bars)
        // Two crossed strips keep the thin uprights legible in raking views.
        for (const side of [-1, 1]) {
          const x = mid + side * gap,
            l = y + 0.63,
            h = y + 1.11
          pickets.quad([x - 0.012, l, d], [x + 0.012, l, d], [x + 0.012, h, d], [x - 0.012, h, d], bronze)
          pickets.quad([x, l, d - 0.012], [x, l, d + 0.012], [x, h, d + 0.012], [x, h, d - 0.012], bronze)
        }
      }
    }
    const n = Math.ceil((b - a) / 0.54)
    for (let i = 0; i <= n; i++) solids.push({ ...world(a + ((b - a) * i) / n, d), r: 0.3 })
  }
  front(-1, 62, 6.6)
  front(66, 82, 5.6)
  front(87, 103, 5.6)
  front(107, 124, 6.2)
  front(128, 163, 9.1)
  // Match the whitewash used on the adjacent heritage façades.
  const plaster = colorMaterial(textures.plaster)
  plaster.color.setRGB(3.6, 3.9, 4.4)
  stone.addTo(root, plaster, true)
  const metal = colorMaterial()
  iron.addTo(root, metal, true)
  const detail = pickets.addTo(root, metal)!

  type Kind = 'hedge' | 'oleander' | 'orange' | 'fan' | 'date'
  const rand = random(12754)
  const groups = new Map<Kind, (Planting & { u: number; d: number })[]>()
  const radius = { date: 0.42, fan: 0.28, orange: 0.18, hedge: 0, oleander: 0 }
  function plant(kind: Kind, u: number, d: number, width: number, height: number) {
    const p = { ...world(u, d), kind, width, height, yaw: rand() * TAU, tone: rand() }
    plants.push(p)
    if (!groups.has(kind)) groups.set(kind, [])
    groups.get(kind)!.push({ ...p, u, d })
    if (radius[kind]) solids.push({ x: p.x, z: p.z, r: radius[kind] * width })
  }

  // Clipped runs broken by clusters of taller flowering shrubs. The return
  // on the west side stays within the dark strip beside the end apartment.
  function hedge(a: number, b: number, d: number, height: number, west = false) {
    const n = Math.ceil((b - a) / 1.13)
    for (let i = 0; i <= n; i++) {
      const along = a + ((b - a) * i) / n
      const across = d + (rand() - 0.5) * 0.31
      const bloom = i % 14 === 4 || i % 14 === 5
      plant(
        bloom ? 'oleander' : 'hedge',
        west ? across : along,
        west ? along : across,
        0.78 + rand() * 0.22,
        height * (0.92 + rand() * 0.18) * (bloom ? 0.72 : 1),
      )
    }
  }
  hedge(-31, 4, -1.4, 2.1, true)
  hedge(1, 16, 5.2, 1.53)
  hedge(19, 39, 5.1, 1.25)
  hedge(41, 60, 5, 1.44)
  hedge(68, 80, 4, 1.09)
  hedge(89, 101, 4, 1.16)
  hedge(109, 122, 4.7, 1.41)
  hedge(130, 147, 7.3, 1.26)
  hedge(150, 160.8, 7.7, 1.62)

  plant('fan', -0.95, -6.2, 0.7, 0.68)
  plant('fan', -1.6, 0.8, 0.61, 0.46)
  // Leave the existing carob west of the small basin and the palms on
  // its landward side. Keep the centre open all the way to the gate.
  plant('date', 70.1, -12.5, 0.76, 0.7)
  plant('fan', 99.8, -9.9, 0.69, 0.6)
  for (const [u, d, size] of [
    [75.9, -5.6, 0.7],
    [79.2, -1.3, 0.59],
    [89.8, -3.7, 0.68],
    [94, -0.4, 0.82],
    [99.4, -4.1, 0.73],
    [96.5, -14.3, 0.7],
    [101, -17.7, 0.83],
    [72.8, -20.1, 0.74],
  ])
    plant('orange', u, d, size, size * 0.86)

  const leaves = new THREE.MeshLambertMaterial({
    map: treeAtlas(textures),
    vertexColors: true,
    side: THREE.DoubleSide,
    alphaTest: 0.29,
    shadowSide: THREE.DoubleSide,
  })
  const matrix = new THREE.Matrix4(),
    scale = new THREE.Vector3(),
    color = new THREE.Color()
  for (const [kind, items] of groups) {
    const mesh = new THREE.InstancedMesh(geometry(kind, 0), leaves, items.length)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.name = kind
    items.forEach(({ u, d, x, z, width, height, yaw, tone }, i) => {
      matrix.makeRotationY(yaw - angle).scale(scale.set(width, height, width))
      matrix.setPosition(u, streets.surface(x, z), d)
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color.setRGB(0.79 + 0.38 * tone, 0.86 + 0.21 * tone, 1.01 - 0.25 * tone))
    })
    root.add(mesh)
  }

  const centre = world(81, -10)
  function update(x: number, z: number, _time: number, range: number, _evening = false, near = 103) {
    const distance = Math.hypot(x - centre.x, z - centre.z)
    root.visible = distance < Math.min(320, range) + 90
    detail.visible = distance < near + 82
  }
  return { root, solids, plants, update }
}
