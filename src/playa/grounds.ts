import * as THREE from 'three'
import { TAU } from '../math.ts'
import { treeAtlas } from '../trees/atlas.ts'
import { geometry } from '../trees/geometry.ts'
import type { Assets } from '../world/assets.ts'
import { Batch, colorMaterial, type V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import { apron, frontage, gardenEdges, gardenPlants, lawnBeds } from './gardenSite.ts'
import { parkingClearance } from './parkingSite.ts'

// Match the end of the existing frontage exactly. The first row follows
// the rounded pavement at the dead end of Calle 10. Cross-sections then
// turn into the shaded parking court, well clear of the gate returns.
function entrance(streets: Streets, paving: Batch, near: V, far: V) {
  const rows = [...apron, [near[0], near[2], far[0], far[2]]]
  let previous: number[] = []
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i],
      start = rows[i - 1]
    const steps = Math.ceil(
      Math.max(Math.hypot(row[0] - start[0], row[1] - start[1]), Math.hypot(row[2] - start[2], row[3] - start[3])) /
        1.12,
    )
    for (let k = i === 1 ? 0 : 1; k <= steps; k++) {
      const next = []
      for (let j = 0; j <= 6; j++) {
        const t = j / 6,
          u = k / steps
        const edge = (q: number[], d: number) => q[d] * (1 - t) + q[d + 2] * t
        let x0 = edge(start, 0),
          z0 = edge(start, 1)
        if (i === 1) {
          const scale = 5.03 / Math.hypot(x0 + 1334, z0 - 1742.04)
          x0 = -1334 + (x0 + 1334) * scale
          z0 = 1742.04 + (z0 - 1742.04) * scale
        }
        const x = x0 * (1 - u) + edge(row, 0) * u,
          z = z0 * (1 - u) + edge(row, 1) * u
        next.push(
          paving.vertex(
            [x, streets.surface(x, z) + 0.013, z],
            0xafbed3,
            x * 0.23,
            z * 0.23,
            j === 1 || j === 4 ? 0.87 : 1,
          ),
        )
        if (j && previous.length) {
          paving.triangle(previous[j - 1], next[j - 1], next[j])
          paving.triangle(previous[j - 1], next[j], previous[j])
        }
      }
      previous = next
    }
  }
}

// Bisect each change of direction so the stone courses meet at a mitre.
// Sample both sides of every course against the rendered surface. The
// apartment lawns fall towards the sea and aren't a single plane.
function walk(streets: Streets, paving: Batch, line: number[]) {
  const [width, ...points] = line
  const normal = (i: number) => {
    const dx = points[i + 2] - points[i],
      dz = points[i + 3] - points[i + 1]
    const length = Math.hypot(dx, dz)
    return [-dz / length, dx / length]
  }
  function corner(i: number) {
    const [a, b] = normal(Math.max(i - 2, 0))
    const [c, d] = normal(Math.min(i, points.length - 4))
    const f = 1 / (1 + a * c + b * d)
    return { x: points[i], z: points[i + 1], nx: (a + c) * f, nz: (b + d) * f }
  }
  let start = corner(0),
    distance = 0
  for (let i = 2; i < points.length; i += 2) {
    const end = corner(i)
    const length = Math.hypot(end.x - start.x, end.z - start.z)
    const n = Math.ceil(length / 1.32)
    function section(t: number) {
      const x = start.x + (end.x - start.x) * t,
        z = start.z + (end.z - start.z) * t
      const nx = start.nx + (end.nx - start.nx) * t,
        nz = start.nz + (end.nz - start.nz) * t
      const at = (d: number, h: number): V => {
        const u = x + nx * d,
          v = z + nz * d
        return [u, streets.surface(u, v) + h, v]
      }
      return { at, x, z, nx, nz }
    }
    let a = section(0)
    for (let j = 1; j <= n; j++) {
      const b = section(j / n)
      // The parking district supplies the back kerb wherever a bay is marked.
      if (width || (!parkingClearance(a.x, a.z, 0.4) && !parkingClearance(b.x, b.z, 0.4))) {
        const run = length / n
        function course(d: number, h: number, e: number, k: number, tint: number, light: number) {
          paving.quad(
            a.at(e, k),
            b.at(e, k),
            b.at(d, h),
            a.at(d, h),
            tint,
            run * 0.54,
            Math.hypot(e - d, k - h) * 0.54,
            distance * 0.54,
            d * 0.54,
            light,
            light,
          )
        }
        const pale = 2.17 + 0.16 * ((i + j) % 3)
        course(-0.14, 0.013, 0, 0.024, 0xb4b3b0, 1.12)
        course(0, -0.025, 0, 0.075, 0xdbcaba, 1.21)
        course(0, 0.075, 0.03, 0.095, 0xffffff, 2.57)
        course(0.03, 0.095, 0.18, 0.095, 0xfffaf0, pale)
        course(0.18, 0.095, 0.18, width ? 0.065 : -0.025, 0xdbcaba, 1)
        if (width) {
          const clay = (j + i) % 3 === 0 ? 0xedaf96 : 0xe9a489
          course(0.18, 0.068, width - 0.12, 0.065, clay, 1.78)
          course(width - 0.12, 0.065, width, 0.065, 0xffdfbe, 2.05)
          course(width, 0.065, width, -0.035, 0xab835e, 1.3)
        }
        // Join the house walk to the mapped asphalt along the shaded strip.
        // Stop the apron at the toes of the painted spaces and keep the yard
        // flush, with darker aggregate along the gutter and wheel tracks.
        if (line === frontage) {
          const extent = (s: typeof a) => {
            let d = 0.14
            for (; d < 6.1; d += 0.22) {
              if (parkingClearance(s.x - s.nx * d, s.z - s.nz * d, 0.23)) break
            }
            return d - 0.22
          }
          const near = extent(a),
            far = extent(b)
          const across = (s: typeof a, d: number, l: number) => s.at(-(0.14 + ((d - 0.14) * l) / 6), 0.013)
          if (i === 2 && j === 1) entrance(streets, paving, across(a, near, 0), across(a, near, 6))
          for (let l = 0; l < 6; l++) {
            const light = l === 1 || l === 4 ? 0.87 : 1
            paving.quad(
              across(a, near, l),
              across(b, far, l),
              across(b, far, l + 1),
              across(a, near, l + 1),
              0xafbed3,
              run * 0.23,
              0.23,
              distance * 0.23,
              l * 0.23,
              light,
              light,
            )
          }
        }
      }
      distance += length / n
      a = b
    }
    start = end
  }
}

