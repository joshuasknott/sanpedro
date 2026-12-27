import { terrainTiles, type TerrainTile } from '../golf/terrain.ts'
import type { Streets } from '../world/town.ts'

export type Lie = { y: number; kind: number; dx: number; dz: number }
export type Sample = (x: number, z: number) => Lie

const size = 320 // CELL in scripts/map/golf.py
const key = (x: number, z: number) => x * 65536 + z
const step = 5
const width = size / step
const cell = (v: number) => Math.min(width - 1, Math.floor(v / step))
type Tile = TerrainTile & { grid?: ReturnType<typeof index> }

// Only index tiles we play on. Clipped triangles can be long and very
// narrow, so bin the entire bounding box, including both ends of seams.
function index({ x, z, position: p, indices }: TerrainTile) {
  // Count references, then pack each cell's triangle offsets into one range.
  // This avoids retaining thousands of JS arrays per tile.
  const start = new Uint32Array(width * width + 1)
  function visit(faces?: Uint32Array) {
    for (let i = indices.length - 3; i >= 0; i -= 3) {
      const a = indices[i] * 3,
        b = indices[i + 1] * 3,
        c = indices[i + 2] * 3
      const x0 = cell(Math.min(p[a], p[b], p[c]) - x)
      const x1 = cell(Math.max(p[a], p[b], p[c]) - x)
      const z0 = cell(Math.min(p[a + 2], p[b + 2], p[c + 2]) - z)
      const z1 = cell(Math.max(p[a + 2], p[b + 2], p[c + 2]) - z)
      for (let row = z0; row <= z1; row++) {
        for (let col = x0; col <= x1; col++) {
          const k = row * width + col
          if (faces) faces[--start[k]] = i
          else start[k]++
        }
      }
    }
  }
  visit()
  for (let i = 1; i < start.length; i++) start[i] += start[i - 1]
  const faces = new Uint32Array(start[width * width])
  visit(faces)
  return { start, faces }
}

function height(tile: Tile | undefined, x: number, z: number, best: number, hit?: Lie) {
  if (!tile) return best
  const { position: p, indices, site } = tile
  const { start, faces } = (tile.grid ??= index(tile))
  const k = cell(z - tile.z) * width + cell(x - tile.x)
  for (let j = start[k]; j < start[k + 1]; j++) {
    const i = faces[j]
    const a = indices[i] * 3,
      b = indices[i + 1] * 3,
      c = indices[i + 2] * 3
    const bx = p[b] - p[a],
      bz = p[b + 2] - p[a + 2]
    const cx = p[c] - p[a],
      cz = p[c + 2] - p[a + 2]
    const det = bx * cz - bz * cx
    // Up-facing triangles wind clockwise in XZ. Test before dividing.
    if (det >= 0) continue
    const px = x - p[a],
      pz = z - p[a + 2]
    const u = px * cz - pz * cx,
      v = pz * bx - px * bz
    if (u > 0 || v > 0 || u + v < det) continue
    const y = p[a + 1] + (u * (p[b + 1] - p[a + 1]) + v * (p[c + 1] - p[a + 1])) / det
    // Centimetre snapping can overlap slivers. Match a ray from above.
    if (y > best) {
      best = y
      if (hit) hit.kind = site[a]
    }
  }
  return best
}

export function createLie(fairways: ArrayBuffer, streets: Streets): Sample {
  const tiles = new Map<number, Tile>()
  for (const tile of terrainTiles(fairways)) {
    tiles.set(key(tile.x / size, tile.z / size), { ...tile })
  }

  function turf(x: number, z: number, hit?: Lie) {
    const i = Math.floor(x / size),
      j = Math.floor(z / size)
    // A path cut-out may leave just one side of a tile boundary covered.
    const left = x === i * size,
      top = z === j * size
    let y = height(tiles.get(key(i, j)), x, z, -Infinity, hit)
    if (left) y = height(tiles.get(key(i - 1, j)), x, z, y, hit)
    if (top) y = height(tiles.get(key(i, j - 1)), x, z, y, hit)
    if (left && top) y = height(tiles.get(key(i - 1, j - 1)), x, z, y, hit)
    return y === -Infinity ? undefined : y
  }

  return (x, z) => {
    const lie = { y: 0, kind: -1, dx: 0, dz: 0 }
    lie.y = turf(x, z, lie) ?? streets.surface(x, z)
    // Smooth the gradient across mesh edges, never the contact height.
    // Use a tighter span on bunker walls and one-sided slopes at cut-outs.
    const r = lie.kind === 5 || lie.kind === 6 ? 0.12 : 0.25
    const sample = lie.kind === -1 ? streets.surface : turf
    lie.dx = slope(sample(x - r, z), lie.y, sample(x + r, z), r)
    lie.dz = slope(sample(x, z - r), lie.y, sample(x, z + r), r)
    return lie
  }
}

function slope(lo: number | undefined, y: number, hi: number | undefined, r: number) {
  if (lo === undefined) return ((hi ?? y) - y) / r
  return hi === undefined ? (y - lo) / r : (hi - lo) / (2 * r)
}
