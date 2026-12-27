import * as THREE from 'three'
import { clamp, ease, random, TAU } from '../math.ts'
import type { Assets } from '../world/assets.ts'
import type { Streets } from '../world/town.ts'
import { createGrit } from './grit.ts'

const rock = [0x756f64, 0x918675, 0x625e59, 0x83847a, 0xbba78d, 0xa2876b, 0x71645c, 0xc9bba2]
const cellSize = 10
const groynes = [-1422, -1378, -1345, -1303, -1252, -1152, -1047]
type Fragment = {
  x: number
  y: number
  z: number
  dx: number
  dz: number
  radius: number
  width: number
  height: number
  angle: number
  color: THREE.Color
  leaf: boolean
}

// Smooth, slightly off-centre crown above a buried lower ring. Vertex colour
// deepens the contact line without needing thousands of tiny shadow casters.
function pebble() {
  const p = [0.13, 1, -0.05],
    colors = [1, 1, 1],
    faces: number[] = []
  for (let j = 0; j < 7; j++) {
    const a = (j * TAU) / 7,
      x = Math.cos(a),
      z = Math.sin(a)
    const r = 1 + 0.065 * Math.sin(a * 3)
    p.push(x * r * 0.69, 0.76 + 0.08 * x, z * 0.72, x * r, -0.36, z)
    colors.push(0.91, 0.91, 0.91, 0.27, 0.25, 0.24)
    const u = 1 + j * 2,
      v = 1 + ((j + 1) % 7) * 2
    faces.push(0, v, u, u, v, u + 1, u + 1, v, v + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

// Washed-up, folded leaf ribbons. Both tips sink into the beach.
function wrack() {
  const g = new THREE.BufferGeometry()
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [
        -1, -0.32, 0, -1, -0.38, 0.65, -0.3, 0.55, -1.6, -0.31, 0.17, 0.34, 0.5, 0.3, -0.2, 0.43, 1, 1.24, 1, -0.22,
        1, 0.95, -0.28, 1.5,
      ],
      3,
    ),
  )
  g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6, 6, 5, 7])
  g.computeVertexNormals()
  return g
}