// The small round tree beds are visible in the open lawns. Sink the outer
// lip into the turf and darken the earth where it meets the trunk.
function basin(streets: Streets, batch: Batch, x: number, z: number, r: number, stretch = 1) {
  function point(i: number, d: number, lift: number): V {
    const a = (TAU * i) / 12
    const u = x + Math.cos(a) * d * stretch,
      v = z + Math.sin(a) * d
    return [u, streets.surface(u, v) + lift, v]
  }
  const centre = batch.vertex(point(0, 0, 0.014), 0x694832, x, z)
  for (let i = 0; i < 12; i++) {
    const a = point(i, r, 0.023),
      b = point(i + 1, r, 0.023)
    batch.triangle(centre, batch.vertex(b, 0xc89569, b[0], b[2]), batch.vertex(a, 0xc89569, a[0], a[2]))
    const c = point(i, r + 0.11, 0.056),
      d = point(i + 1, r + 0.11, 0.056)
    batch.quad(a, b, d, c, i % 2 ? 0xe09372 : 0xdf8f71, 0.45, 0.12, 0, 0, 1.89, 1.89)
    batch.quad(c, d, point(i + 1, r + 0.11, -0.03), point(i, r + 0.11, -0.03), 0xb68368)
  }
}

export function createGrounds({ streets, textures }: Assets) {
  return gardenLayout(streets, textures.stone, treeAtlas(textures))
}

export function gardenLayout(streets: Streets, pavers: THREE.Texture, atlas: THREE.Texture) {
  const root = new THREE.Group()
  root.name = 'Guadalmina Playa · jardines de los bloques'
  const plants = gardenPlants()
  const solids: { x: number; z: number; r: number }[] = []
  const paving = new Batch()
  for (const edge of gardenEdges) walk(streets, paving, edge)
  const leaves = colorMaterial(atlas)
  leaves.alphaTest = 0.29
  leaves.shadowSide = THREE.DoubleSide
  const matrix = new THREE.Matrix4(),
    scale = new THREE.Vector3(),
    color = new THREE.Color()
  const foliage: { mesh: THREE.InstancedMesh; near: THREE.BufferGeometry; far: THREE.BufferGeometry }[] = []
  for (const kind of ['carob', 'hedge'] as const) {
    const trees = plants.filter((p) => p.kind === kind)
    const near = geometry(kind, 0),
      far = geometry(kind, 1)
    const mesh = new THREE.InstancedMesh(near, leaves, trees.length)
    foliage.push({ mesh, near, far })
    // Graphics reset traverses only the attached geometry.
    mesh.addEventListener('dispose', () => (mesh.geometry === near ? far : near).dispose())
    mesh.name = kind
    mesh.castShadow = mesh.receiveShadow = true
    trees.forEach(({ x, z, width, height, yaw, tone }, i) => {
      matrix.makeRotationY(yaw).scale(scale.set(width, height, width))
      matrix.setPosition(x, streets.surface(x, z), z)
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color.setRGB(0.69 + 0.46 * tone, 0.82 + 0.25 * tone, 1.04 - 0.32 * tone))
      if (kind === 'carob') {
        solids.push({ x, z, r: width * 0.28 })
        if (width < 0.75 && !lawnBeds.some(([a, b, r]) => Math.hypot(x - a, z - b) < r))
          basin(streets, paving, x, z, 0.46 + 0.74 * width)
      }
    })
    root.add(mesh)
  }
  for (const [x, z, r, stretch] of lawnBeds) basin(streets, paving, x, z, r, stretch)
  const stone = colorMaterial(pavers)
  stone.polygonOffset = true
  stone.polygonOffsetFactor = stone.polygonOffsetUnits = -1
  const paths = paving.addTo(root, stone)!
  const radius = 112
  let distant = false
  function update(x: number, z: number, _time: number, range: number, _evening: boolean, detail: number) {
    const distance = Math.hypot(x + 1253, z - 1738)
    root.visible = distance < Math.min(range, 310) + radius
    paths.visible = distance < detail + 137
    // Measure from the garden edge. Even the longest photo boom (58 m)
    // leaves the nearest plants beyond Ultra detail. Avoid toggling on small moves.
    const useFar = distance - radius > (distant ? 240 : 256)
    if (useFar === distant) return
    distant = useFar
    for (const { mesh, near, far } of foliage) {
      mesh.geometry = distant ? far : near
      mesh.boundingSphere = mesh.boundingBox = null
    }
  }
  return { root, plants, solids, update }
}
