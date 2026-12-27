import * as THREE from 'three'
import { random } from '../math.ts'
import { Batch } from '../world/batch.ts'
import type { V } from '../world/batch.ts'
import type { Streets } from '../world/town.ts'
import type { Planting } from './planting.ts'

// One shared tile. Keep the narrow cast-iron slots and chips in the mipmaps
// instead of laying dozens of thin, nearly coplanar bars across each opening.
function finish() {
  const rand = random(913)
  const pixels = new Uint8Array(256 * 256 * 4)
  let i = 0
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const a = Math.abs(x - 127.5),
        b = Math.abs(y - 127.5)
      const r = Math.max(a, b),
        along = Math.min(a, b)
      const grain = rand(),
        fleck = rand()
      let red: number, green: number, blue: number
      if (r >= 106) {
        // Honed aggregate surround, mitred corners and staggered wear.
        const joint = Math.min(128 - r, r - along, along, Math.abs(along - 58))
        const light = joint < 1 + grain ? 0.55 : joint < 3 ? 1.08 : 1
        const chip = fleck < 0.08 ? -37 : fleck > 0.93 ? 23 : 0
        const stone = (156 + grain * 21 + chip + (along > 58 ? 6 : 0)) * light
        red = stone + 9
        green = stone
        blue = stone - 13
      } else if (r >= 85) {
        const slot = along % 10
        const vent = along < 80 && r > 88 && r < 102
        const lip = (vent && slot < 6) || r > 105
        const iron = vent && slot < 5 ? 41 : lip ? 119 : 79 + grain * 13
        red = iron + 3
        green = iron
        blue = iron - 5
      } else {
        const shadow = Math.min(1, 0.48 + (85 - r) * 0.045, 0.36 + Math.sqrt(a * a + b * b) * 0.012)
        const earth = (79 + grain * 46 + (fleck > 0.96 ? 46 : 0)) * shadow
        red = earth
        green = earth * 0.76
        blue = earth * 0.55
      }
      pixels[i++] = red
      pixels[i++] = green
      pixels[i++] = blue
      pixels[i++] = 255
    }
  }
  const map = new THREE.DataTexture(pixels, 256, 256)
  map.colorSpace = THREE.SRGBColorSpace
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return new THREE.MeshLambertMaterial({ map, vertexColors: true, polygonOffset: true, polygonOffsetUnits: -2 })
}

const radii = { orange: 0.61, fan: 0.73, carob: 0.73, date: 0.97, gum: 1.04, pine: 0.96 }
const paving = (kind: number) => kind === 4 || kind === 5 || kind === 10
const grid = [-128, -124, -85, 0, 85, 124, 128]

function well(batch: Batch, streets: Streets, tree: Planting) {
  const { x, z, kind, width, tone } = tree
  if (!streets.index || kind === 'hedge' || kind === 'oleander' || kind === 'bougainvillea') return
  const hit = { kind: 0 }
  streets.index.sample(x, z, hit)
  if (!paving(hit.kind)) return

  // Planting already excludes the bridge, golf, water and buildings. Type 10
  // also covers private blocks, so require a street frontage or public square.
  const church = Math.abs(x + 160) < 55 && Math.abs(z + 750) < 50
  const duero = z > -734 && z < -370 && Math.abs(x - 0.2 * z + 13) < 8
  const road = streets.nearest(x, z)
  const radius = radii[kind] * Math.max(1, width)
  if (road && road.edge < radius * Math.SQRT2 + 0.55) return
  if (hit.kind === 10 && !church && !duero && (!road || road.edge > 5.5)) return
  const angle = church || duero || !road ? -0.202 : Math.atan2(road.segment.dz, road.segment.dx)
  const dx = (Math.cos(angle) * radius) / 128,
    dz = (Math.sin(angle) * radius) / 128

  // Follow the rendered triangles across the footprint. Sink the perimeter
  // into the pavement and set the soil below the bevel of the stone frame.
  // Also check between the vertices for narrow unpaved strips.
  for (let v = -112; v <= 112; v += 32) {
    for (let u = -112; u <= 112; u += 32) {
      streets.index.sample(x + u * dx - v * dz, z + u * dz + v * dx, hit)
      if (!paving(hit.kind)) return
    }
  }
  const points: V[] = []
  for (const v of grid) {
    for (const u of grid) {
      const px = x + u * dx - v * dz,
        pz = z + u * dz + v * dx
      const y = streets.index.sample(px, pz, hit)
      if (!paving(hit.kind)) return
      const edge = Math.max(Math.abs(u), Math.abs(v))
      const rise = edge === 128 ? -0.004 : edge === 124 ? 0.027 : edge === 85 ? 0.019 : 0.012
      points.push([px, y + rise, pz])
    }
  }
  const n = grid.length
  for (let j = 0; j < points.length; j++) {
    const col = j % n,
      row = Math.floor(j / n)
    const vertex = batch.vertex(
      points[j],
      0xffffff,
      0.5 + grid[col] / 256,
      0.5 + grid[row] / 256,
      0.9 + tone * 0.18,
    )
    if (!col || !row) continue
    batch.triangle(vertex - n - 1, vertex - 1, vertex)
    batch.triangle(vertex - n - 1, vertex, vertex - n)
  }
}

export function wellBuilder(streets: Streets) {
  let material: THREE.MeshLambertMaterial | undefined
  return (plants: Planting[]) => {
    const batch = new Batch()
    for (const tree of plants) well(batch, streets, tree)
    if (!batch.count) return null
    const mesh = new THREE.Mesh(batch.build(), (material ??= finish()))
    mesh.name = 'Alcorques'
    mesh.receiveShadow = true
    return mesh
  }
}