function deposits(streets: Streets, cell: number) {
  const west = cell * cellSize,
    rng = random(Math.imul(cell, 537343) ^ 629421)
  const items: Fragment[] = [],
    hit = { kind: 0 }
  const slope = (streets.shore(west + cellSize) - streets.shore(west)) / cellSize
  const bearing = Math.atan(slope)
  const casasola = west < -1550,
    urban = west > -60
  if (!streets.index) return items
  const index = streets.index

  function place(x: number, z: number, r: number, angle: number, type: 'pebble' | 'leaf' | 'shingle' = 'pebble') {
    const leaf = type === 'leaf'
    // Keep neighbouring cells independent, clear the groynes' buried toes,
    // Calle 9A's skiff and the boardwalk heads nearest the swash.
    if (x - r < west || x + r > west + cellSize) return
    if (groynes.some((tip) => Math.abs(tip - x) < 3.9)) return
    if (Math.hypot(x + 1448.4, z - 2123.25) < 4 || Math.hypot(x - 507.7, z - 579.1) < 3) return
    if (items.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < (p.radius + r) ** 2)) return
    const y = index.sample(x, z, hit)
    if (hit.kind !== 9 || y < 0.228 || streets.shore(x) - z < 1.8) return
    const step = r + 0.015
    const east = index.sample(x + step, z, hit)
    if (hit.kind !== 9) return
    const south = index.sample(x, z + step, hit)
    if (hit.kind !== 9) return
    const north = index.sample(x, z - step, hit)
    if (hit.kind !== 9) return
    const left = index.sample(x - step, z, hit)
    if (hit.kind !== 9 || Math.abs(left + east - 2 * y) + Math.abs(south + north - 2 * y) > 0.004) return
    const dx = (east - left) / (step * 2),
      dz = (south - north) / (step * 2)
    const color = new THREE.Color(
      leaf ? (rng() < 0.65 ? 0x7f643e : 0x59462c) : rock[Math.floor(rng() * rock.length)],
    )
    color.multiplyScalar((casasola ? 0.85 : 1) * (0.64 + 0.56 * ease((y - 0.26) / 0.5)))
    items.push({
      x,
      y,
      z,
      dx,
      dz,
      angle,
      radius: r,
      color,
      leaf,
      width: leaf ? 0.005 + rng() * 0.005 : r * (0.56 + rng() * 0.36),
      height: leaf ? 0.011 : r * (type === 'shingle' ? 0.17 + rng() * 0.16 : 0.34 + rng() * 0.31),
    })
  }

  // Detached lenses of gravel follow the local shoreline, not a straight
  // global axis. Small satellites fan out from each coarser deposit.
  const groups = 2 + Math.floor(rng() * (urban ? 4 : 6))
  for (let j = 0; j < groups; j++) {
    const mid = west + rng() * cellSize
    const depth = 2.8 + rng() * 3.7 + 0.76 * Math.sin(mid * 0.41)
    const span = 0.65 + rng() * 2.7,
      count = 6 + rng() * (casasola ? 25 : 19)
    for (let i = 0; i < count; i++) {
      const u = span * (rng() - rng()),
        x = mid + u
      const d = depth + (rng() - rng()) * 1.42 + 0.47 * Math.sin(u * 1.74)
      const r = 0.019 + (0.044 + 0.054 * (1 - Math.abs(u) / span)) * rng() ** 2
      place(x, streets.shore(x) - d, r, bearing + rng() * Math.PI)
    }
  }
  if (rng() < (urban ? 0.14 : 0.36)) {
    const mid = west + 2 + rng() * 6,
      depth = 7 + rng() * 1.9
    for (let i = 0; i < 7; i++) {
      const x = mid + rng() - rng()
      place(x, streets.shore(x) - depth + rng() * 0.42, 0.04 + rng() * 0.12, bearing + rng() - rng(), 'leaf')
    }
  }

  // Sand shoulders beside the 3 m timber access off Calle 9A, leaving
  // both the ramp and its continuation to the sea open.
  if (west >= -1480 && west <= -1460) {
    for (const [side, along] of [
      [1, 11],
      [-1, 15],
      [1, 19.5],
      [1, 24],
      [-1, 25.7],
    ]) {
      for (let j = 0; j < 15; j++) {
        const u = side * (1.72 + rng() ** 2 * 1.15),
          v = along + (rng() - rng()) * 1.7
        place(
          -1483.41 + 0.453 * u + 0.892 * v,
          2114.12 - 0.892 * u + 0.453 * v,
          0.016 + rng() ** 2 * 0.05,
          rng() * TAU,
        )
      }
    }
  }
  // Above the everyday swash the western bays retain occasional fans of
  // flatter shingle. Follow the cut in grit.ts on the 4.7% beach profile.
  if (west >= -1530 && west < -1040 && rng() < 0.63) {
    const mid = west + 1.5 + rng() * 7
    const span = 1.1 + rng() * 2.4
    for (let i = 0; i < 13; i++) {
      const u = rng() - rng(),
        x = mid + span * u
      const lip = 0.64 + 0.091 * Math.sin(x * 0.157) + 0.053 * Math.sin(x * 0.51)
      const depth = (lip - 0.135) / 0.047 - rng() ** 2 * 1.85 + 0.36 * u
      const radius = 0.022 + 0.069 * rng() ** 2 * (1 - Math.abs(u))
      const z = streets.shore(x) - depth
      if (Math.abs(0.453 * (x + 1483.41) - 0.892 * (z - 2114.12)) < 1.72) continue
      place(x, z, radius, bearing + (rng() - rng()) * 1.24, 'shingle')
    }
  }
  return items
}

