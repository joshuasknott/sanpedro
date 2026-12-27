import { terrainTiles } from '../golf/terrain.ts'
import type { Collision } from './collision.ts'

// The road and path cutouts are baked into fairways.bin. The timber decks
// in golf/river.ts sit above the stream instead, with solid rails at ±1.25 m.
const bridges = [
  [-1249.31, -606.96, -1238.49, -610.32],
  [-1230.74, -554.26, -1238.13, -544.55],
  [-1267.58, -329.51, -1262.65, -311.42],
  [-1058.89, 152.86, -1061.74, 146.94],
  [-1027.93, 297.89, -1024.93, 292.58],
  [-678.08, 806.23, -670.38, 805.66],
].map(([x, z, xx, zz]) => {
  const length = Math.hypot(xx - x, zz - z)
  return { x, z, length, ux: (xx - x) / length, uz: (zz - z) / length }
})

function bank(physics: Collision, x: number, z: number, xx: number, zz: number) {
  const dx = xx - x,
    dz = zz - z
  function wall(start: number, end: number) {
    if (end <= start) return
    const a = x + dx * start,
      b = z + dz * start
    const u = dx * (end - start),
      v = dz * (end - start)
    if (u === 0 && v === 0) return
    physics.walls.add(a, b, { x: a, z: b, dx: u, dz: v, il: 1 / (u * u + v * v) }, 2, a + u, b + v)
  }

  // Clip only the part under a deck. Dropping a whole intersecting edge
  // opens a gap beside the rail. No survey edge spans two bridges.
  for (const deck of bridges) {
    const { ux, uz, length } = deck
    const rx = x - deck.x,
      rz = z - deck.z
    const along = rx * ux + rz * uz,
      side = rx * uz - rz * ux
    const du = dx * ux + dz * uz,
      dv = dx * uz - dz * ux
    if (
      Math.max(along, along + du) < 0 ||
      Math.min(along, along + du) > length ||
      Math.max(side, side + dv) < -1.25 ||
      Math.min(side, side + dv) > 1.25
    )
      continue
    let start = 0,
      end = 1
    if (du) {
      start = Math.max(start, ((du > 0 ? 0 : length) - along) / du)
      end = Math.min(end, ((du > 0 ? length : 0) - along) / du)
    }
    if (dv) {
      start = Math.max(start, ((dv > 0 ? -1.25 : 1.25) - side) / dv)
      end = Math.min(end, ((dv > 0 ? 1.25 : -1.25) - side) / dv)
    }
    if (start >= end) continue
    wall(0, start)
    wall(end, 1)
    return
  }
  wall(0, 1)
}

// Preserve the outline used for collision so the tidal shallows can
// follow the same banks, including narrow inlets and survey tile seams.
const outlines = new WeakMap<ArrayBuffer, Float32Array>()

export function waterEdges(fairways: ArrayBuffer) {
  const cached = outlines.get(fairways)
  if (cached) return cached
  // Weld at the survey's centimetre precision across tile and material seams.
  // Assign compact IDs so an undirected edge fits exactly in a JS number.
  const vertices = new Map<number, number>()
  const xs: number[] = [0],
    zs: number[] = [0]
  const edges = new Set<number>()
  const stride = 2 ** 26

  function vertex(x: number, z: number) {
    const key = Math.round(x * 100) * 1000000 + Math.round(z * 100)
    const known = vertices.get(key)
    if (known !== undefined) return known
    const id = xs.length
    vertices.set(key, id)
    xs.push(x)
    zs.push(z)
    return id
  }

  function toggle(a: number, b: number) {
    const key = a < b ? a * stride + b : b * stride + a
    if (!edges.delete(key)) edges.add(key)
  }

  for (const { position, site, indices } of terrainTiles(fairways)) {
    // Faces are single-material. Zero denotes a dry vertex.
    const ids = new Uint32Array(position.length / 3)
    for (let i = 0; i < site.length; i += 3) {
      if (site[i] === 8 || site[i] === 9) ids[i / 3] = vertex(position[i], position[i + 2])
    }
    for (let i = 0; i < indices.length; i += 3) {
      const a = ids[indices[i]]
      if (!a) continue
      const b = ids[indices[i + 1]],
        c = ids[indices[i + 2]]
      toggle(a, b)
      toggle(b, c)
      toggle(c, a)
    }
  }

  // Shared triangle edges cancelled in pairs. Only the banks survive setup.
  const result = new Float32Array(edges.size * 4)
  let i = 0
  for (const key of edges) {
    const a = Math.floor(key / stride),
      b = key % stride
    result[i++] = xs[a]
    result[i++] = zs[a]
    result[i++] = xs[b]
    result[i++] = zs[b]
  }
  outlines.set(fairways, result)
  return result
}

export function addWater(physics: Collision, fairways: ArrayBuffer): void {
  const line = waterEdges(fairways)
  for (let i = 0; i < line.length; i += 4) bank(physics, line[i], line[i + 1], line[i + 2], line[i + 3])
}
