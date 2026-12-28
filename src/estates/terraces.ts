import { ShapeUtils, Vector2 } from 'three'
import { bounds } from '../trees/siting.ts'
import type { V } from '../world/batch.ts'
import { clip } from '../world/clip.ts'
import type { streetProfile } from '../world/road-profile.ts'
import { TILE } from '../world/surface.ts'
import { stoneTerraces, terraces } from './paths.ts'

// Each measured garden includes concave returns. Triangulate only once,
// then clip against the very same facets that support the player and car.
// The two finishes share the ground material, lights, rain and draw.
const gardens = terraces.map((ring, index) => {
  const points: Vector2[] = []
  for (let i = 0; i < ring.length; i += 2) points.push(new Vector2(ring[i], ring[i + 1]))
  const panels = ShapeUtils.triangulateShape(points, []).map((ids) => {
    const p = ids.flatMap((i) => [points[i].x, points[i].y])
    return { ...bounds(p), p }
  })
  return { ...bounds(ring), panels, stone: index < stoneTerraces.length }
})

export function applyTerraces(east: number, south: number, tile: ReturnType<typeof streetProfile>) {
  const local = gardens.filter(
    (g) => g.west < east + TILE && g.east > east && g.north < south + TILE && g.south > south,
  )
  if (!local.length) return
  const { position: p, kind, elements, coords, normals } = tile
  const xyz: number[] = [],
    uv: number[] = [],
    indices: number[] = [],
    normal: number[] = []
  const point = (i: number): V => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]
  for (let i = 0; i < elements.length; i += 3) {
    const a = elements[i],
      b = elements[i + 1],
      c = elements[i + 2]
    if (kind[a] !== 0 && kind[a] !== 7 && kind[a] !== 8) continue
    const west = Math.min(p[a * 3], p[b * 3], p[c * 3]),
      east = Math.max(p[a * 3], p[b * 3], p[c * 3])
    const north = Math.min(p[a * 3 + 2], p[b * 3 + 2], p[c * 3 + 2]),
      south = Math.max(p[a * 3 + 2], p[b * 3 + 2], p[c * 3 + 2])
    for (const garden of local) {
      if (garden.west >= east || garden.east <= west || garden.north >= south || garden.south <= north) continue
      const { panels, stone } = garden
      const face = [point(a), point(b), point(c)]
      const abx = p[b * 3] - p[a * 3],
        abz = p[b * 3 + 2] - p[a * 3 + 2]
      const acx = p[c * 3] - p[a * 3],
        acz = p[c * 3 + 2] - p[a * 3 + 2]
      const area = abx * acz - abz * acx
      if (area >= 0) continue
      for (const panel of panels) {
        if (panel.west >= east || panel.east <= west || panel.north >= south || panel.south <= north) continue
        const cut = clip(face, panel.p)
        if (cut.length < 3) continue
        // Check winding after quantisation. Two nearby edges can share
        // a Float32 endpoint at the mitres beside the T-shaped pool.
        const base = kind.length + xyz.length / 3
        const start = indices.length
        const x0 = Math.fround(cut[0][0]),
          z0 = Math.fround(cut[0][2])
        for (let j = 2; j < cut.length; j++) {
          const dx = Math.fround(cut[j - 1][0]) - x0,
            dz = Math.fround(cut[j - 1][2]) - z0
          const ux = Math.fround(cut[j][0]) - x0,
            uz = Math.fround(cut[j][2]) - z0
          if (dz * ux - dx * uz > 0.00001) indices.push(base, base + j - 1, base + j)
        }
        if (indices.length === start) continue
        for (const [x, y, z] of cut) {
          const u = ((x - face[0][0]) * acz - (z - face[0][2]) * acx) / area
          const v = ((z - face[0][2]) * abx - (x - face[0][0]) * abz) / area
          for (let j = 0; j < 3; j++)
            normal.push(normals[3 * a + j] * (1 - u - v) + normals[3 * b + j] * u + normals[3 * c + j] * v)
          xyz.push(x, y + (stone ? 0.013 : 0.008), z)
          uv.push(0, stone ? 64 : 128)
        }
      }
    }
  }
  if (!indices.length) return
  tile.position = new Float32Array(p.length + xyz.length)
  tile.position.set(p)
  tile.position.set(xyz, p.length)
  tile.normals = new Float32Array(normals.length + normal.length)
  tile.normals.set(normals)
  tile.normals.set(normal, normals.length)
  tile.coords = new Int16Array(coords.length + uv.length)
  tile.coords.set(coords)
  tile.coords.set(uv, coords.length)
  tile.kind = new Uint8Array(kind.length + xyz.length / 3)
  tile.kind.set(kind)
  tile.kind.fill(10, kind.length)
  tile.elements = new Uint16Array(elements.length + indices.length)
  tile.elements.set(elements)
  tile.elements.set(indices, elements.length)
}