export function createStrand(assets: Assets) {
  const root = new THREE.Group(),
    { streets } = assets
  root.name = 'Cantos rodados · Guadalmina'
  const grit = createGrit(assets)
  const stones = new THREE.InstancedMesh(
    pebble(),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.43,
      metalness: 0,
    }),
    1200,
  )
  const leaves = new THREE.InstancedMesh(wrack(), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 96)
  const shade = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    color: 0x231c17,
    opacity: 0.67,
  })
  shade.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 radial;\n' + shader.vertexShader.replace('#include <uv_vertex>', 'radial = uv * 2. - 1.;')
    shader.fragmentShader =
      'varying vec2 radial;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        'diffuseColor.a *= 1. - smoothstep(.25,1.,dot(radial,radial));',
      )
  }
  const shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.05, 3.05).rotateX(-Math.PI / 2), shade, 1200)
  shadows.renderOrder = -1
  stones.receiveShadow = leaves.receiveShadow = true
  stones.name = 'Guijarros'
  leaves.name = 'Restos vegetales'
  shadows.name = 'Contacto'
  for (const mesh of [stones, leaves, shadows]) {
    mesh.frustumCulled = false
    mesh.count = 0
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  }
  // Identical transforms keep the contact ellipse on the same tangent plane.
  shadows.instanceMatrix = stones.instanceMatrix
  root.add(grit.mesh, stones, shadows, leaves)
  root.visible = false
  const cache = new Map<number, Fragment[]>(),
    matrix = new THREE.Matrix4()
  let lastX = Infinity,
    lastZ = Infinity,
    lastRadius = 0
  function update(x: number, z: number, _time: number, _range: number, _evening?: boolean, detail = 105) {
    const radius = clamp(detail * 0.38, 26, 48)
    if (Math.abs(x - lastX) + Math.abs(z - lastZ) < 0.12 && radius === lastRadius) return
    lastX = x
    lastZ = z
    lastRadius = radius
    root.visible = x > -2800 && x < 1380 && Math.abs(streets.shore(x) - z) < 215
    if (!root.visible) return
    grit.update(x)
    stones.count = leaves.count = 0
    const lo = Math.max(-270, Math.floor((x - radius) / cellSize))
    const hi = Math.min(127, Math.floor((x + radius) / cellSize))
    for (const key of cache.keys()) if (key < lo - 2 || key > hi + 2) cache.delete(key)
    for (let key = lo; key <= hi; key++) {
      if (Math.abs(streets.shore(key * cellSize + 5) - z) > radius + 75) continue
      let items = cache.get(key)
      if (!items) cache.set(key, (items = deposits(streets, key)))
      for (const p of items) {
        const dist = Math.sqrt((x - p.x) ** 2 + (z - p.z) ** 2)
        const reach = radius * Math.min(1, 0.46 + 6.1 * p.radius)
        if (dist >= reach) continue
        const size = ease((reach - dist) / (0.38 * reach))
        const c = Math.cos(p.angle) * size,
          s = Math.sin(p.angle) * size
        const mesh = p.leaf ? leaves : stones
        if (mesh.count >= mesh.instanceMatrix.count || size < 0.001) continue
        matrix.set(
          c * p.radius,
          0,
          -s * p.width,
          p.x,
          (p.dx * c + p.dz * s) * p.radius,
          p.height * size,
          (p.dz * c - p.dx * s) * p.width,
          p.y,
          s * p.radius,
          0,
          c * p.width,
          p.z,
          0,
          0,
          0,
          1,
        )
        mesh.setMatrixAt(mesh.count, matrix)
        mesh.setColorAt(mesh.count++, p.color)
      }
    }
    shadows.count = stones.count
    for (const mesh of [stones, leaves]) {
      if (!mesh.count) continue
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    }
  }
  return { root, update, solids: [] }
}
